import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useAppTheme, useThemedStyles } from '../context/ThemeContext';
import AnimatedPressable from '../components/AnimatedPressable';
import { motion } from '../theme/motion';

export default function AuthScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { login, register, isLoading, error } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  const handleSubmit = async () => {
    if (!username.trim() || !password.trim()) {
      setLocalError('Please enter both username and password.');
      return;
    }
    if (mode === 'signup' && password.trim().length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    setLocalError('');
    try {
      if (mode === 'signin') {
        await login(username.trim(), password);
      } else {
        await register(username.trim(), password);
      }
    } catch (err: any) {
      setLocalError(err.message || `${mode === 'signin' ? 'Sign in' : 'Registration'} failed.`);
    }
  };

  const isSignUp = mode === 'signup';

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardContainer}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <Animated.View entering={motion.enter} style={styles.headerContainer}>
            <View style={styles.appIconCircle}>
              <Ionicons name="chatbubble-ellipses" size={48} color={colors.onPrimary} />
            </View>
            <Text style={styles.title}>{isSignUp ? 'Create Account' : 'Messages'}</Text>
            <Text style={styles.subtitle}>
              {isSignUp
                ? 'Choose a unique username and secure password.'
                : 'Sign in to access your synchronized conversations.'}
            </Text>
          </Animated.View>

          {/* Mode Switcher Segment */}
          <View style={styles.segmentContainer}>
            <AnimatedPressable
              style={[styles.segmentTab, !isSignUp && styles.segmentTabActive]}
              onPress={() => {
                setMode('signin');
                setLocalError('');
              }}
            >
              <Text style={[styles.segmentText, !isSignUp && styles.segmentTextActive]}>
                Sign In
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              style={[styles.segmentTab, isSignUp && styles.segmentTabActive]}
              onPress={() => {
                setMode('signup');
                setLocalError('');
              }}
            >
              <Text style={[styles.segmentText, isSignUp && styles.segmentTextActive]}>
                Sign Up
              </Text>
            </AnimatedPressable>
          </View>

          {/* Form Card */}
          <Animated.View entering={motion.enter} style={styles.groupedCard}>
            <View style={styles.inputRow}>
              <Text style={styles.rowLabel}>Username</Text>
              <TextInput
                style={styles.rowInput}
                value={username}
                onChangeText={setUsername}
                placeholder="e.g. Alex"
                placeholderTextColor={colors.placeholder}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Username"
              />
            </View>

            <View style={styles.rowDivider} />

            <View style={styles.inputRow}>
              <Text style={styles.rowLabel}>Password</Text>
              <TextInput
                style={styles.rowInput}
                value={password}
                onChangeText={setPassword}
                placeholder={isSignUp ? 'Min 8 characters' : 'Required'}
                placeholderTextColor={colors.placeholder}
                secureTextEntry
                accessibilityLabel="Password"
              />
            </View>
          </Animated.View>

          {(localError || error) ? (
            <Animated.View
              entering={motion.enter}
              exiting={motion.exit}
              style={styles.errorBox}
              accessibilityLiveRegion="polite"
            >
              <Ionicons name="information-circle" size={18} color={colors.danger} />
              <Text style={styles.errorBoxText}>{localError || error}</Text>
            </Animated.View>
          ) : null}

          {/* Action Button */}
          <AnimatedPressable
            style={[styles.continueButton, isLoading && styles.continueButtonDisabled]}
            onPress={handleSubmit}
            disabled={isLoading}
            activeOpacity={0.8}
            accessibilityState={{ busy: isLoading }}
          >
            {isLoading ? (
              <ActivityIndicator color={colors.onPrimary} size="small" />
            ) : (
              <Text style={styles.continueButtonText}>
                {isSignUp ? 'Create Account' : 'Sign In'}
              </Text>
            )}
          </AnimatedPressable>

          <AnimatedPressable
            style={styles.switchModeButton}
            onPress={() => {
              setMode(isSignUp ? 'signin' : 'signup');
              setLocalError('');
            }}
          >
            <Text style={styles.switchModeText}>
              {isSignUp
                ? 'Already have an account? Sign in'
                : "Don't have an account? Create one"}
            </Text>
          </AnimatedPressable>

          <Text style={styles.appleFooterNote}>
            Secured with industry-standard JWT token authentication and encrypted device storage.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.groupedBackground,
    },
    keyboardContainer: {
      flex: 1,
    },
    container: {
      paddingHorizontal: 20,
      paddingTop: 36,
      paddingBottom: 24,
      justifyContent: 'center',
      flexGrow: 1,
    },
    headerContainer: {
      alignItems: 'center',
      marginBottom: 24,
    },
    appIconCircle: {
      width: 80,
      height: 80,
      borderRadius: 20,
      backgroundColor: colors.appIcon,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 6,
      elevation: 2,
      marginBottom: 16,
    },
    title: {
      fontSize: 28,
      fontWeight: '700',
      color: colors.text,
      letterSpacing: -0.5,
    },
    subtitle: {
      fontSize: 15,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: 6,
      lineHeight: 20,
      paddingHorizontal: 16,
    },
    segmentContainer: {
      flexDirection: 'row',
      backgroundColor: colors.input,
      borderRadius: 10,
      padding: 3,
      marginBottom: 20,
    },
    segmentTab: {
      flex: 1,
      paddingVertical: 8,
      alignItems: 'center',
      borderRadius: 8,
    },
    segmentTabActive: {
      backgroundColor: colors.surface,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
      elevation: 1,
    },
    segmentText: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.secondaryText,
    },
    segmentTextActive: {
      color: colors.text,
      fontWeight: '600',
    },
    groupedCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingHorizontal: 16,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.06,
      shadowRadius: 4,
      elevation: 2,
      marginBottom: 16,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
    },
    rowLabel: {
      width: 90,
      fontSize: 16,
      color: colors.text,
      fontWeight: '500',
    },
    rowInput: {
      flex: 1,
      fontSize: 16,
      color: colors.text,
      letterSpacing: -0.2,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.dangerSoft,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
      marginBottom: 16,
      gap: 8,
    },
    errorBoxText: {
      flex: 1,
      fontSize: 13,
      color: colors.danger,
      lineHeight: 18,
    },
    continueButton: {
      backgroundColor: colors.outgoingBubble,
      height: 48,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 4,
      elevation: 2,
    },
    continueButtonDisabled: {
      opacity: 0.5,
    },
    continueButtonText: {
      color: colors.onPrimary,
      fontSize: 17,
      fontWeight: '600',
      letterSpacing: -0.3,
    },
    switchModeButton: {
      alignItems: 'center',
      paddingVertical: 14,
    },
    switchModeText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '500',
    },
    appleFooterNote: {
      fontSize: 12,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: 12,
      lineHeight: 16,
      paddingHorizontal: 20,
    },
  });
