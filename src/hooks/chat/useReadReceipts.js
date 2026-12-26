import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

export function useReadReceipts(conversationId, { socket, isConnected, newestMessageId, dataUpdatedAt }) {
  const lastReadMessageId = useRef(null);

  useFocusEffect(useCallback(() => {
    if (!isConnected || !socket || !newestMessageId || !dataUpdatedAt) return;

    const markRead = (appState) => {
      if (appState !== 'active' || !socket.connected || lastReadMessageId.current === newestMessageId) return;
      lastReadMessageId.current = newestMessageId;
      socket.timeout(5000).emit('message:read', { conversationId, messageId: newestMessageId, through: true }, (err, result) => {
        // A lost acknowledgement can be retried when message history refreshes.
        if ((err || !result?.success) && lastReadMessageId.current === newestMessageId) {
          lastReadMessageId.current = null;
        }
      });
    };
    markRead(AppState.currentState);
    const subscription = AppState.addEventListener('change', markRead);
    return () => subscription.remove();
  }, [conversationId, dataUpdatedAt, isConnected, newestMessageId, socket]));
}
