import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useAppTheme, useThemedStyles } from '../context/ThemeContext';
import AppleAvatar from '../components/AppleAvatar';
import AnimatedPressable from '../components/AnimatedPressable';
import { motion } from '../theme/motion';
import { monoFont } from '../theme/typography';

const SIGN_OUT_MESSAGE = 'You will need to sign in again to use this account.';

function confirmSignOut(onConfirm) {
  if (Platform.OS === 'web') {
    if (window.confirm(`Sign out\n\n${SIGN_OUT_MESSAGE}`)) onConfirm();
    return;
  }
  Alert.alert('Sign out', SIGN_OUT_MESSAGE, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: onConfirm },
  ]);
}

const APPEARANCE_OPTIONS = [
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export default function SettingsScreen() {
  const { colors, themeMode, setThemeMode, storageError } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { user, username, baseUrl, logout } = useAuth();

  return (
    <SafeAreaView style={styles.safeArea}>
      <Animated.ScrollView
        entering={motion.fade}
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.largeTitle}>Settings</Text>

        {/* Profile Card */}
        <View style={styles.groupedCard}>
          <View style={styles.profileRow}>
            <AppleAvatar name={user?.name || username || 'User'} size={48} isOnline={!!user?.id} />
            <View style={styles.profileTextCol}>
              <Text style={styles.profileName}>
                {user?.name || username || 'Not signed in'}
              </Text>
              <Text style={styles.profileSubtext}>
                {user?.id ? 'Connected' : 'Local profile'}
              </Text>
              {user?.bio ? (
                <Text style={styles.profileBio} numberOfLines={1}>
                  {user.bio}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <Text style={styles.sectionHeader}>Appearance</Text>
        <View style={styles.groupedCard} accessibilityRole="radiogroup">
          {APPEARANCE_OPTIONS.map((option, index) => (
            <React.Fragment key={option.value}>
              {index > 0 && <View style={styles.rowDivider} />}
              <AnimatedPressable
                style={styles.appearanceRow}
                onPress={() => setThemeMode(option.value)}
                accessibilityRole="radio"
                accessibilityLabel={`${option.label} appearance`}
                accessibilityState={{ checked: themeMode === option.value }}
                activeOpacity={0.6}
                pressScale={0.99}
              >
                <Ionicons name={option.icon} size={18} color={colors.secondaryText} />
                <Text style={styles.appearanceLabel}>{option.label}</Text>
                {themeMode === option.value && (
                  <Animated.View entering={motion.pop}>
                    <Ionicons name="checkmark" size={18} color={colors.primary} />
                  </Animated.View>
                )}
              </AnimatedPressable>
            </React.Fragment>
          ))}
        </View>
        <Text style={styles.appearanceNote}>
          {storageError || 'System follows your device; saved on this device'}
        </Text>

        {/* Server Configuration Section */}
        <Text style={styles.sectionHeader}>Server</Text>
        <View style={styles.groupedCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Server URL</Text>
            <Text style={styles.infoValue} numberOfLines={1}>{baseUrl}</Text>
          </View>
        </View>

        {/* Account Section */}
        <Text style={styles.sectionHeader}>Account</Text>
        <View style={styles.groupedCard}>
          <AnimatedPressable
            style={styles.dangerRow}
            onPress={() => confirmSignOut(logout)}
            activeOpacity={0.6}
            accessibilityLabel="Sign out"
            accessibilityHint="Asks you to confirm before signing out"
          >
            <Text style={styles.dangerRowText}>Sign out</Text>
          </AnimatedPressable>
        </View>

        {/* About Section */}
        <Text style={styles.sectionHeader}>About</Text>
        <View style={styles.groupedCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Version</Text>
            <Text style={styles.infoValue}>1.0.0</Text>
          </View>
        </View>
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.groupedBackground,
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  largeTitle: {
    fontSize: 28,
    fontWeight: '500',
    color: colors.text,
    letterSpacing: -0.4,
    marginBottom: 16,
  },
  sectionHeader: {
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '400',
    color: colors.mutedText,
    marginTop: 24,
    marginBottom: 8,
    marginLeft: 16,
  },
  groupedCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    overflow: 'hidden',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  profileTextCol: {
    flex: 1,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '500',
    color: colors.text,
  },
  profileSubtext: {
    fontFamily: monoFont,
    fontSize: 12,
    color: colors.secondaryText,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  profileBio: {
    fontSize: 13,
    color: colors.secondaryText,
    marginTop: 4,
  },
  dangerRow: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  dangerRowText: {
    fontSize: 15,
    color: colors.danger,
    fontWeight: '500',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 16,
  },
  infoLabel: {
    fontSize: 15,
    color: colors.text,
  },
  infoValue: {
    fontFamily: monoFont,
    fontSize: 13,
    color: colors.secondaryText,
    flexShrink: 1,
    textAlign: 'right',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator,
    marginLeft: 16,
  },
  appearanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  appearanceLabel: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
  },
  appearanceNote: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.mutedText,
    marginHorizontal: 16,
    marginTop: 8,
  },
});
