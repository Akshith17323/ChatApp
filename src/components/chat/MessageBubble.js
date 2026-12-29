import React, { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme, useThemedStyles } from '../../context/ThemeContext';
import {
  formatFileSize,
  getLoadedImageSize,
  getMessageImageSize,
} from '../../utils/chatMessageFormat';
import { monoFont } from '../../theme/typography';
import AnimatedPressable from '../AnimatedPressable';

export default function MessageBubble({
  item,
  isMine,
  hasImage,
  isFile,
  hasText,
  imageUri,
  timeStr,
  appleStatus,
  isPending,
  isFailed,
  senderName,
  authHeader,
  baseUrl,
  onDelete,
  onPreviewImage,
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);

  // Decoded size of the photo, so the bubble can match its aspect ratio.
  // This component instance belongs to one message, so the size is kept when
  // the same photo's source changes (local file → server URL) to avoid a jump.
  const [naturalSize, setNaturalSize] = useState(null);

  const imageSource = useMemo(() => ({
    uri: imageUri,
    headers:
      authHeader && imageUri?.startsWith(`${baseUrl}/`)
        ? { Authorization: authHeader }
        : undefined,
  }), [imageUri, authHeader, baseUrl]);

  const handleImageLoad = useCallback((event) => {
    const loaded = getLoadedImageSize(event);
    if (!loaded) return;
    // Keep the same object when nothing changed, so the bubble does not re-render
    // (and possibly re-request the image) after every load event.
    setNaturalSize((previous) =>
      previous && previous.width === loaded.width && previous.height === loaded.height
        ? previous
        : loaded
    );
  }, []);

  const imageSize = getMessageImageSize(naturalSize?.width, naturalSize?.height);

  return (
    <View
      style={[
        styles.bubbleRow,
        isMine ? styles.myBubbleRow : styles.otherBubbleRow,
      ]}
    >
      <Pressable
        onLongPress={
          isMine && !isPending && !isFailed && !!item.id
            ? () => onDelete(item)
            : undefined
        }
        style={[
          styles.bubble,
          isMine ? styles.myBubble : styles.otherBubble,
          hasImage && styles.imageBubble,
          isFailed && styles.failedBubble,
        ]}
      >
        {hasImage && (
          <AnimatedPressable
            activeOpacity={0.88}
            onPress={() => onPreviewImage(imageUri)}
            accessibilityLabel={`View photo from ${senderName}`}
          >
            <Image
              source={imageSource}
              style={[
                styles.messageImage,
                { width: imageSize.width, height: imageSize.height },
              ]}
              resizeMode="cover"
              onLoad={handleImageLoad}
            />
          </AnimatedPressable>
        )}

        {isFile && (
          <View style={styles.fileAttachmentRow}>
            <Ionicons
              name="document-text"
              size={24}
              color={isMine ? colors.onPrimary : colors.primary}
              style={styles.fileIcon}
            />
            <View style={styles.fileDetails}>
              <Text
                style={[
                  styles.fileNameText,
                  isMine ? styles.myBubbleText : styles.otherBubbleText,
                ]}
                numberOfLines={1}
              >
                {item.file?.name || 'Attached file'}
              </Text>
              {item.file?.size ? (
                <Text
                  style={[
                    styles.fileSizeText,
                    isMine ? styles.fileSizeMine : styles.fileSizeOther,
                  ]}
                >
                  {formatFileSize(item.file.size)}
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {hasText && (
          <Text
            selectable
            style={[
              styles.bubbleText,
              isMine ? styles.myBubbleText : styles.otherBubbleText,
              hasImage && styles.captionText,
            ]}
          >
            {item.content}
          </Text>
        )}

        <View style={styles.bubbleFooterRow}>
          {timeStr ? (
            <Text
              style={[
                styles.bubbleTimeText,
                isMine ? styles.myBubbleTimeText : styles.otherBubbleTimeText,
              ]}
            >
              {timeStr}
            </Text>
          ) : null}
          {isMine && !isPending && !isFailed && (
            <Ionicons
              name={appleStatus === 'Read' ? 'checkmark-done' : 'checkmark'}
              size={12}
              color={colors.onPrimaryMuted}
              style={styles.checkIcon}
            />
          )}
        </View>
      </Pressable>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  bubbleRow: {
    flexDirection: 'row',
  },
  myBubbleRow: {
    justifyContent: 'flex-end',
  },
  otherBubbleRow: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '74%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  myBubble: {
    backgroundColor: colors.outgoingBubble,
    borderBottomRightRadius: 4,
  },
  otherBubble: {
    backgroundColor: colors.incomingBubble,
    borderBottomLeftRadius: 4,
  },
  failedBubble: {
    borderWidth: 1,
    borderColor: colors.danger,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
  },
  myBubbleText: {
    color: colors.onPrimary,
  },
  otherBubbleText: {
    color: colors.text,
  },
  imageBubble: {
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 8,
  },
  messageImage: {
    borderRadius: 8,
    backgroundColor: colors.surfaceMuted,
  },
  captionText: {
    marginTop: 8,
    marginHorizontal: 8,
  },
  bubbleFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
    gap: 4,
  },
  bubbleTimeText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  myBubbleTimeText: {
    color: colors.onPrimaryMuted,
  },
  otherBubbleTimeText: {
    color: colors.mutedText,
  },
  checkIcon: {
    marginLeft: 0,
  },
  fileAttachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 4,
    gap: 8,
    maxWidth: 240,
  },
  fileIcon: {
    marginRight: 0,
  },
  fileDetails: {
    flex: 1,
  },
  fileNameText: {
    fontSize: 14,
    fontWeight: '500',
  },
  fileSizeText: {
    fontFamily: monoFont,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  fileSizeMine: {
    color: colors.onPrimaryMuted,
  },
  fileSizeOther: {
    color: colors.secondaryText,
  },
});
