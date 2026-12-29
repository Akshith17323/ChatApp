import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatFileSize,
  formatMessageTime,
  getLoadedImageSize,
  getMessageImageSize,
  getMessageImageUri,
  getOutgoingStatus,
  MESSAGE_IMAGE_MAX_HEIGHT,
  MESSAGE_IMAGE_MAX_WIDTH,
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

test('getMessageImageSize keeps the aspect ratio inside the message box', () => {
  const max = { width: MESSAGE_IMAGE_MAX_WIDTH, height: MESSAGE_IMAGE_MAX_HEIGHT };

  // Landscape photo is limited by the width.
  assert.deepEqual(getMessageImageSize(1200, 600), { width: max.width, height: max.width / 2 });
  // Portrait screenshot is limited by the height.
  assert.deepEqual(getMessageImageSize(1080, 2340), { width: 129, height: max.height });
  // A square stays square.
  assert.deepEqual(getMessageImageSize(500, 500), { width: max.width, height: max.width });
  // Small images are not stretched past their own size.
  assert.deepEqual(getMessageImageSize(100, 50), { width: 100, height: 50 });
  // Unknown size (before the image loads) is a square placeholder.
  assert.deepEqual(getMessageImageSize(), { width: max.width, height: max.width });
  assert.deepEqual(getMessageImageSize(0, 0), { width: max.width, height: max.width });
  assert.deepEqual(getMessageImageSize(NaN, 10), { width: max.width, height: max.width });
  assert.deepEqual(getMessageImageSize(-4, -3), { width: max.width, height: max.width });
});

test('getLoadedImageSize reads the size from native and web load events', () => {
  // iOS / Android: event.nativeEvent.source
  assert.deepEqual(
    getLoadedImageSize({ nativeEvent: { source: { width: 800, height: 600 } } }),
    { width: 800, height: 600 }
  );
  // Web (react-native-web): the DOM load event's target is the <img>
  assert.deepEqual(
    getLoadedImageSize({ nativeEvent: { target: { naturalWidth: 640, naturalHeight: 480 } } }),
    { width: 640, height: 480 }
  );
  assert.equal(getLoadedImageSize(), null);
  assert.equal(getLoadedImageSize({}), null);
  assert.equal(getLoadedImageSize({ nativeEvent: { source: { width: 0, height: 0 } } }), null);
  assert.equal(
    getLoadedImageSize({ nativeEvent: { source: { width: undefined, height: undefined } } }),
    null
  );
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
