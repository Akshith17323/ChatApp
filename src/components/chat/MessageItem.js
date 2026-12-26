import React, { useLayoutEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useAppTheme, useThemedStyles } from '../../context/ThemeContext';
import { motion } from '../../theme/motion';
import { monoFont } from '../../theme/typography';
import { getMessageKey } from '../../utils/messageMotion';
import { isSameDay, getMessageDayLabel } from '../../utils/messageTime';
import {
  formatMessageTime,
  getMessageImageUri,
  getOutgoingStatus,
} from '../../utils/chatMessageFormat';
import MessageBubble from './MessageBubble';
import FailedMessageActions from './FailedMessageActions';

function MessageEntrance({ messageKey, animate, onEntered, style, children }) {
  const [shouldEnter] = useState(animate);
  useLayoutEffect(() => {
    onEntered(messageKey);
  }, [messageKey, onEntered]);

  return (
    <Animated.View entering={shouldEnter ? motion.enter : undefined} style={style} collapsable={false}>
      {children}
    </Animated.View>
  );
}

export default function MessageItem({
  item,
  index,
  messages,
  user,
  type,
  localMessageKeys,
  enteringKeys,
  markMessageEntered,
  userMap,
  webImageUris,
  baseUrl,
  authHeader,
  isSendBusy,
  onDeleteMessage,
  onRetryMessage,
  onEditFailedMessage,
  onPreviewImage,
}) {
  const { colors, reduceMotion } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  const messageKey = getMessageKey(item, localMessageKeys);
  const isMine = item.senderId === user?.id;
  const isLastMessage = index === messages.length - 1;
  const previousMessage = index > 0 ? messages[index - 1] : null;
  const showDayLabel = !previousMessage || !isSameDay(
    new Date(previousMessage.createdAt),
    new Date(item.createdAt)
  );
  const senderName = isMine
    ? 'You'
    : userMap.get(item.senderId) || `User (${item.senderId.slice(-4)})`;

  const imageUri = getMessageImageUri(item, { baseUrl, webImageUris });
  const hasImage = !!imageUri;
  const isFile = !hasImage && !!(item.fileId || item.file);
  const hasText = !!(item.content && item.content.trim().length > 0);
  const timeStr = formatMessageTime(item.createdAt);
  const isPending = item.localStatus === 'sending' || item.localStatus === 'uploading';
  const isFailed = item.localStatus === 'failed';
  const appleStatus = getOutgoingStatus(item, {
    isMine,
    isPending,
    isFailed,
    userId: user?.id,
  });

  return (
    <MessageEntrance
      messageKey={messageKey}
      animate={!reduceMotion && enteringKeys.has(messageKey)}
      onEntered={markMessageEntered}
      style={styles.messageWrapper}
    >
      {showDayLabel && (
        <View style={styles.dayLabelRow}>
          <Text style={styles.dayLabelText}>{getMessageDayLabel(item.createdAt)}</Text>
        </View>
      )}

      {!isMine && type === 'GROUP' && (
        <Text style={styles.groupSenderLabel}>{senderName}</Text>
      )}

      <MessageBubble
        item={item}
        isMine={isMine}
        hasImage={hasImage}
        isFile={isFile}
        hasText={hasText}
        imageUri={imageUri}
        timeStr={timeStr}
        appleStatus={appleStatus}
        isPending={isPending}
        isFailed={isFailed}
        senderName={senderName}
        authHeader={authHeader}
        baseUrl={baseUrl}
        onDelete={onDeleteMessage}
        onPreviewImage={onPreviewImage}
      />

      {isPending && (
        <Animated.View entering={motion.fade} exiting={motion.exit} style={styles.localStatusRow} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.localStatusText}>
            {item.localStatus === 'uploading' ? 'Uploading photo…' : 'Sending…'}
          </Text>
        </Animated.View>
      )}

      {isFailed && (
        <FailedMessageActions
          item={item}
          isSendBusy={isSendBusy}
          hasImage={hasImage}
          hasText={hasText}
          onRetry={onRetryMessage}
          onEditFailed={onEditFailedMessage}
        />
      )}

      {isMine && isLastMessage && appleStatus && (
        <Animated.Text key={appleStatus} entering={motion.fade} style={styles.appleStatusText}>{appleStatus}</Animated.Text>
      )}
    </MessageEntrance>
  );
}

const createStyles = (colors) => StyleSheet.create({
  messageWrapper: {
    marginBottom: 8,
  },
  dayLabelRow: {
    alignItems: 'center',
    marginVertical: 12,
  },
  dayLabelText: {
    fontFamily: monoFont,
    fontSize: 11,
    color: colors.mutedText,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  groupSenderLabel: {
    fontFamily: monoFont,
    fontSize: 11,
    color: colors.mutedText,
    marginBottom: 4,
    marginLeft: 4,
  },
  appleStatusText: {
    alignSelf: 'flex-end',
    fontFamily: monoFont,
    fontSize: 11,
    color: colors.mutedText,
    marginTop: 4,
    marginRight: 4,
  },
  localStatusRow: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
  },
  localStatusText: {
    fontFamily: monoFont,
    color: colors.mutedText,
    fontSize: 11,
  },
});
