import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';

export function SyncToast({
  message,
  tone,
  bottom = 28,
  left = 16,
  align = 'center',
}: {
  message: string | null;
  tone: 'ok' | 'offline';
  onHide?: () => void;
  bottom?: number;
  left?: number;
  align?: 'center' | 'start';
}) {
  const { theme } = useAppTheme();

  if (!message) return null;

  const icon = tone === 'offline' ? 'cloud-offline-outline' : 'checkmark-circle-outline';
  const iconColor = tone === 'offline' ? '#B45309' : theme.colors.primary;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.overlay,
        {
          paddingBottom: bottom,
          paddingLeft: left,
          alignItems: align === 'start' ? 'flex-start' : 'center',
        },
      ]}
    >
      <View
        style={[
          styles.toast,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            ...Platform.select({
              web: { boxShadow: '0 4px 24px rgba(27, 67, 50, 0.08)' } as object,
              default: {
                shadowColor: '#1B4332',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.08,
                shadowRadius: 12,
                elevation: 6,
              },
            }),
          },
        ]}
      >
        <Ionicons name={icon} size={16} color={iconColor} style={styles.icon} />
        <Text style={[styles.text, { color: theme.colors.text }]}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    paddingRight: 16,
    zIndex: 9999,
    elevation: 9999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 320,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  icon: {
    marginTop: 1,
  },
  text: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
});