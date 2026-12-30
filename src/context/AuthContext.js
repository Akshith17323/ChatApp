import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import {
  setApiConfig,
  DEFAULT_BASE_URL,
  setAccessToken,
  getAccessToken,
  setOnAuthFailure,
  setOnTokenRefresh,
} from '../api/config';
import { authApi } from '../api/authApi';
import { userApi } from '../api/userApi';
import { secureStorage } from '../utils/secureStorage';
import { clearOutboxStorage } from '../utils/outboxStorage';
import { normalizeServerUrl, INVALID_SERVER_URL_MESSAGE } from '../utils/serverUrl';
import { loadServerUrl, saveServerUrl } from '../utils/serverUrlStorage';
import { useQueryClient } from '@tanstack/react-query';

const AuthContext = createContext({
  username: '',
  accessToken: null,
  baseUrl: DEFAULT_BASE_URL,
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isInitializing: true,
  error: null,
  login: async (_username, _password) => {},
  register: async (_username, _password) => {},
  logout: () => {},
  setServerUrl: async (_url) => ({ ok: true }),
});

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [token, setTokenState] = useState(null);
  const [baseUrl, setBaseUrlState] = useState(DEFAULT_BASE_URL);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [error, setError] = useState(null);
  const authAttemptRef = useRef(0);

  const logout = useCallback(async () => {
    authAttemptRef.current += 1;
    if (getAccessToken()) {
      await userApi.updatePushToken('').catch(() => {});
    }
    const refreshToken = await secureStorage.getRefreshToken();
    if (refreshToken) {
      authApi.logout(refreshToken).catch(() => {});
    }
    await secureStorage.clearRefreshToken();
    await clearOutboxStorage().catch(() => {});
    setAccessToken(null);
    setTokenState(null);
    setUser(null);
    setError(null);
    queryClient.clear();
  }, [queryClient]);

  // Hook 401 refresh failure and token rotation into React state
  useEffect(() => {
    setOnAuthFailure(() => {
      logout();
    });
    setOnTokenRefresh((newToken) => {
      setTokenState(newToken);
    });
    return () => {
      setOnAuthFailure(null);
      setOnTokenRefresh(null);
    };
  }, [logout]);

  // Restore authenticated session on app mount if valid refresh token exists
  useEffect(() => {
    let isMounted = true;
    async function restoreSession() {
      try {
        const storedServerUrl = await loadServerUrl();
        if (storedServerUrl) {
          setApiConfig({ baseUrl: storedServerUrl });
          if (isMounted) setBaseUrlState(storedServerUrl);
        }

        const storedRefreshToken = await secureStorage.getRefreshToken();
        if (!storedRefreshToken) {
          if (isMounted) setIsInitializing(false);
          return;
        }

        const res = await authApi.refresh(storedRefreshToken);
        if (!isMounted) return;

        setAccessToken(res.accessToken);
        setTokenState(res.accessToken);
        if (res.refreshToken) {
          await secureStorage.setRefreshToken(res.refreshToken);
        }

        const profile = await userApi.getUserProfile();
        if (isMounted) {
          setUser(profile);
        }
      } catch {
        await secureStorage.clearRefreshToken();
        setAccessToken(null);
        if (isMounted) {
          setTokenState(null);
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    }

    restoreSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const setServerUrl = useCallback(async (url) => {
    const cleanUrl = normalizeServerUrl(url);
    if (!cleanUrl) {
      return { ok: false, error: INVALID_SERVER_URL_MESSAGE };
    }
    if (cleanUrl === baseUrl) {
      return { ok: true };
    }
    // Sign out against the old server before pointing the app at the new one.
    await logout();
    setApiConfig({ baseUrl: cleanUrl });
    setBaseUrlState(cleanUrl);
    await saveServerUrl(cleanUrl).catch(() => {});
    return { ok: true };
  }, [baseUrl, logout]);

  const login = async (uName, pWord) => {
    const attemptId = ++authAttemptRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const res = await authApi.login(uName.trim(), pWord);
      if (attemptId !== authAttemptRef.current) return null;

      setAccessToken(res.accessToken);
      setTokenState(res.accessToken);
      await secureStorage.setRefreshToken(res.refreshToken);
      setUser(res.user);
      queryClient.clear();
      return res.user;
    } catch (err) {
      if (attemptId === authAttemptRef.current) {
        setError(err.message || 'Login failed');
        setAccessToken(null);
        setTokenState(null);
      }
      throw err;
    } finally {
      if (attemptId === authAttemptRef.current) {
        setIsLoading(false);
      }
    }
  };

  const register = async (uName, pWord) => {
    const attemptId = ++authAttemptRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const res = await authApi.register(uName.trim(), pWord);
      if (attemptId !== authAttemptRef.current) return null;

      setAccessToken(res.accessToken);
      setTokenState(res.accessToken);
      await secureStorage.setRefreshToken(res.refreshToken);
      setUser(res.user);
      queryClient.clear();
      return res.user;
    } catch (err) {
      if (attemptId === authAttemptRef.current) {
        setError(err.message || 'Registration failed');
        setAccessToken(null);
        setTokenState(null);
      }
      throw err;
    } finally {
      if (attemptId === authAttemptRef.current) {
        setIsLoading(false);
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        username: user?.name || '',
        accessToken: token,
        baseUrl,
        user,
        isAuthenticated: !!user,
        isLoading,
        isInitializing,
        error,
        login,
        register,
        logout,
        setServerUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
