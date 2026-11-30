import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { apiFetch, setApiConfig, setAccessToken } from '../src/api/config.ts';
import { secureStorage } from '../src/utils/secureStorage.ts';

const CONFIG = { baseUrl: 'https://chat.test' };

beforeEach(() => {
  setApiConfig(CONFIG);
  setAccessToken('test-access-token-123');
});

afterEach(async () => {
  setApiConfig({ baseUrl: 'https://chat.test' });
  setAccessToken(null);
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
