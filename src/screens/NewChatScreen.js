import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useAppTheme, useThemedStyles } from '../context/ThemeContext';
import { useUsers, useCreateConversation } from '../api/hooks';
import AppleAvatar from '../components/AppleAvatar';
import AnimatedPressable from '../components/AnimatedPressable';
import { motion } from '../theme/motion';
import { monoFont } from '../theme/typography';

function showScreenAlert(title, message) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

export default function NewChatScreen({ navigation }) {
  const { colors, reduceMotion } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { user } = useAuth();
  const { data: users, isLoading, error, refetch } = useUsers();
  const { mutate: createConversation, isPending: isCreating } = useCreateConversation();

  const [mode, setMode] = useState('DM'); // 'DM' | 'GROUP'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [segmentWidth, setSegmentWidth] = useState(0);
  const segmentPosition = useSharedValue(0);
  const segmentStyle = useAnimatedStyle(() => ({
    width: segmentWidth,
    transform: [{ translateX: segmentPosition.get() * segmentWidth }],
  }));

  useEffect(() => {
    const target = mode === 'GROUP' ? 1 : 0;
    segmentPosition.set(
      reduceMotion
        ? target
        : withTiming(target, { duration: 180, easing: Easing.bezier(0.22, 1, 0.36, 1) })
    );
  }, [mode, reduceMotion, segmentPosition]);

  // Exclude current user from the selectable list
  const availableUsers = useMemo(() => {
    return (users || []).filter((u) => u.id !== user?.id);
  }, [users, user?.id]);

  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return availableUsers;
    const query = searchQuery.toLowerCase();
    return availableUsers.filter((u) =>
      u.name.toLowerCase().includes(query)
    );
  }, [availableUsers, searchQuery]);

  const handleStartDM = (targetUser) => {
    if (isCreating) return;

    createConversation(
      {
        type: 'DM',
        participants_ids: [targetUser.id],
      },
      {
        onSuccess: (conv) => {
          navigation.replace('ChatRoom', {
            conversationId: conv.id,
            title: targetUser.name,
            type: 'DM',
            memberCount: 2,
          });
        },
        onError: (err) => {
          showScreenAlert('Unable to message', err.message || 'Could not start conversation');
        },
      }
    );
  };

  const handleToggleUserSelection = (userId) => {
    if (selectedUserIds.includes(userId)) {
      setSelectedUserIds(selectedUserIds.filter((id) => id !== userId));
    } else {
      setSelectedUserIds([...selectedUserIds, userId]);
    }
  };

  const handleRemoveChip = (userId) => {
    setSelectedUserIds(selectedUserIds.filter((id) => id !== userId));
  };

  const handleCreateGroup = () => {
    if (selectedUserIds.length === 0) {
      showScreenAlert('Add recipients', 'Select at least one person for the group');
      return;
    }
    if (!groupName.trim()) {
      showScreenAlert('Group name', 'Enter a name for this group chat');
      return;
    }

    createConversation(
      {
        type: 'GROUP',
        name: groupName.trim(),
        participants_ids: selectedUserIds,
      },
      {
        onSuccess: (conv) => {
          navigation.replace('ChatRoom', {
            conversationId: conv.id,
            title: conv.name || 'Group',
            type: 'GROUP',
            memberCount: selectedUserIds.length + 1,
          });
        },
        onError: (err) => {
          showScreenAlert('Unable to create group', err.message || 'Could not create group');
        },
      }
    );
  };

  const renderUserItem = ({ item }) => {
    const isSelected = selectedUserIds.includes(item.id);

    return (
      <AnimatedPressable
        style={styles.userRow}
        activeOpacity={0.7}
        pressScale={0.99}
        disabled={isCreating}
        accessibilityRole={mode === 'GROUP' ? 'checkbox' : 'button'}
        accessibilityLabel={mode === 'GROUP' ? item.name : `Message ${item.name}`}
        accessibilityState={{ checked: mode === 'GROUP' ? isSelected : undefined }}
        onPress={() => {
          if (mode === 'DM') {
            handleStartDM(item);
          } else {
            handleToggleUserSelection(item.id);
          }
        }}
      >
        <AppleAvatar name={item.name} size={44} />

        <View style={styles.userInfoCol}>
          <Text style={styles.userName}>{item.name}</Text>
          {item.bio ? <Text style={styles.userBio}>{item.bio}</Text> : null}
          <View style={styles.separator} />
        </View>

        <View style={styles.actionCol}>
          {mode === 'DM' ? (
            <Ionicons name="chatbubble" size={18} color={colors.primary} />
          ) : (
            <View
              style={[
                styles.checkboxCircle,
                isSelected && styles.checkboxCircleSelected,
              ]}
            >
              {isSelected && (
                <Animated.View entering={motion.pop}>
                  <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                </Animated.View>
              )}
            </View>
          )}
        </View>
      </AnimatedPressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Animated.View entering={motion.fade} style={styles.container}>
        {/* Segmented Control */}
        <View style={styles.segmentContainer}>
          <View
            style={styles.segmentedControl}
            onLayout={(event) => setSegmentWidth(Math.max(0, (event.nativeEvent.layout.width - 8) / 2))}
            accessibilityRole="radiogroup"
          >
            <Animated.View pointerEvents="none" style={[styles.segmentIndicator, segmentStyle]} />
            <AnimatedPressable
              style={styles.segmentTab}
              onPress={() => setMode('DM')}
              disabled={isCreating}
              pressScale={1}
              accessibilityRole="radio"
              accessibilityState={{ checked: mode === 'DM' }}
            >
              <Text
                style={[
                  styles.segmentText,
                  mode === 'DM' && styles.segmentTextActive,
                ]}
              >
                Direct message
              </Text>
            </AnimatedPressable>
            <AnimatedPressable
              style={styles.segmentTab}
              onPress={() => setMode('GROUP')}
              disabled={isCreating}
              pressScale={1}
              accessibilityRole="radio"
              accessibilityState={{ checked: mode === 'GROUP' }}
            >
              <Text
                style={[
                  styles.segmentText,
                  mode === 'GROUP' && styles.segmentTextActive,
                ]}
              >
                Group
              </Text>
            </AnimatedPressable>
          </View>
        </View>

        {/* Group Name input if GROUP mode */}
        {mode === 'GROUP' && (
          <Animated.View entering={motion.enter} exiting={motion.exit} style={styles.groupHeaderBar}>
            <TextInput
              style={styles.groupNameInput}
              value={groupName}
              onChangeText={setGroupName}
              placeholder="Group name"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Group name"
            />
            <AnimatedPressable
              style={[
                styles.createGroupAppleBtn,
                (selectedUserIds.length === 0 || !groupName.trim() || isCreating) &&
                  styles.createGroupAppleBtnDisabled,
              ]}
              onPress={handleCreateGroup}
              disabled={selectedUserIds.length === 0 || !groupName.trim() || isCreating}
              accessibilityState={{ busy: isCreating }}
            >
              {isCreating ? (
                <ActivityIndicator color={colors.onPrimary} size="small" />
              ) : (
                <Text style={styles.createGroupAppleBtnText}>
                  Create ({selectedUserIds.length})
                </Text>
              )}
            </AnimatedPressable>
          </Animated.View>
        )}

        {/* Apple "To:" Header Line */}
        <Animated.View layout={motion.layout} style={styles.toBarContainer}>
          <Text style={styles.toLabel}>To:</Text>

          {/* Selected chips in group mode */}
          {mode === 'GROUP' && selectedUserIds.length > 0 && (
            <Animated.View layout={motion.layout} style={styles.chipsRow}>
              {selectedUserIds.map((id) => {
                const u = availableUsers.find((userItem) => userItem.id === id);
                return (
                  <Animated.View
                    key={id}
                    entering={motion.pop}
                    exiting={motion.exit}
                    layout={motion.layout}
                  >
                    <AnimatedPressable
                      style={styles.contactChip}
                      onPress={() => handleRemoveChip(id)}
                      accessibilityLabel={`Remove ${u?.name || 'recipient'}`}
                      hitSlop={6}
                    >
                      <Text style={styles.contactChipText}>{u?.name || 'User'}</Text>
                      <Ionicons name="close-circle" size={14} color={colors.primary} />
                    </AnimatedPressable>
                  </Animated.View>
                );
              })}
            </Animated.View>
          )}

          <TextInput
            style={styles.toTextInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={selectedUserIds.length === 0 ? 'Search' : ''}
            placeholderTextColor={colors.placeholder}
            autoCapitalize="none"
            accessibilityLabel="Search contacts"
          />
        </Animated.View>

        {/* User list */}
        <Animated.View layout={motion.layout} style={styles.listContainer}>
          {isLoading || isCreating ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.loadingText}>
                {isCreating ? 'Starting conversation' : 'Loading contacts'}
              </Text>
            </View>
          ) : error ? (
            <View style={styles.centerContainer}>
              <Ionicons name="alert-circle-outline" size={38} color={colors.danger} />
              <Text style={styles.errorText}>{error.message}</Text>
              <AnimatedPressable style={styles.retryBtn} onPress={() => refetch()}>
                <Text style={styles.retryBtnText}>Try again</Text>
              </AnimatedPressable>
            </View>
          ) : filteredUsers.length === 0 ? (
            <View style={styles.centerContainer}>
              <Text style={styles.emptyText}>No contacts found</Text>
            </View>
          ) : (
            <FlatList
              data={filteredUsers}
              keyExtractor={(item) => item.id}
              renderItem={renderUserItem}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            />
          )}
        </Animated.View>
      </Animated.View>
    </SafeAreaView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  segmentContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.background,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: colors.input,
    borderRadius: 10,
    padding: 4,
    height: 36,
  },
  segmentTab: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
  },
  segmentIndicator: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: 6,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '400',
    color: colors.secondaryText,
  },
  segmentTextActive: {
    fontWeight: '500',
    color: colors.text,
  },
  groupHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    gap: 8,
  },
  groupNameInput: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: colors.text,
  },
  createGroupAppleBtn: {
    backgroundColor: colors.outgoingBubble,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  createGroupAppleBtnDisabled: {
    opacity: 0.5,
  },
  createGroupAppleBtnText: {
    color: colors.onPrimary,
    fontWeight: '500',
    fontSize: 13,
  },
  toBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    flexWrap: 'wrap',
    gap: 8,
  },
  toLabel: {
    fontFamily: monoFont,
    fontSize: 13,
    color: colors.mutedText,
    marginRight: 4,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  contactChipText: {
    fontFamily: monoFont,
    fontSize: 12,
    color: colors.primary,
    fontWeight: '500',
  },
  toTextInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    minWidth: 100,
    paddingVertical: 0,
  },
  listContent: {
    paddingVertical: 4,
  },
  listContainer: {
    flex: 1,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 16,
    paddingTop: 12,
  },
  userInfoCol: {
    flex: 1,
    marginLeft: 12,
    position: 'relative',
    paddingBottom: 12,
  },
  userName: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
  userBio: {
    fontSize: 13,
    color: colors.secondaryText,
    marginTop: 4,
  },
  separator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: -16,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator,
  },
  actionCol: {
    paddingLeft: 8,
    paddingBottom: 8,
  },
  checkboxCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxCircleSelected: {
    backgroundColor: colors.outgoingBubble,
    borderColor: colors.outgoingBubble,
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
  errorText: {
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 12,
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
  emptyText: {
    fontSize: 15,
    color: colors.secondaryText,
  },
});
