const assert = require('node:assert/strict');
const { test } = require('node:test');
const { AuthService } = require('../dist/auth/auth.service');
const { AuthGuard } = require('../dist/auth/auth.guard');
const { signAccessToken, readBearerToken, enforceAuthRateLimit } = require('../dist/auth/auth.util');
const { ChatGateway } = require('../dist/message/chat.gateway');
const { isPublicAddress } = require('../dist/common/remote-fetch.util');

const ALICE_ID = '64b8f9e2c4a3b12d4e5f6789';
const hasStatus = (status) => (error) => error.getStatus?.() === status;

function makeMockPrisma() {
  const users = new Map();
  const refreshTokens = new Map();

  return {
    users,
    refreshTokens,
    user: {
      findUnique: async ({ where }) => {
        if (where.name) return users.get(where.name.toLowerCase()) || null;
        if (where.id) {
          for (const u of users.values()) if (u.id === where.id) return u;
        }
        return null;
      },
      create: async ({ data, select }) => {
        const id = ALICE_ID;
        const user = { id, ...data };
        users.set(data.name.toLowerCase(), user);
        return { id, name: data.name };
      },
      update: async ({ where, data }) => {
        const u = await users.get(where.name?.toLowerCase());
        Object.assign(u, data);
        return u;
      },
    },
    refreshToken: {
      create: async ({ data }) => {
        const id = 'ref_' + Math.random().toString(36).substring(2);
        const record = { id, ...data };
        refreshTokens.set(data.tokenHash, record);
        return record;
      },
      findUnique: async ({ where }) => {
        const rec = refreshTokens.get(where.tokenHash);
        if (!rec) return null;
        return {
          ...rec,
          user: { id: rec.userId, name: 'Alice' },
        };
      },
      delete: async ({ where }) => {
        for (const [hash, rec] of refreshTokens.entries()) {
          if (rec.id === where.id) {
            refreshTokens.delete(hash);
            return rec;
          }
        }
      },
      deleteMany: async ({ where }) => {
        if (where.tokenHash) {
          const had = refreshTokens.delete(where.tokenHash);
          return { count: had ? 1 : 0 };
        }
        if (where.id) {
          for (const [hash, rec] of refreshTokens.entries()) {
            if (rec.id === where.id) {
              refreshTokens.delete(hash);
              return { count: 1 };
            }
          }
          return { count: 0 };
        }
        return { count: 0 };
      },
    },
  };
}

test('AuthService registers a new user with access and refresh tokens', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  const res = await service.register({ username: 'Alice', password: 'securePassword123' });
  assert.equal(res.user.name, 'Alice');
  assert.ok(res.accessToken);
  assert.ok(res.refreshToken);
  assert.equal(prisma.refreshTokens.size, 1);
});

test('AuthService rejects registration of an already existing username', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  await service.register({ username: 'Alice', password: 'securePassword123' });
  await assert.rejects(
    service.register({ username: 'Alice', password: 'differentPassword123' }),
    hasStatus(409),
  );
});

test('AuthService logs in with valid credentials and returns tokens', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  await service.register({ username: 'Bob', password: 'bobSecurePassword123' });
  const loginRes = await service.login({ username: 'Bob', password: 'bobSecurePassword123' });

  assert.equal(loginRes.user.name, 'Bob');
  assert.ok(loginRes.accessToken);
  assert.ok(loginRes.refreshToken);
});

test('AuthService rejects login with wrong password', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  await service.register({ username: 'Bob', password: 'bobSecurePassword123' });
  await assert.rejects(
    service.login({ username: 'Bob', password: 'wrongPassword' }),
    hasStatus(401),
  );
});

test('AuthService rotates refresh tokens on refresh', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  const { refreshToken: oldRefreshToken } = await service.register({ username: 'Alice', password: 'password123' });
  const refreshRes = await service.refresh({ refreshToken: oldRefreshToken });

  assert.ok(refreshRes.accessToken);
  assert.ok(refreshRes.refreshToken);
  assert.notEqual(refreshRes.refreshToken, oldRefreshToken);

  // Reusing the old refresh token must now fail
  await assert.rejects(
    service.refresh({ refreshToken: oldRefreshToken }),
    hasStatus(401),
  );
});

