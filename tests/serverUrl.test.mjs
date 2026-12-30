import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeServerUrl } from '../src/utils/serverUrl.ts';

test('normalizeServerUrl accepts http and https addresses and strips trailing slashes', () => {
  assert.equal(normalizeServerUrl('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(normalizeServerUrl('  https://chat.example.com/  '), 'https://chat.example.com');
  assert.equal(normalizeServerUrl('http://192.168.1.10:3000///'), 'http://192.168.1.10:3000');
  assert.equal(normalizeServerUrl('http://10.0.0.5:3000/api/'), 'http://10.0.0.5:3000/api');
});

test('normalizeServerUrl adds http:// when the scheme is missing', () => {
  assert.equal(normalizeServerUrl('192.168.1.10:3000'), 'http://192.168.1.10:3000');
  assert.equal(normalizeServerUrl('localhost:3000/'), 'http://localhost:3000');
});

test('normalizeServerUrl rejects empty, non-string, and unsupported values', () => {
  assert.equal(normalizeServerUrl(''), null);
  assert.equal(normalizeServerUrl('   '), null);
  assert.equal(normalizeServerUrl(null), null);
  assert.equal(normalizeServerUrl(undefined), null);
  assert.equal(normalizeServerUrl(3000), null);
  assert.equal(normalizeServerUrl('http://'), null);
  assert.equal(normalizeServerUrl('ftp://example.com'), null);
  assert.equal(normalizeServerUrl('javascript://example.com'), null);
});

test('normalizeServerUrl rejects credentials, queries, and hashes', () => {
  assert.equal(normalizeServerUrl('http://user:pass@example.com'), null);
  assert.equal(normalizeServerUrl('http://user@example.com'), null);
  assert.equal(normalizeServerUrl('http://example.com?debug=1'), null);
  assert.equal(normalizeServerUrl('http://example.com/#hash'), null);
});
