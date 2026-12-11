const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PrismaClient } = require('@prisma/client');
const { ConversationService } = require('../dist/conversation/conversation.service');
const { ChatGateway } = require('../dist/message/chat.gateway');
const { markMessagesRead } = require('../dist/message/message-read');

test('opening a chat can mark read before room join and only broadcasts after a write', async () => {
  const events = [];
  let updated = 2;
  const gateway = new ChatGateway({ $executeRaw: async () => { events.push('write'); return updated; } });
  gateway.server = { to: (room) => ({ emit: (event, data) => events.push([room, event, data]) }) };
  const reader = { data: { user: { id: 'alice' } }, rooms: new Set() };
  const request = { conversationId: 'group', messageId: 'g2', through: true };

  assert.deepEqual(await gateway.handleMessageRead({ data: {} }, request), { success: false });
  assert.deepEqual(await gateway.handleMessageRead(reader, { ...request, messageId: {} }), { success: false });
  assert.deepEqual(await gateway.handleMessageRead(reader, { ...request, through: false }), { success: false });
  assert.deepEqual(await gateway.handleMessageRead(reader, request), { success: true });
  assert.deepEqual(events, [
    'write',
    ['conv:group', 'message:read', { conversationId: 'group', messageId: 'g2', userId: 'alice' }],
    ['user:alice', 'conversation:updated', { conversationId: 'group' }],
  ]);
  updated = 0;
  assert.deepEqual(await gateway.handleMessageRead(reader, request), { success: true });
  assert.equal(events.at(-1), 'write');
});

test('PostgreSQL inbox orders by activity and counts only this member’s unread messages', {
  skip: !process.env.INBOX_TEST_DATABASE_URL && 'Set INBOX_TEST_DATABASE_URL to run with local PostgreSQL',
}, async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.INBOX_TEST_DATABASE_URL });
  try {
    // The temp tables shadow app tables only for this transaction.
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE conversations (id text PRIMARY KEY, name text, type text,
        "createdAt" timestamp(3), "createdBy" text, participants_ids text[]) ON COMMIT DROP`;
      await tx.$executeRaw`CREATE TEMP TABLE files (id text PRIMARY KEY, kind text) ON COMMIT DROP`;
      await tx.$executeRaw`CREATE TEMP TABLE messages (id text PRIMARY KEY, content text, "imageInfo" text,
        "fileId" text, "createdAt" timestamp(3), "senderId" text, "conversationId" text, status jsonb) ON COMMIT DROP`;
      await tx.$executeRaw`INSERT INTO conversations VALUES
        ('dm', NULL, 'DM', '2026-12-01', 'alice', ARRAY['alice', 'bob']),
        ('group', 'Project', 'GROUP', '2026-12-02', 'alice', ARRAY['alice', 'bob', 'charlie']),
        ('empty', NULL, 'DM', '2026-12-03', 'alice', ARRAY['alice', 'charlie']),
        ('private', NULL, 'DM', '2026-12-07', 'bob', ARRAY['bob', 'charlie'])`;
      await tx.$executeRaw`INSERT INTO files VALUES ('image', 'IMAGE'), ('file', 'FILE')`;
      await tx.$executeRaw`INSERT INTO messages VALUES
        ('inbound', 'Hi', NULL, NULL, '2026-12-04', 'bob', 'dm', '{}'),
        ('mine', 'My reply', NULL, NULL, '2026-12-05', 'alice', 'dm', '{}'),
        ('g1', 'Earlier', NULL, NULL, '2026-12-03', 'bob', 'group', '{"alice":{"read":false}}'),
        ('g2', NULL, NULL, 'file', '2026-12-06', 'bob', 'group', 'null'),
        ('g3', NULL, NULL, 'image', '2026-12-06', 'bob', 'group', '{}')`;

      const service = new ConversationService(tx);
      const inbox = await service.getUserConversations('alice');
      assert.deepEqual(inbox.map(({ id, unreadCount, lastMessage }) => [id, unreadCount, lastMessage?.preview]), [
        ['group', 3, 'Photo'], ['dm', 1, 'My reply'], ['empty', 0, undefined],
      ]);
      assert.equal(inbox[0].lastMessage.createdAt.toISOString(), '2026-12-06T00:00:00.000Z');

      assert.equal(await markMessagesRead(tx, 'group', 'g3', 'outsider', true), 0);
      assert.equal(await markMessagesRead(tx, 'group', 'mine', 'alice', true), 0);
      assert.equal(await markMessagesRead(tx, 'group', 'g2', 'alice', true), 2);
      assert.equal(await markMessagesRead(tx, 'group', 'g2', 'alice', true), 0);
      assert.equal((await service.getUserConversations('alice'))[0].unreadCount, 1);
      const groupFor = async (id) => (await service.getUserConversations(id)).find((chat) => chat.id === 'group');
      assert.equal((await groupFor('charlie')).unreadCount, 3);
      assert.equal(await markMessagesRead(tx, 'group', 'g1', 'charlie'), 1);
      assert.equal((await groupFor('charlie')).unreadCount, 2);
      assert.equal((await groupFor('alice')).unreadCount, 1);

      await tx.$executeRaw`DELETE FROM messages WHERE id = 'g3'`;
      const afterDelete = await groupFor('alice');
      assert.equal(afterDelete.unreadCount, 0);
      assert.equal(afterDelete.lastMessage.preview, 'Attachment');
    });
  } finally {
    await db.$disconnect();
  }
});
