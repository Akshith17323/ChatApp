import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useMessages } from '../../api/hooks';
import { messageApi } from '../../api/messageApi';
import { useMessageOutbox } from '../../context/MessageOutboxContext';
import { mergeChatMessages } from '../../utils/messageOutbox';
import { showMessageAlert } from '../../utils/dialogs';

export function useChatMessages(
  conversationId,
  { isConnected, socket, prepareForHistoryLoad, resetHistoryAnchor }
) {
  const {
    data: messagesResponse,
    dataUpdatedAt,
    isLoading,
    refetch,
    error,
  } = useMessages(conversationId, undefined, { refetchInterval: isConnected ? 30000 : 3000 });

  useEffect(() => {
    if (!socket) return;

    const handleMessageChange = (payload) => {
      if (payload?.conversationId === conversationId) {
        refetch();
      }
    };

    socket.on('message:new', handleMessageChange);
    socket.on('message:deleted', handleMessageChange);
    socket.on('message:read', handleMessageChange);

    return () => {
      socket.off('message:new', handleMessageChange);
      socket.off('message:deleted', handleMessageChange);
      socket.off('message:read', handleMessageChange);
    };
  }, [socket, conversationId, refetch]);

  const [prevConversationId, setPrevConversationId] = useState(conversationId);
  const [olderMessages, setOlderMessages] = useState([]);
  const [olderCursor, setOlderCursor] = useState(null);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [hasNoMoreOlder, setHasNoMoreOlder] = useState(false);

  // Adjust state during render if conversationId changes
  if (prevConversationId !== conversationId) {
    setPrevConversationId(conversationId);
    setOlderMessages([]);
    setOlderCursor(null);
    setIsLoadingOlder(false);
    setHasNoMoreOlder(false);
  }

  const loadEarlierMessages = useCallback(async () => {
    const cursorToFetch = olderCursor || messagesResponse?.nextCursor;
    if (!cursorToFetch || isLoadingOlder || hasNoMoreOlder) return;

    setIsLoadingOlder(true);
    try {
      const resp = await messageApi.getMessages({
        conversation_id: conversationId,
        from_message_cursor: cursorToFetch,
      });
      if (resp?.data?.length) {
        prepareForHistoryLoad();
        setOlderMessages((prev) => [...resp.data, ...prev]);
      }
      if (resp?.nextCursor) {
        setOlderCursor(resp.nextCursor);
      } else {
        setHasNoMoreOlder(true);
      }
    } catch (err) {
      showMessageAlert('Failed to load older messages', err?.message || 'Network error');
    } finally {
      setIsLoadingOlder(false);
    }
  }, [
    olderCursor,
    messagesResponse?.nextCursor,
    isLoadingOlder,
    hasNoMoreOlder,
    conversationId,
    prepareForHistoryLoad,
  ]);

  const { outgoingMessages, isSending, enqueue, retry, discard, acknowledge } =
    useMessageOutbox(conversationId);
  const isUploadingImage = outgoingMessages.some((message) => message.localStatus === 'uploading');

  const allServerMessages = useMemo(() => {
    const rawList = [...olderMessages, ...(messagesResponse?.data || [])];
    const map = new Map();
    for (const m of rawList) {
      map.set(m.id, m);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [olderMessages, messagesResponse?.data]);

  const messages = useMemo(
    () => mergeChatMessages(allServerMessages, outgoingMessages),
    [allServerMessages, outgoingMessages]
  );

  useLayoutEffect(() => {
    resetHistoryAnchor();
  }, [messagesResponse?.data, outgoingMessages, resetHistoryAnchor]);

  useEffect(() => {
    if (messagesResponse?.data) acknowledge(messagesResponse.data);
  }, [messagesResponse?.data, outgoingMessages, acknowledge]);

  return {
    messagesResponse,
    dataUpdatedAt,
    isLoading,
    refetch,
    error,
    olderMessages,
    olderCursor,
    hasNoMoreOlder,
    isLoadingOlder,
    loadEarlierMessages,
    messages,
    outgoingMessages,
    isSending,
    isUploadingImage,
    enqueue,
    retry,
    discard,
  };
}
