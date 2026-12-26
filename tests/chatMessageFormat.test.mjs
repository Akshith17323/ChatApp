import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatFileSize,
  formatMessageTime,
  getMessageImageUri,
  getOutgoingStatus,
} from '../src/utils/chatMessageFormat.ts';

test('formatFileSize formats bytes, KB, and MB and skips empty values', () => {
  assert.equal(formatFileSize(), '');
  assert.equal(formatFileSize(0), '');
  assert.equal(formatFileSize(-5), '');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.0 MB');
});

test('formatMessageTime returns empty for missing or invalid dates', () => {
  assert.equal(formatMessageTime(), '');
  assert.equal(formatMessageTime('not-a-date'), '');
  const date = new Date('2026-01-02T15:04:00Z');
  assert.equal(
    formatMessageTime(date.toISOString()),
    date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  );
});

test('getMessageImageUri picks the right attachment source', () => {
  const baseUrl = 'http://api.test';
  const base = { baseUrl };

  assert.equal(getMessageImageUri({ type: 'FILE', fileId: 'f1' }, base), null);
  assert.equal(
    getMessageImageUri({ file: { kind: 'FILE' }, fileId: 'f1' }, base),
    null
  );
  assert.equal(
    getMessageImageUri({ file: { mimeType: 'application/pdf' }, fileId: 'f1' }, base),
    null
  );
  assert.equal(
    getMessageImageUri({ localImageUri: 'file://local.jpg', imageInfo: 'remote', fileId: 'f1' }, base),
    'file://local.jpg'
  );
  assert.equal(getMessageImageUri({ imageInfo: 'remote', fileId: 'f1' }, base), 'remote');
  assert.equal(
    getMessageImageUri(
      { fileId: 'f1' },
      { baseUrl, webImageUris: { f1: 'data:image/jpeg;base64,abc' } }
    ),
    'data:image/jpeg;base64,abc'
  );
  assert.equal(getMessageImageUri({ fileId: 'f1' }, base), `${baseUrl}/file/f1/download`);
  assert.equal(
    getMessageImageUri({ file: { downloadUrl: '/file/f1/download' } }, base),
    `${baseUrl}/file/f1/download`
  );
  assert.equal(getMessageImageUri({}, base), null);
});

test('getOutgoingStatus only shows status for settled own messages', () => {
  const mine = { isMine: true, isPending: false, isFailed: false, userId: 'me' };

  assert.equal(getOutgoingStatus({}, { ...mine, isMine: false }), null);
  assert.equal(getOutgoingStatus({}, { ...mine, isPending: true }), null);
  assert.equal(getOutgoingStatus({}, { ...mine, isFailed: true }), null);
  assert.equal(getOutgoingStatus({}, mine), 'Sent');

  assert.equal(
    getOutgoingStatus(
      { status: { me: { read: true }, other: { delivered: true } } },
      mine
    ),
    'Delivered'
  );
  assert.equal(
    getOutgoingStatus(
      { status: { other: { delivered: true, read: true } } },
      mine
    ),
    'Read'
  );
  assert.equal(
    getOutgoingStatus({ status: { other: { sent: true } } }, mine),
    'Sent'
  );
  assert.equal(
    getOutgoingStatus({ status: { me: { read: true } } }, mine),
    'Sent'
  );
});
