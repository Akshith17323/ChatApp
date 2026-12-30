import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_BASE_URL } from '../api/config';
import { normalizeServerUrl } from './serverUrl';

// Not a secret, so AsyncStorage; SecureStore is reserved for tokens.
const SERVER_URL_KEY = 'chatapp:server-url';

export async function loadServerUrl(): Promise<string | null> {
  try {
    const stored = await AsyncStorage.getItem(SERVER_URL_KEY);
    const normalized = normalizeServerUrl(stored);
    return normalized && normalized !== DEFAULT_BASE_URL ? normalized : null;
  } catch {
    return null;
  }
}

export async function saveServerUrl(url: string | null): Promise<void> {
  const normalized = normalizeServerUrl(url);
  if (!normalized || normalized === DEFAULT_BASE_URL) {
    await AsyncStorage.removeItem(SERVER_URL_KEY);
    return;
  }
  await AsyncStorage.setItem(SERVER_URL_KEY, normalized);
}
