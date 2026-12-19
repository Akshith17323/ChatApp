import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OutgoingMessage } from './messageOutbox';

const OUTBOX_KEY_PREFIX = 'chatapp:outbox:';

export function outboxStorage(baseUrl: string, userId: string) {
  const key = `${OUTBOX_KEY_PREFIX}${baseUrl}:${userId}`;
  return {
    load: async (): Promise<OutgoingMessage[]> => {
      const raw = await AsyncStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    },
    save: async (messages: OutgoingMessage[]) => {
      if (messages.length === 0) {
        await AsyncStorage.removeItem(key);
        return;
      }
      await AsyncStorage.setItem(key, JSON.stringify(messages));
    },
  };
}

/** Clear queued messages on sign-out so private text is not left on the device. */
export async function clearOutboxStorage(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const outboxKeys = keys.filter((key) => key.startsWith(OUTBOX_KEY_PREFIX));
  if (outboxKeys.length) await AsyncStorage.multiRemove(outboxKeys);
}
