import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { fileApi } from '../api/fileApi';
import { messageApi } from '../api/messageApi';
import { getApiConfig } from '../api/config';
import { QUERY_KEYS } from '../api/hooks';
import { createMessageOutbox } from '../utils/messageOutbox';
import { outboxStorage } from '../utils/outboxStorage';

const MessageOutboxContext = createContext(null);

export function MessageOutboxProvider({ children }) {
  const { user, baseUrl } = useAuth();
  const { isConnected } = useSocket();
  const queryClient = useQueryClient();
  const userId = user?.id || '';
  const store = useMemo(() => createMessageOutbox({
    senderId: userId,
    sendMessage: messageApi.sendMessage,
    uploadFile: fileApi.uploadFile,
    storage: userId ? outboxStorage(baseUrl, userId) : undefined,
    isCurrent: () => {
      const config = getApiConfig();
      return config.baseUrl === baseUrl;
    },
    onSent: (_message, payload) => {
      void queryClient.invalidateQueries({ queryKey: ['messages', payload.conversation_id] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.conversations });
    },
  }), [userId, baseUrl, queryClient]);

  useEffect(() => {
    store.setActive(true);
    return () => store.setActive(false);
  }, [store]);

  // Resend queued messages once the socket connects (initial connect or reconnect after offline).
  useEffect(() => {
    if (isConnected) void store.flush();
  }, [isConnected, store]);

  return <MessageOutboxContext.Provider value={store}>{children}</MessageOutboxContext.Provider>;
}

export function useMessageOutbox(conversationId) {
  const store = useContext(MessageOutboxContext);
  if (!store) throw new Error('useMessageOutbox must be used within MessageOutboxProvider');
  const messages = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const outgoingMessages = useMemo(
    () => messages.filter((message) => message.conversationId === conversationId),
    [messages, conversationId]
  );
  return { ...store, outgoingMessages, isSending: store.isSending(conversationId) };
}
