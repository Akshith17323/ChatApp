let secureStoreModule: any = null;
let secureStoreLoaded = false;

// In-memory fallback for test environments and headless runners
const memoryStore = new Map<string, string>();
const REFRESH_TOKEN_KEY = 'chatapp_refresh_token';

async function loadSecureStore() {
  if (secureStoreLoaded) return secureStoreModule;
  secureStoreLoaded = true;
  try {
    // Dynamically load to prevent pure Node.js test runners from choking on native bindings
    secureStoreModule = await import('expo-secure-store');
  } catch {
    secureStoreModule = null;
  }
  return secureStoreModule;
}

export const secureStorage = {
  async getRefreshToken(): Promise<string | null> {
    try {
      const store = await loadSecureStore();
      if (store && typeof store.getItemAsync === 'function') {
        return await store.getItemAsync(REFRESH_TOKEN_KEY);
      }
      if (typeof window !== 'undefined' && window?.localStorage) {
        return window.localStorage.getItem(REFRESH_TOKEN_KEY);
      }
      return memoryStore.get(REFRESH_TOKEN_KEY) ?? null;
    } catch {
      return memoryStore.get(REFRESH_TOKEN_KEY) ?? null;
    }
  },

  async setRefreshToken(token: string): Promise<void> {
    try {
      memoryStore.set(REFRESH_TOKEN_KEY, token);
      const store = await loadSecureStore();
      if (store && typeof store.setItemAsync === 'function') {
        await store.setItemAsync(REFRESH_TOKEN_KEY, token);
        return;
      }
      if (typeof window !== 'undefined' && window?.localStorage) {
        window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
      }
    } catch {
      // Memory store is already populated
    }
  },

  async clearRefreshToken(): Promise<void> {
    try {
      memoryStore.delete(REFRESH_TOKEN_KEY);
      const store = await loadSecureStore();
      if (store && typeof store.deleteItemAsync === 'function') {
        await store.deleteItemAsync(REFRESH_TOKEN_KEY);
        return;
      }
      if (typeof window !== 'undefined' && window?.localStorage) {
        window.localStorage.removeItem(REFRESH_TOKEN_KEY);
      }
    } catch {
      // Memory store is already cleared
    }
  },
};
