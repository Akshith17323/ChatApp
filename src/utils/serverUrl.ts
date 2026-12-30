export const INVALID_SERVER_URL_MESSAGE = 'Enter a valid http:// or https:// server address';

/**
 * Normalizes a user-typed server address into a base URL without a trailing slash.
 * Returns null when the value is not a usable http(s) server address.
 */
export function normalizeServerUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Allow typing a LAN host like "192.168.1.10:3000" without the scheme.
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname || url.username || url.password || url.search || url.hash) return null;

  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}
