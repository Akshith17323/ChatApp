import React from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useAppTheme, useThemedStyles } from '../../context/ThemeContext';
import { motion } from '../../theme/motion';
import { getMessageKey } from '../../utils/messageMotion';
import AppleAvatar from '../AppleAvatar';
import AnimatedPressable from '../AnimatedPressable';
import MessageItem from './MessageItem';

export default function MessageList({
  conversationId,
  messages,
  localMessageKeys,
  enteringKeys,
  markMessageEntered,
  userMap,
  user,
  type,
  title,
  memberCount,
  webImageUris,
  baseUrl,
  authHeader,
  isLoading,
  error,
  refetch,
  hasNoMoreOlder,
  olderCursor,
  nextCursor,
  isLoadingOlder,
  loadEarlierMessages,
  isSendBusy,
  onDeleteMessage,
  onRetryMessage,
  onEditFailedMessage,
  onPreviewImage,
  flatListRef,
  scrollHandlers,
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  const renderMessageItem = ({ item, index }) => (
    <MessageItem
      item={item}
      index={index}
      messages={messages}
      user={user}
      type={type}
      localMessageKeys={localMessageKeys}
      enteringKeys={enteringKeys}
      markMessageEntered={markMessageEntered}
      userMap={userMap}
      webImageUris={webImageUris}
      baseUrl={baseUrl}
      authHeader={authHeader}
      isSendBusy={isSendBusy}
      onDeleteMessage={onDeleteMessage}
      onRetryMessage={onRetryMessage}
      onEditFailedMessage={onEditFailedMessage}
      onPreviewImage={onPreviewImage}
    />
  );

  if (isLoading && messages.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.loadingText}>Loading messages</Text>
      </View>
    );
  }

  if (error && messages.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="alert-circle-outline" size={40} color={colors.danger} />
        <Text style={styles.errorTitle}>Could not load messages</Text>
        <Text style={styles.errorMessage}>{error.message}</Text>
        <AnimatedPressable style={styles.retryBtn} onPress={() => refetch()}>
          <Text style={styles.retryBtnText}>Try again</Text>
        </AnimatedPressable>
      </View>
    );
  }

  return (
    <FlatList
      key={conversationId}
      ref={flatListRef}
      data={messages}
      keyExtractor={(item) => getMessageKey(item, localMessageKeys)}
      renderItem={renderMessageItem}
      contentContainerStyle={[
        styles.messagesList,
        messages.length === 0 && styles.messagesListEmpty,
      ]}
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={20}
      maxToRenderPerBatch={15}
      windowSize={11}
      removeClippedSubviews={Platform.OS === 'android'}
      maintainVisibleContentPosition={Platform.OS === 'web' ? undefined : { minIndexForVisible: 1 }}
      ListHeaderComponent={
        <View>
          {!hasNoMoreOlder && (olderCursor || nextCursor) ? (
            <View style={styles.loadOlderContainer}>
              {isLoadingOlder ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <AnimatedPressable
                  onPress={loadEarlierMessages}
                  style={styles.loadOlderButton}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Load earlier messages"
                >
                  <Text style={styles.loadOlderText}>Load earlier messages</Text>
                </AnimatedPressable>
              )}
            </View>
          ) : null}
          {error && (
            <Animated.View entering={motion.fade} style={styles.refreshErrorBanner}>
              <Text style={styles.refreshErrorText}>
                Could not refresh messages. Your messages are still shown below.
              </Text>
              <AnimatedPressable
                onPress={() => refetch()}
                style={styles.messageAction}
                accessibilityRole="button"
                accessibilityLabel="Try refreshing messages again"
              >
                <Text style={styles.messageActionText}>Try again</Text>
              </AnimatedPressable>
            </Animated.View>
          )}
          {isLoading && <ActivityIndicator size="small" color={colors.primary} />}
        </View>
      }
      ListEmptyComponent={() => (
        <View style={styles.emptyChatContainer}>
          <AppleAvatar
            name={title || 'Chat'}
            size={64}
            isGroup={type === 'GROUP'}
            memberCount={memberCount}
          />
          <Text style={styles.emptyChatTitle}>{title || 'Conversation'}</Text>
          <Text style={styles.emptyChatSubtitle}>
            {type === 'GROUP'
              ? `Group conversation with ${memberCount || 'several'} members`
              : 'Direct conversation'}
          </Text>
        </View>
      )}
      onScroll={scrollHandlers.onScroll}
      onScrollBeginDrag={scrollHandlers.onScrollBeginDrag}
      scrollEventThrottle={16}
      onLayout={scrollHandlers.onLayout}
      onContentSizeChange={(_width, height) => {
        const latestKey = messages.length
          ? getMessageKey(messages[messages.length - 1], localMessageKeys)
          : null;
        scrollHandlers.onContentSizeChange(height, latestKey);
      }}
    />
  );
}

const createStyles = (colors) => StyleSheet.create({
  messagesList: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  messagesListEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: colors.secondaryText,
  },
  errorTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: colors.text,
    marginTop: 12,
  },
  errorMessage: {
    fontSize: 13,
    color: colors.secondaryText,
    textAlign: 'center',
    marginTop: 4,
  },
  retryBtn: {
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
  },
  retryBtnText: {
    color: colors.text,
    fontWeight: '500',
    fontSize: 14,
  },
  emptyChatContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyChatTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: colors.text,
    marginTop: 12,
  },
  emptyChatSubtitle: {
    fontSize: 13,
    color: colors.secondaryText,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 240,
    lineHeight: 18,
  },
  refreshErrorBanner: {
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingTop: 12,
    marginBottom: 16,
  },
  refreshErrorText: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  messageAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  messageActionText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '500',
  },
  loadOlderContainer: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  loadOlderButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
  },
  loadOlderText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.primary,
  },
});
