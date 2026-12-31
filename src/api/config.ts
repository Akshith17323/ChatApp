import type { ApiConfig } from './types.ts';
import { secureStorage } from '../utils/secureStorage.ts';

/**
 * Base URL configuration driven by EXPO_PUBLIC_API_URL environment variable.
 * Defaults to localhost:3000 for local development.
 */
export const DEFAULT_BASE_URL =
  typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL
    ? process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '')
    : 'http://localhost:3000';

let currentConfig: ApiConfig = {
  baseUrl: DEFAULT_BASE_URL,
};

let currentAccessToken: string | null = null;
let onAuthFailureCallback: (() => void) | null = null;
let onTokenRefreshCallback: ((token: string) => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setApiConfig(config: Partial<ApiConfig>) {
  currentConfig = {
    ...currentConfig,
    ...config,
    // Strip trailing slashes
    baseUrl: config.baseUrl ? config.baseUrl.replace(/\/+$/, '') : currentConfig.baseUrl,
  };
}

export function getApiConfig(): ApiConfig {
  return currentConfig;
}

export function setAccessToken(token: string | null) {
  currentAccessToken = token;
}

export function getAccessToken(): string | null {
  return currentAccessToken;
}

export function setOnAuthFailure(callback: (() => void) | null) {
  onAuthFailureCallback = callback;
}

export function setOnTokenRefresh(callback: ((token: string) => void) | null) {
  onTokenRefreshCallback = callback;
}

/**
 * Returns the Bearer Authorization header when an access token is set.
 */
export function getAuthHeader(): string | null {
  return currentAccessToken ? `Bearer ${currentAccessToken}` : null;
}

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  skipAuth?: boolean;
}

async function refreshAccessToken(timeoutMs = 10000): Promise<string | null> {
  const refreshToken = await secureStorage.getRefreshToken();
  if (!refreshToken) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${currentConfig.baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ refreshToken }),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        await secureStorage.clearRefreshToken();
        setAccessToken(null);
        if (onAuthFailureCallback) onAuthFailureCallback();
      }
      return null;
    }

    const data = await response.json();
    setAccessToken(data.accessToken);
    if (onTokenRefreshCallback) onTokenRefreshCallback(data.accessToken);
    if (data.refreshToken) {
      await secureStorage.setRefreshToken(data.refreshToken);
    }
    return data.accessToken;
  } catch {
    // Keep the stored refresh token on transient network/timeout failures.
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Core HTTP client for the Chat App backend.
 * Handles JWT Bearer authentication, 401 token refresh loops, timeouts, and NestJS error formatting.
 */
export async function apiFetch<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { baseUrl } = currentConfig;
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (!options.skipAuth) {
    const authHeader = getAuthHeader();
    if (authHeader && !headers['Authorization']) {
      headers['Authorization'] = authHeader;
    }
  }

  const timeoutMs = options.timeoutMs ?? 10000;
  let controller = new AbortController();
  let timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });

    // Handle 401 Unauthorized for authenticated requests: perform seamless token refresh
    if (response.status === 401 && !options.skipAuth && currentAccessToken) {
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken(timeoutMs).finally(() => {
          refreshPromise = null;
        });
      }

      const newToken = await refreshPromise;
      if (newToken) {
        // Reset timeout so the retried request gets its own full window
        clearTimeout(timeoutId);
        controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        headers['Authorization'] = `Bearer ${newToken}`;
        response = await fetch(url, {
          ...options,
          headers,
          signal: controller.signal,
        });
      }
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return {} as T;
    }

    const contentType = response.headers.get('content-type');
    const isJson = contentType && contentType.includes('application/json');
    const responseData = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const errorMessage =
        typeof responseData === 'object' && responseData !== null
          ? Array.isArray(responseData.message)
            ? responseData.message.join(', ')
            : responseData.message || responseData.error || `HTTP ${response.status}`
          : responseData || `HTTP ${response.status}`;

      const error = new Error(errorMessage);
      (error as any).status = response.status;
      (error as any).data = responseData;
      throw error;
    }

    return responseData as T;
  } catch (error: any) {
    if (error.name === 'AbortError') {
      throw new Error(
        `Connection timed out. Could not reach ${url}. Please verify your device is connected to the same Wi-Fi/network and the server is running.`
      );
    }
    if (
      error.message === 'Failed to fetch' ||
      error.message === 'Network request failed' ||
      error.message?.includes('NetworkError')
    ) {
      throw new Error(
        `Cannot connect to server at ${baseUrl}. Please check that the backend is running and reachable.`
      );
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
