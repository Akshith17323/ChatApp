import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useAppTheme, useThemedStyles } from '../../context/ThemeContext';
import { motion } from '../../theme/motion';
import AnimatedPressable from '../AnimatedPressable';

export default function FailedMessageActions({
  item,
  isSendBusy,
  hasImage,
  hasText,
  onRetry,
  onEditFailed,
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <Animated.View entering={motion.enter} exiting={motion.exit} style={styles.failedMessageInfo} accessibilityLiveRegion="polite">
      <Text style={styles.failedMessageTitle}>
        {item.deliveryUncertain ? 'Delivery unconfirmed' : 'Not sent'}
      </Text>
      <Text style={styles.failedMessageError} numberOfLines={3}>{item.error}</Text>
      <View style={styles.failedMessageActions}>
        <AnimatedPressable
          style={[styles.messageAction, isSendBusy && styles.sendButtonDisabled]}
          onPress={() => onRetry(item)}
          disabled={isSendBusy}
          accessibilityRole="button"
          accessibilityLabel="Retry sending this message"
          accessibilityState={{ disabled: isSendBusy }}
        >
          <Ionicons name="refresh" size={15} color={colors.primary} />
          <Text style={styles.messageActionText}>Retry</Text>
        </AnimatedPressable>
        {!hasImage && hasText && (
          <AnimatedPressable
            style={styles.messageAction}
            onPress={() => onEditFailed(item)}
            accessibilityRole="button"
            accessibilityLabel="Restore failed message to the composer"
          >
            <Ionicons name="pencil" size={15} color={colors.primary} />
            <Text style={styles.messageActionText}>Edit</Text>
          </AnimatedPressable>
        )}
      </View>
    </Animated.View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  failedMessageInfo: {
    alignSelf: 'flex-end',
    maxWidth: '80%',
    marginTop: 8,
    marginBottom: 12,
  },
  failedMessageTitle: {
    color: colors.danger,
    fontWeight: '500',
    fontSize: 12,
    textAlign: 'right',
  },
  failedMessageError: {
    color: colors.secondaryText,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'right',
    marginTop: 4,
  },
  failedMessageActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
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
  sendButtonDisabled: {
    opacity: 0.6,
  },
});
