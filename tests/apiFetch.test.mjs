import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { apiFetch, setApiConfig, setAccessToken, getAccessToken, setOnAuthFailure } from '../src/api/config.ts';
import { secureStorage } from '../src/utils/secureStorage.ts';

const CONFIG = { baseUrl: 'https://chat.test' };

beforeEach(() => {
  setApiConfig(CONFIG);
  setAccessToken('test-access-token-123');
});

afterEach(async () => {
  setApiConfig({ baseUrl: 'https://chat.test' });
  setAccessToken(null);
  setOnAuthFailure(null);
  await secureStorage.clearRefreshToken();
});

test('injects JWT Bearer token into Authorization header', async (t) => {
  const payload = { conversation_id: 'chat-1', content: 'Hello' };
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response(JSON.stringify({ id: 'message-1' }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    })
  );

  assert.deepEqual(
    await apiFetch('/message', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
    { id: 'message-1' }
  );

  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://chat.test/message');
  assert.equal(options.headers.Authorization, 'Bearer test-access-token-123');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.equal(options.body, JSON.stringify(payload));
});

test('seamlessly refreshes token on 401 response and replays the request', async (t) => {
  await secureStorage.setRefreshToken('valid-refresh-token');

  let callCount = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    callCount++;
    if (url === 'https://chat.test/conversation' && callCount === 1) {
      // First attempt returns 401 Unauthorized
      return new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url === 'https://chat.test/auth/refresh') {
      // Refresh endpoint returns new access and refresh tokens
      return new Response(
        JSON.stringify({
          accessToken: 'fresh-new-access-token',
          refreshToken: 'fresh-new-refresh-token',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    if (url === 'https://chat.test/conversation' && callCount === 3) {
      // Retried request with the new access token succeeds
      assert.equal(options.headers.Authorization, 'Bearer fresh-new-access-token');
      return new Response(JSON.stringify([{ id: 'c1', name: 'Chat 1' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    throw new Error(`Unexpected fetch call to ${url}`);
  });

  const conversations = await apiFetch('/conversation');
  assert.deepEqual(conversations, [{ id: 'c1', name: 'Chat 1' }]);
  assert.equal(callCount, 3);
  assert.equal(await secureStorage.getRefreshToken(), 'fresh-new-refresh-token');
});

test('times out a stalled connection without retrying the request', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fetch = t.mock.method(globalThis, 'fetch', (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })
  );
  const rejected = assert.rejects(apiFetch('/message', { timeoutMs: 50 }), /Connection timed out/);
  t.mock.timers.tick(50);
  await rejected;
  assert.equal(fetch.mock.callCount(), 1);
});

test('keeps the timeout active when response headers arrive but the body stalls', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let bodyStarted;
  const readingBody = new Promise((resolve) => {
    bodyStarted = resolve;
  });
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => ({
    ok: true,
    status: 201,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: () => {
      bodyStarted();
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    },
  }));
  const rejected = assert.rejects(apiFetch('/message', { timeoutMs: 50 }), /Connection timed out/);
  await readingBody;
  t.mock.timers.tick(50);
  await rejected;
});

test('clears the timeout after the complete response has been read', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let requestSignal;
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    requestSignal = signal;
    return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
  });
  await apiFetch('/message', { timeoutMs: 50 });
  t.mock.timers.tick(50);
  assert.equal(requestSignal.aborted, false);
});

test('preserves HTTP rejection status for safe retry decisions', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    new Response(JSON.stringify({ message: ['Invalid conversation', 'Invalid content'] }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  );
  await assert.rejects(apiFetch('/message'), (error) =>
    error.status === 400 && error.message === 'Invalid conversation, Invalid content'
  );
});

test('deduplicates concurrent 401 refresh calls with a single refresh request', async (t) => {
  await secureStorage.setRefreshToken('shared-refresh-token');

  let refreshCalls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://chat.test/auth/refresh') {
      refreshCalls++;
      return new Response(
        JSON.stringify({
          accessToken: 'deduped-access-token',
          refreshToken: 'deduped-refresh-token',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (options.headers.Authorization === 'Bearer test-access-token-123') {
      return new Response(JSON.stringify({ message: 'Expired' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    assert.equal(options.headers.Authorization, 'Bearer deduped-access-token');
    return new Response(JSON.stringify({ ok: url }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  const [r1, r2, r3] = await Promise.all([
    apiFetch('/user/profile'),
    apiFetch('/conversation'),
    apiFetch('/message?conversation_id=1'),
  ]);

  assert.equal(refreshCalls, 1);
  assert.deepEqual(r1, { ok: 'https://chat.test/user/profile' });
  assert.deepEqual(r2, { ok: 'https://chat.test/conversation' });
  assert.deepEqual(r3, { ok: 'https://chat.test/message?conversation_id=1' });
});

test('clears stored tokens and invokes onAuthFailure when refresh fails', async (t) => {
  await secureStorage.setRefreshToken('revoked-refresh-token');
  let authFailedCount = 0;
  setOnAuthFailure(() => {
    authFailedCount++;
  });

  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === 'https://chat.test/auth/refresh') {
      return new Response(JSON.stringify({ message: 'Revoked' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ message: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  await assert.rejects(apiFetch('/user/profile'), (err) => err.status === 401);
  assert.equal(authFailedCount, 1);
  assert.equal(getAccessToken(), null);
  assert.equal(await secureStorage.getRefreshToken(), null);
});

test('skipAuth omits Authorization header and bypasses 401 refresh loop', async (t) => {
  await secureStorage.setRefreshToken('should-not-be-used');
  let refreshCalled = false;

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://chat.test/auth/refresh') {
      refreshCalled = true;
    }
    assert.equal(options.headers.Authorization, undefined);
    return new Response(JSON.stringify({ message: 'Invalid credentials' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  await assert.rejects(
    apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'a', password: 'b' }),
      skipAuth: true,
    }),
    (err) => err.status === 401
  );
  assert.equal(refreshCalled, false);
});

test('times out a stalled refresh without wiping the stored refresh token', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await secureStorage.setRefreshToken('keep-me-offline');
  let authFailedCount = 0;
  setOnAuthFailure(() => {
    authFailedCount++;
  });

  let refreshStarted;
  const waitingForRefresh = new Promise((resolve) => {
    refreshStarted = resolve;
  });

  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    if (url === 'https://chat.test/auth/refresh') {
      refreshStarted();
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    }
    return Promise.resolve(
      new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );
  });

  const rejected = assert.rejects(apiFetch('/conversation', { timeoutMs: 50 }), (err) => err.status === 401);
  await waitingForRefresh;
  t.mock.timers.tick(50);
  await rejected;

  assert.equal(authFailedCount, 0);
  assert.equal(await secureStorage.getRefreshToken(), 'keep-me-offline');
});

test('gives the 401 retry its own fresh AbortController', async (t) => {
  await secureStorage.setRefreshToken('valid-refresh-token');
  const signals = [];

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://chat.test/auth/refresh') {
      return new Response(
        JSON.stringify({ accessToken: 'new-token', refreshToken: 'new-refresh' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    signals.push(options.signal);
    if (signals.length === 1) {
      return new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  const result = await apiFetch('/conversation');
  assert.deepEqual(result, { ok: true });
  assert.equal(signals.length, 2);
  assert.notEqual(signals[0], signals[1]);
});
