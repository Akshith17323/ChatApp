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
import { monoFont } from '../theme/typography';

export default function AuthScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { login, register, isLoading, error } = useAuth();
  const [mode, setMode] = useState('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  const handleSubmit = async () => {
    if (!username.trim() || !password.trim()) {
      setLocalError('Enter both username and password');
      return;
    }
    if (mode === 'signup' && password.trim().length < 8) {
      setLocalError('Password must be at least 8 characters');
      return;
    }
    setLocalError('');
    try {
      if (mode === 'signin') {
        await login(username.trim(), password);
      } else {
        await register(username.trim(), password);
      }
    } catch (err) {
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
            <View style={styles.appMark}>
              <Ionicons name="terminal-outline" size={20} color={colors.text} />
              <View style={styles.appMarkDot} />
            </View>
            <Text style={styles.title}>{isSignUp ? 'Create account' : 'Sign in'}</Text>
            <Text style={styles.subtitle}>
              {isSignUp
                ? 'Choose a username and password'
                : 'Enter your credentials to connect'}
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
                Sign in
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
                Sign up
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
                placeholder="Username"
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
                placeholder={isSignUp ? 'At least 8 characters' : 'Password'}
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
                {isSignUp ? 'Create account' : 'Sign in'}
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
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors) =>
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
      paddingTop: 32,
      paddingBottom: 24,
      justifyContent: 'center',
      flexGrow: 1,
      width: '100%',
      maxWidth: 440,
      alignSelf: 'center',
    },
    headerContainer: {
      alignItems: 'center',
      marginBottom: 24,
    },
    appMark: {
      width: 48,
      height: 48,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
      position: 'relative',
    },
    appMarkDot: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.appIcon,
    },
    title: {
      fontSize: 28,
      fontWeight: '500',
      color: colors.text,
      letterSpacing: -0.4,
    },
    subtitle: {
      fontSize: 14,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: 8,
      lineHeight: 20,
      paddingHorizontal: 16,
    },
    segmentContainer: {
      flexDirection: 'row',
      backgroundColor: colors.input,
      borderRadius: 12,
      padding: 4,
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
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.separator,
    },
    segmentText: {
      fontSize: 14,
      fontWeight: '400',
      color: colors.secondaryText,
    },
    segmentTextActive: {
      color: colors.text,
      fontWeight: '500',
    },
    groupedCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.separator,
      paddingHorizontal: 16,
      marginBottom: 16,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
    },
    rowLabel: {
      width: 96,
      fontFamily: monoFont,
      fontSize: 13,
      color: colors.secondaryText,
      fontWeight: '400',
    },
    rowInput: {
      flex: 1,
      fontSize: 15,
      color: colors.text,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.separator,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.dangerSoft,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 12,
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
      height: 44,
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
    },
    continueButtonDisabled: {
      opacity: 0.5,
    },
    continueButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: '500',
    },
    switchModeButton: {
      alignItems: 'center',
      paddingVertical: 12,
    },
    switchModeText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '500',
    },
  });