test('AuthGuard allows valid Bearer token and rejects invalid token', async () => {
  const prisma = makeMockPrisma();
  const guard = new AuthGuard(prisma);

  const validToken = signAccessToken({ sub: ALICE_ID, username: 'Alice' });
  const req = {
    headers: { authorization: `Bearer ${validToken}` },
    ip: '127.0.0.1',
    method: 'GET',
    path: '/user/profile',
  };
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({ setHeader: () => {} }),
    }),
  };

  const allowed = await guard.canActivate(ctx);
  assert.equal(allowed, true);
  assert.deepEqual(req.user, { id: ALICE_ID, name: 'Alice' });

  // Invalid token
  const invalidReq = {
    headers: { authorization: 'Bearer invalid.jwt.token' },
    ip: '127.0.0.1',
    method: 'GET',
    path: '/user/profile',
  };
  const invalidCtx = {
    switchToHttp: () => ({
      getRequest: () => invalidReq,
      getResponse: () => ({ setHeader: () => {} }),
    }),
  };

  await assert.rejects(guard.canActivate(invalidCtx), hasStatus(401));
});

test('enforceAuthRateLimit blocks after limit is exceeded for an IP', () => {
  const ip = `test-ip-${Date.now()}`;
  for (let i = 0; i < 3; i++) {
    enforceAuthRateLimit(ip, 3, 60_000);
  }
  assert.throws(() => enforceAuthRateLimit(ip, 3, 60_000), hasStatus(429));
});

test('ChatGateway.handleMessageRead persists read status in database before broadcasting', async () => {
  let updatedData = null;
  const emitted = [];
  const prisma = {
    message: {
      findUnique: async () => ({
        id: 'msg-1',
        conversationId: 'conv-1',
        status: { sender1: { delivered: true, read: true }, reader1: { delivered: false, read: false } },
      }),
      update: async ({ data }) => {
        updatedData = data;
        return data;
      },
    },
  };
  const gateway = new ChatGateway(prisma);
  const client = {
    data: { user: { id: 'reader1', name: 'Reader' } },
    rooms: new Set(['conv:conv-1']),
    to: () => ({ emit: (event, payload) => emitted.push({ event, payload }) }),
  };

  await gateway.handleMessageRead(client, { conversationId: 'conv-1', messageId: 'msg-1' });
  assert.deepEqual(updatedData.status.reader1, { delivered: true, read: true });
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].event, 'message:read');
});

test('isPublicAddress rejects private/metadata IPs and allows public IPs', () => {
  assert.equal(isPublicAddress('127.0.0.1'), false);
  assert.equal(isPublicAddress('169.254.169.254'), false);
  assert.equal(isPublicAddress('::1'), false);
  assert.equal(isPublicAddress('8.8.8.8'), true);
});

test('AuthService rejects expired refresh token record and deletes it', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  const { refreshToken } = await service.register({ username: 'Alice', password: 'password123' });
  // Expire the stored token record
  for (const rec of prisma.refreshTokens.values()) {
    rec.expiresAt = new Date(Date.now() - 1000);
  }

  await assert.rejects(service.refresh({ refreshToken }), hasStatus(401));
  assert.equal(prisma.refreshTokens.size, 0);
});

test('AuthService blocks FactBot registration and login', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  await assert.rejects(
    service.register({ username: 'FactBot', password: 'password123' }),
    hasStatus(400),
  );
  await assert.rejects(
    service.login({ username: 'factbot', password: 'password123' }),
    hasStatus(401),
  );
});

test('AuthService logout revokes refresh token', async () => {
  const prisma = makeMockPrisma();
  const service = new AuthService(prisma);

  const { refreshToken } = await service.register({ username: 'Alice', password: 'password123' });
  assert.equal(prisma.refreshTokens.size, 1);

  const res = await service.logout(refreshToken);
  assert.deepEqual(res, { success: true });
  assert.equal(prisma.refreshTokens.size, 0);
});

test('AuthGuard allows @Public() routes without Authorization header', async () => {
  const prisma = makeMockPrisma();
  const reflector = { getAllAndOverride: () => true };
  const guard = new AuthGuard(prisma, reflector);

  const ctx = {
    getHandler: () => () => {},
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => ({ headers: {}, ip: '127.0.0.1' }),
      getResponse: () => ({ setHeader: () => {} }),
    }),
  };

  assert.equal(await guard.canActivate(ctx), true);
});

test('readBearerToken rejects missing or non-Bearer headers', () => {
  assert.throws(() => readBearerToken(undefined), hasStatus(401));
  assert.throws(() => readBearerToken('Basic abc123'), hasStatus(401));
  assert.equal(readBearerToken('Bearer my.jwt.token'), 'my.jwt.token');
});
