import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../context/ThemeContext';

// Muted technical avatar palette aligned with Dev Graphite
const AVATAR_COLORS = [
  '#2D4A6D', // Slate Blue
  '#2E5A44', // Forest
  '#4A4463', // Muted Indigo
  '#63473D', // Umber
  '#2E5B66', // Deep Teal
  '#4B525C', // Graphite Slate
];

function getColorForString(str = '') {
  if (!str) return AVATAR_COLORS[0];
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index];
}

function getInitials(name = '') {
  if (!name) return '?';
  const cleaned = name.replace(/^\[(?:DM|Group)\]\s*/i, '').trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AppleAvatar({
  name = '',
  size = 48,
  isGroup = false,
  memberCount = 0,
  isOnline = false,
}) {
  const { colors } = useAppTheme();
  const bgColor = getColorForString(name);
  const initials = getInitials(name);
  const fontSize = Math.floor(size * 0.4);
  const badgeSize = Math.max(10, Math.round((size * 0.25) / 2) * 2);

  if (isGroup) {
    const subSize = Math.floor(size * 0.68);
    const subFontSize = Math.floor(subSize * 0.38);

    return (
      <View style={[styles.groupContainer, { width: size, height: size }]}>
        {/* Back circle */}
        <View
          style={[
            styles.avatarCircle,
            styles.groupCircleBack,
            {
              width: subSize,
              height: subSize,
              borderRadius: subSize / 2,
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.background,
            },
          ]}
        >
          <Ionicons name="people-outline" size={subFontSize + 2} color={colors.secondaryText} />
        </View>
        {/* Front circle */}
        <View
          style={[
            styles.avatarCircle,
            styles.groupCircleFront,
            {
              width: subSize,
              height: subSize,
              borderRadius: subSize / 2,
              backgroundColor: colors.outgoingBubble,
              borderColor: colors.background,
            },
          ]}
        >
          <Text style={[styles.initialsText, { color: colors.onPrimary, fontSize: subFontSize }]}>
            {memberCount > 0 ? memberCount : 'G'}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ width: size, height: size, position: 'relative' }}>
      <View
        style={[
          styles.avatarCircle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: bgColor,
          },
        ]}
      >
        <Text style={[styles.initialsText, { color: colors.onPrimary, fontSize }]}>{initials}</Text>
      </View>
      {isOnline && !isGroup && (
        <View
          style={[
            styles.onlineBadge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              backgroundColor: colors.appIcon,
              borderColor: colors.surface,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatarCircle: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsText: {
    fontWeight: '600',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    borderWidth: 2,
  },
  groupContainer: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupCircleBack: {
    position: 'absolute',
    top: 0,
    right: 0,
    borderWidth: 2,
  },
  groupCircleFront: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    borderWidth: 2,
  },
});
