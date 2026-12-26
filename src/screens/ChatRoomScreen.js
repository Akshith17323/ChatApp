import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useFocusEffect } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useAppTheme, useThemedStyles } from '../context/ThemeContext';
import { useSocket } from '../context/SocketContext';
import { useNotification } from '../context/NotificationContext';
import { useUsers } from '../api/hooks';
import { getAuthHeader, getApiConfig } from '../api';
import { motion } from '../theme/motion';
import AppleTypingIndicator from '../components/AppleTypingIndicator';
import MessageList from '../components/chat/MessageList';
import MessageComposer from '../components/chat/MessageComposer';
import ImagePreviewModal from '../components/chat/ImagePreviewModal';
import { useChatHeader } from '../hooks/chat/useChatHeader';
import { useMessageScroll } from '../hooks/chat/useMessageScroll';
import { useChatMessages } from '../hooks/chat/useChatMessages';
import { useMessageMotion } from '../hooks/chat/useMessageMotion';
import { useWebImageCache } from '../hooks/chat/useWebImageCache';
import { useReadReceipts } from '../hooks/chat/useReadReceipts';
import { useChatComposer } from '../hooks/chat/useChatComposer';
import { useMessageActions } from '../hooks/chat/useMessageActions';

export default function ChatRoomScreen({ route, navigation }) {
  const { conversationId, title, type, memberCount } = route.params;
  const { user } = useAuth();
  const { colors, reduceMotion } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [previewImage, setPreviewImage] = useState(null);

  const {
    socket,
    isConnected,
    joinConversation,
    leaveConversation,
    sendTypingStart,
    sendTypingStop,
    typingUsers,
  } = useSocket();
  const { setActiveConversationId } = useNotification();

  useEffect(() => {
    setActiveConversationId(conversationId);
    return () => {
      setActiveConversationId(null);
    };
  }, [conversationId, setActiveConversationId]);

  const {
    flatListRef,
    shouldScrollToEnd,
    isKeyboardVisible,
    prepareForHistoryLoad,
    resetHistoryAnchor,
    scrollHandlers,
  } = useMessageScroll(conversationId, reduceMotion);

  // Join/leave WebSocket room
  useFocusEffect(useCallback(() => {
    if (!isConnected) return;
    joinConversation(conversationId);
    return () => {
      leaveConversation(conversationId);
    };
  }, [conversationId, isConnected, joinConversation, leaveConversation]));

  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const authHeader = getAuthHeader();
  const { baseUrl } = getApiConfig();

  const {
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
  } = useChatMessages(conversationId, {
    isConnected,
    socket,
    prepareForHistoryLoad,
    resetHistoryAnchor,
  });

  const newestMessageId = messagesResponse?.data?.at(-1)?.id;
  useReadReceipts(conversationId, {
    socket,
    isConnected,
    newestMessageId,
    dataUpdatedAt,
  });

  const { localMessageKeys, enteringKeys, markMessageEntered } = useMessageMotion(
    conversationId,
    messages,
    outgoingMessages,
    olderMessages,
    !!messagesResponse?.data
  );

  const webImageUris = useWebImageCache(messages);

  const { data: users } = useUsers();
  const userMap = useMemo(() => {
    const map = new Map();
    if (users) {
      for (const u of users) {
        map.set(u.id, u.name);
      }
    }
    return map;
  }, [users]);

  const {
    inputText,
    inputRef,
    setComposerText,
    handleInputChange,
    handleSend,
    handleAttachmentPress,
    isPickingImage,
    isSendBusy,
  } = useChatComposer({
    conversationId,
    enqueue,
    isSending,
    shouldScrollToEndRef: shouldScrollToEnd,
    sendTypingStart,
    sendTypingStop,
  });

  const { handleDeleteMessage, handleRetry, handleEditFailed } = useMessageActions({
    refetch,
    retry,
    discard,
    isSendBusy,
    inputRef,
    setComposerText,
    shouldScrollToEndRef: shouldScrollToEnd,
  });

  // Configure Apple-style navigation header
  useChatHeader(navigation, { title, type, memberCount });

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
        style={styles.container}
      >
        <MessageList
          conversationId={conversationId}
          messages={messages}
          localMessageKeys={localMessageKeys}
          enteringKeys={enteringKeys}
          markMessageEntered={markMessageEntered}
          userMap={userMap}
          user={user}
          type={type}
          title={title}
          memberCount={memberCount}
          webImageUris={webImageUris}
          baseUrl={baseUrl}
          authHeader={authHeader}
          isLoading={isLoading}
          error={error}
          refetch={refetch}
          hasNoMoreOlder={hasNoMoreOlder}
          olderCursor={olderCursor}
          nextCursor={messagesResponse?.nextCursor}
          isLoadingOlder={isLoadingOlder}
          loadEarlierMessages={loadEarlierMessages}
          isSendBusy={isSendBusy}
          onDeleteMessage={handleDeleteMessage}
          onRetryMessage={handleRetry}
          onEditFailedMessage={handleEditFailed}
          onPreviewImage={setPreviewImage}
          flatListRef={flatListRef}
          scrollHandlers={scrollHandlers}
        />

        {/* Real-time typing indicator */}
        {typingUsers[conversationId] && typingUsers[conversationId]?.userId !== user?.id && (
          <Animated.View entering={motion.fade} exiting={motion.exit}>
            <AppleTypingIndicator
              userName={typingUsers[conversationId]?.userName}
              colors={colors}
            />
          </Animated.View>
        )}

        <MessageComposer
          inputText={inputText}
          onChangeText={handleInputChange}
          onSend={handleSend}
          onAttachmentPress={handleAttachmentPress}
          isSendBusy={isSendBusy}
          isUploadingImage={isUploadingImage}
          isPickingImage={isPickingImage}
          isKeyboardVisible={isKeyboardVisible}
          bottomInset={insets.bottom}
        />
      </KeyboardAvoidingView>

      <ImagePreviewModal
        previewImage={previewImage}
        onClose={() => setPreviewImage(null)}
        authHeader={authHeader}
        baseUrl={baseUrl}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
});
