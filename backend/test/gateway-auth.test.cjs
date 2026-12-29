const assert = require('node:assert/strict');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const { ChatGateway } = require('../dist/message/chat.gateway');
const { signAccessToken } = require('../dist/auth/auth.util');

function makeGateway() {
  const emitted = [];
  const gateway = new ChatGateway({});
  gateway.server = {
    emit: (event, payload) => emitted.push({ event, payload }),
  };
  return { gateway, emitted };
}

function makeClient(id, auth) {
  const joined = [];
  const clientEmitted = [];
  let disconnected = false;
  return {
    client: {
      id,
      handshake: { auth: typeof auth === 'string' ? { token: auth } : auth, headers: {} },
      data: {},
      join: (room) => joined.push(room),
      emit: (event, payload) => clientEmitted.push({ event, payload }),
      disconnect: (close) => {
        disconnected = close === true;
      },
    },
    joined,
    clientEmitted,
    isDisconnected: () => disconnected,
  };
}

test('ChatGateway accepts a valid JWT, joins personal room, and tracks presence', async () => {
  const { gateway, emitted } = makeGateway();
  const token = signAccessToken({ sub: 'user-1', username: 'Alice' });
  const { client, joined, clientEmitted, isDisconnected } = makeClient('sock-1', token);

  await gateway.handleConnection(client);

  assert.equal(isDisconnected(), false);
  assert.deepEqual(client.data.user, { id: 'user-1', name: 'Alice' });
  assert.deepEqual(joined, ['user:user-1']);
  assert.deepEqual(gateway.getOnlineUserIds(), ['user-1']);
  assert.deepEqual(emitted, [
    { event: 'presence:update', payload: { userId: 'user-1', isOnline: true } },
  ]);
  assert.deepEqual(clientEmitted, [
    { event: 'connected', payload: { userId: 'user-1', onlineUserIds: ['user-1'] } },
  ]);

  gateway.handleDisconnect(client);
  assert.deepEqual(gateway.getOnlineUserIds(), []);
  assert.deepEqual(emitted.at(-1), {
    event: 'presence:update',
    payload: { userId: 'user-1', isOnline: false },
  });
});

test('ChatGateway disconnects a client with an expired or invalid JWT', async () => {
  const { gateway, emitted } = makeGateway();
  const expiredToken = jwt.sign(
    { sub: 'user-1', username: 'Alice' },
    process.env.JWT_SECRET || 'dev-chat-app-jwt-secret-key-change-in-prod',
    { expiresIn: -10 },
  );

  for (const badToken of [expiredToken, 'not-a-jwt']) {
    const { client, joined, clientEmitted, isDisconnected } = makeClient('sock-bad', badToken);
    await gateway.handleConnection(client);

    assert.equal(isDisconnected(), true);
    assert.equal(client.data.user, undefined);
    assert.deepEqual(joined, []);
    assert.deepEqual(clientEmitted, []);
  }

  assert.deepEqual(gateway.getOnlineUserIds(), []);
  assert.deepEqual(emitted, []);
});

test('ChatGateway disconnects clients that send legacy Basic credentials', async () => {
  const { gateway, emitted } = makeGateway();
  const basicHeader = 'Basic ' + Buffer.from('Alice:secret-password').toString('base64');
  const attempts = [
    { username: 'Alice', password: 'secret-password' },
    { token: basicHeader },
  ];

  for (const auth of attempts) {
    const { client, joined, clientEmitted, isDisconnected } = makeClient('sock-basic', auth);
    await gateway.handleConnection(client);

    assert.equal(isDisconnected(), true);
    assert.equal(client.data.user, undefined);
    assert.deepEqual(joined, []);
    assert.deepEqual(clientEmitted, []);
  }

  const { client, joined, isDisconnected } = makeClient('sock-basic-header', {});
  client.handshake.headers = { authorization: basicHeader };
  await gateway.handleConnection(client);
  assert.equal(isDisconnected(), true);
  assert.equal(client.data.user, undefined);
  assert.deepEqual(joined, []);

  assert.deepEqual(gateway.getOnlineUserIds(), []);
  assert.deepEqual(emitted, []);
});
