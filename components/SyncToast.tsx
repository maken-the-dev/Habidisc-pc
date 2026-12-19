import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';

export function SyncToast({
  message,
  tone,
  bottom = 28,
}: {
  message: string | null;
  tone: 'ok' | 'offline';
  onHide?: () => void;
  bottom?: number;
}) {
  const { theme } = useAppTheme();

  if (!message) return null;

  return (
    <View pointerEvents="none" style={[styles.overlay, { paddingBottom: bottom }]}>
      <View
        style={[
          styles.toast,
          {
            backgroundColor: tone === 'offline' ? theme.colors.text : theme.colors.primary,
          },
        ]}
      >
        <Text style={styles.text}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
    zIndex: 9999,
    elevation: 9999,
  },
  toast: {
    maxWidth: 360,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  text: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
});
