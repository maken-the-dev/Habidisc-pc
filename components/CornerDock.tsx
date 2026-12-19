import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { ProfileAvatar } from './ProfileAvatar';

export function CornerDock({
  photoUri,
  onSettings,
  onProfile,
  bottom,
  left = 12,
}: {
  photoUri?: string | null;
  onSettings: () => void;
  onProfile: () => void;
  bottom: number;
  left?: number;
}) {
  const { theme } = useAppTheme();

  return (
    <View pointerEvents="box-none" style={[styles.dock, { bottom, left }]}>
      <TouchableOpacity
        onPress={onSettings}
        accessibilityLabel="Settings"
        activeOpacity={0.8}
        style={[styles.settings, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
      >
        <Ionicons name="settings-outline" size={22} color={theme.colors.text} />
      </TouchableOpacity>
      <ProfileAvatar
        uri={photoUri}
        size={48}
        borderColor={theme.colors.primary}
        backgroundColor={theme.colors.surface}
        showEditBadge={false}
        onPress={onProfile}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    zIndex: 80,
    alignItems: 'center',
    gap: 10,
  },
  settings: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
