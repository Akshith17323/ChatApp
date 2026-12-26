import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemedStyles } from '../../context/ThemeContext';
import AppleAvatar from '../AppleAvatar';

export default function ChatHeaderTitle({ title, type, memberCount }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.headerTitleContainer}>
      <AppleAvatar
        name={title || 'Chat'}
        size={34}
        isGroup={type === 'GROUP'}
        memberCount={memberCount}
      />
      <View style={styles.headerNameRow}>
        <Text style={styles.headerNameText} numberOfLines={1}>
          {title || 'Chat'}
        </Text>
      </View>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  headerTitleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 0,
  },
  headerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  headerNameText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.text,
    maxWidth: 160,
  },
});
