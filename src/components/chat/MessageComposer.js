import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useAppTheme, useThemedStyles } from '../../context/ThemeContext';
import { motion } from '../../theme/motion';
import AnimatedPressable from '../AnimatedPressable';

export default function MessageComposer({
  inputText,
  onChangeText,
  onSend,
  onAttachmentPress,
  isSendBusy,
  isUploadingImage,
  isPickingImage,
  isKeyboardVisible,
  bottomInset,
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View
      style={[
        styles.inputContainer,
        {
          paddingBottom: isKeyboardVisible
            ? (Platform.OS === 'ios' ? 8 : 6)
            : Math.max(bottomInset, Platform.OS === 'android' ? 10 : 8),
        },
      ]}
    >
      {/* Circular + button for images */}
      <AnimatedPressable
        style={styles.plusButton}
        activeOpacity={0.6}
        onPress={onAttachmentPress}
        disabled={isSendBusy}
        accessibilityRole="button"
        accessibilityLabel="Attach a photo"
        accessibilityState={{ disabled: isSendBusy }}
      >
        {isUploadingImage || isPickingImage ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons name="add" size={20} color={colors.text} />
        )}
      </AnimatedPressable>

      {/* Capsule Text Input */}
      <Animated.View layout={motion.layout} style={styles.textInputPill}>
        <TextInput
          style={styles.textInput}
          value={inputText}
          onChangeText={onChangeText}
          placeholder="Message"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Message"
          multiline
          maxLength={1000}
        />

        {/* Apple upward arrow Send Button */}
        <AnimatedPressable
          style={[
            styles.sendButton,
            (!inputText.trim() || isSendBusy) && styles.sendButtonDisabled,
          ]}
          onPress={onSend}
          disabled={!inputText.trim() || isSendBusy}
          activeOpacity={0.7}
          accessibilityLabel="Send message"
          accessibilityState={{ busy: isSendBusy }}
          hitSlop={8}
        >
          <Animated.View key={isSendBusy ? 'busy' : inputText.trim() ? 'ready' : 'empty'} entering={motion.pop}>
            {isSendBusy ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Ionicons name="arrow-up" size={17} color={colors.onPrimary} />
            )}
          </Animated.View>
        </AnimatedPressable>
      </Animated.View>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 8,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    gap: 8,
  },
  plusButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 0,
  },
  textInputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: 36,
    maxHeight: 120,
    backgroundColor: colors.input,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 4,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingTop: 4,
    paddingBottom: 4,
    textAlignVertical: 'center',
  },
  sendButton: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: colors.outgoingBubble,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    marginBottom: 0,
  },
  sendButtonDisabled: {
    opacity: 0.6,
  },
});
