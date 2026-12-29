const assert = require('node:assert/strict');
const { test } = require('node:test');
const jwt = require('jsonwebtoken');
const { AuthGuard } = require('../dist/auth/auth.guard');
const { signAccessToken } = require('../dist/auth/auth.util');

const ALICE = '64b8f9e2c4a3b12d4e5f6789';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-chat-app-jwt-secret-key-change-in-prod';
const hasStatus = (status) => (error) => error.getStatus?.() === status;

function makeContext(header, ip = '127.0.0.1') {
  const request = {
    headers: header === undefined ? {} : { authorization: header },
    ip,
    method: 'GET',
    path: '/user/profile',
    query: {},
  };
  const headers = {};
  return {
    request,
    headers,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({
        setHeader: (name, value) => {
          headers[name] = value;
        },
      }),
    }),
  };
}

test('rejects legacy Basic auth without authenticating any account', async () => {
  const guard = new AuthGuard();
  for (const header of [
    'Basic ' + Buffer.from('NewUser:long-secure-password-12345').toString('base64'),
    'Basic ' + Buffer.from('Alice:correct-horse-battery-staple').toString('base64'),
    'Basic NewUser:long-secure-password-12345',
  ]) {
    const ctx = makeContext(header);
    await assert.rejects(guard.canActivate(ctx), hasStatus(401));
    assert.equal(ctx.request.user, undefined);
    assert.equal(ctx.headers['WWW-Authenticate'], 'Bearer realm="ChatApp", charset="UTF-8"');
  }
});

test('rejects requests with no Authorization header', async () => {
  const guard = new AuthGuard();
  const ctx = makeContext();
  await assert.rejects(guard.canActivate(ctx), hasStatus(401));
  assert.equal(ctx.request.user, undefined);
});

test('accepts a valid Bearer JWT and sets the authenticated user', async () => {
  const guard = new AuthGuard();
  const token = signAccessToken({ sub: ALICE, username: 'Alice' });
  const ctx = makeContext(`Bearer ${token}`);

  assert.equal(await guard.canActivate(ctx), true);
  assert.deepEqual(ctx.request.user, { id: ALICE, name: 'Alice' });
  assert.equal(ctx.headers['Cache-Control'], 'no-store');
});

test('rejects invalid and expired Bearer tokens', async () => {
  const guard = new AuthGuard();
  const expired = jwt.sign({ sub: ALICE, username: 'Alice' }, JWT_SECRET, { expiresIn: -10 });

  for (const token of ['not-a-jwt', expired]) {
    const ctx = makeContext(`Bearer ${token}`);
    await assert.rejects(guard.canActivate(ctx), hasStatus(401));
    assert.equal(ctx.request.user, undefined);
  }
});

test('rate limits IP after 10 consecutive failures', async () => {
  const guard = new AuthGuard();
  const ip = '192.168.1.100';
  for (let i = 0; i < 10; i++) {
    const ctx = makeContext('Bearer invalid.jwt.token', ip);
    await assert.rejects(guard.canActivate(ctx), hasStatus(401));
  }

  // 11th attempt is rate-limited with 429 even if the token is valid
  const validToken = signAccessToken({ sub: ALICE, username: 'Alice' });
  const ctx11 = makeContext(`Bearer ${validToken}`, ip);
  await assert.rejects(guard.canActivate(ctx11), hasStatus(429));
});
