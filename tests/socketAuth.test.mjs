import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { connectSocket, disconnectSocket, getSocket } from '../src/api/socket.ts';

afterEach(() => {
  disconnectSocket();
});

test('connectSocket sets auth token and disconnectSocket clears the singleton', () => {
  const socket = connectSocket('https://chat.test/', { token: 'token-1' });

  assert.equal(getSocket(), socket);
  assert.deepEqual(socket.auth, {
    token: 'token-1',
    username: undefined,
    password: undefined,
  });

  disconnectSocket();
  assert.equal(getSocket(), null);
});

test('connectSocket replaces the socket when called with a refreshed token', () => {
  const first = connectSocket('https://chat.test', { token: 'token-1' });
  const second = connectSocket('https://chat.test', { token: 'token-2' });

  assert.notEqual(second, first);
  assert.equal(getSocket(), second);
  assert.equal(second.auth.token, 'token-2');
});
