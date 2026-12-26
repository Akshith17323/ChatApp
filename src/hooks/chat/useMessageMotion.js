import { useCallback, useState } from 'react';
import { updateMessageMotion } from '../../utils/messageMotion';

export function useMessageMotion(conversationId, messages, outgoingMessages, olderMessages, hasHistory) {
  const [messageMotion, setMessageMotion] = useState(() => ({
    conversationId,
    messages,
    outgoingMessages,
    olderMessages,
    hasHistory,
    state: updateMessageMotion(null, messages, outgoingMessages, olderMessages, hasHistory),
  }));

  if (messageMotion.conversationId !== conversationId || messageMotion.messages !== messages ||
      messageMotion.outgoingMessages !== outgoingMessages || messageMotion.olderMessages !== olderMessages ||
      messageMotion.hasHistory !== hasHistory) {
    setMessageMotion({
      conversationId,
      messages,
      outgoingMessages,
      olderMessages,
      hasHistory,
      state: updateMessageMotion(messageMotion.conversationId === conversationId ? messageMotion.state : null,
        messages, outgoingMessages, olderMessages, hasHistory),
    });
  }

  const markMessageEntered = useCallback((key) => {
    setMessageMotion((current) => {
      if (current.conversationId !== conversationId || !current.state.enteringKeys.has(key)) return current;
      const enteringKeys = new Set(current.state.enteringKeys);
      enteringKeys.delete(key);
      return { ...current, state: { ...current.state, enteringKeys } };
    });
  }, [conversationId]);

  return {
    localMessageKeys: messageMotion.state.localKeys,
    enteringKeys: messageMotion.state.enteringKeys,
    markMessageEntered,
  };
}
