import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';

export function HabitHoldMenu({
  habit,
  onClose,
  onEdit,
}: {
  habit: Habit | null;
  onClose: () => void;
  onEdit: (habitId: string) => void;
}) {
  const { theme } = useAppTheme();
  const { dialogWidth } = useDeviceLayout();
  const iconValid = typeof habit?.icon === 'string' && !habit.icon.match(/[\u{1F300}-\u{1F9FF}]/u);
  const iconName = (iconValid ? habit?.icon : 'star') as keyof typeof Ionicons.glyphMap;
  const when = !habit?.time
    ? 'Anytime'
    : habit.endTime
      ? `${habit.time} – ${habit.endTime}`
      : habit.time;

  return (
    <Modal visible={!!habit} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        {habit ? (
          <View style={[styles.dialog, { width: dialogWidth, backgroundColor: theme.colors.dialogBg, borderColor: theme.colors.dialogBorder }]}>
            <View style={styles.topBar}>
              <TouchableOpacity
                style={[styles.backButton, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border }]}
                onPress={onClose}
                activeOpacity={0.8}
                accessibilityLabel="Back"
              >
                <Ionicons name="arrow-back" size={18} color={theme.colors.dialogInk} />
                <Text style={[styles.backText, { color: theme.colors.dialogInk }]}>Back</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.mark, { backgroundColor: habit.color }]}>
              <Ionicons name={iconName} size={28} color="#ffffff" />
            </View>
            <Text style={[styles.title, { color: theme.colors.dialogInk }]} numberOfLines={2}>{habit.name}</Text>
            <Text style={[styles.subtitle, { color: theme.colors.dialogMuted }]}>{when}</Text>
            <TouchableOpacity
              style={[styles.action, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
              onPress={() => onEdit(habit.id)}
              activeOpacity={0.8}
            >
              <View style={[styles.actionIcon, { backgroundColor: theme.colors.primarySoft }]}>
                <Ionicons name="create-outline" size={20} color={theme.colors.primary} />
              </View>
              <Text style={[styles.actionLabel, { color: theme.colors.dialogInk }]}>Edit habit</Text>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.dialogMuted} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    borderRadius: 22,
    padding: 20,
    paddingTop: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
  },
  mark: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 18,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
});
