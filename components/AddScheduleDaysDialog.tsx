import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import {
  ALL_WEEK_DAYS,
  DAY_LABELS_FULL,
  DAY_LABELS_MINI,
} from '../utils/habitHelpers';

interface AddScheduleDaysDialogProps {
  visible: boolean;
  habitName: string;
  scheduleDays: number[];
  onSave: (days: number[]) => void;
  onCancel: () => void;
}

const sameDaySet = (a: number[], b: number[]) =>
  [...a].sort((x, y) => x - y).join(',') === [...b].sort((x, y) => x - y).join(',');

export function AddScheduleDaysDialog({
  visible,
  habitName,
  scheduleDays,
  onSave,
  onCancel,
}: AddScheduleDaysDialogProps) {
  const { theme } = useAppTheme();
  const { dialogWidth } = useDeviceLayout();
  const [draftDays, setDraftDays] = useState<number[]>([]);
  const saveShakeX = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setDraftDays([...scheduleDays].sort((a, b) => a - b));
    }
  }, [visible, scheduleDays]);

  const isDirty = useMemo(
    () => visible && !sameDaySet(draftDays, scheduleDays),
    [visible, draftDays, scheduleDays],
  );

  const scheduled = new Set(draftDays);
  const onlyOneDay = draftDays.length === 1;

  const shakeSave = () => {
    saveShakeX.value = withSequence(
      withTiming(-10, { duration: 45 }),
      withTiming(10, { duration: 45 }),
      withTiming(-8, { duration: 45 }),
      withTiming(8, { duration: 45 }),
      withTiming(0, { duration: 45 }),
    );
  };

  const saveButtonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: saveShakeX.value }],
  }));

  const attemptClose = () => {
    if (isDirty) {
      shakeSave();
      return;
    }
    onCancel();
  };

  const toggleDay = (day: number) => {
    setDraftDays(prev => {
      if (prev.includes(day)) {
        if (prev.length <= 1) return prev;
        return prev.filter(d => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSave = () => {
    if (draftDays.length === 0) return;
    onSave(draftDays);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={attemptClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={attemptClose} />

        <View style={[styles.dialog, { width: dialogWidth, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={attemptClose}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color="#9ca3af" />
          </TouchableOpacity>

          <View style={styles.iconRow}>
            <View style={[styles.iconBadge, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border }]}>
              <Ionicons name="calendar-outline" size={26} color={theme.colors.primary} />
            </View>
          </View>

          <Text style={styles.title}>Schedule days</Text>
          <Text style={[styles.habitName, { color: theme.colors.primary }]} numberOfLines={2}>{habitName}</Text>

          <Text style={styles.subtitle}>
            Tap a day to add or remove it from this habit.
            {onlyOneDay ? ' Keep at least one day — use Delete to remove the habit.' : ''}
          </Text>

          <View style={styles.dayGrid}>
            {ALL_WEEK_DAYS.map(day => {
              const isScheduled = scheduled.has(day);
              const isLocked = isScheduled && onlyOneDay;

              return (
                <TouchableOpacity
                  key={day}
                  style={[
                    styles.dayChip,
                    isScheduled
                      ? [styles.dayChipActive, { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }]
                      : [styles.dayChipAvailable, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border }],
                    isLocked && styles.dayChipLocked,
                  ]}
                  onPress={() => !isLocked && toggleDay(day)}
                  disabled={isLocked}
                  accessibilityLabel={DAY_LABELS_FULL[day]}
                  accessibilityState={{ selected: isScheduled, disabled: isLocked }}
                >
                  {isScheduled ? (
                    <Ionicons name="checkmark" size={14} color="#ffffff" />
                  ) : (
                    <Text style={[styles.dayChipAddText, { color: theme.colors.primary }]}>+</Text>
                  )}
                  <Text
                    style={[
                      styles.dayChipLabel,
                      isScheduled ? styles.dayChipLabelActive : [styles.dayChipLabelAvailable, { color: theme.colors.primary }],
                    ]}
                  >
                    {DAY_LABELS_MINI[day]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Animated.View style={saveButtonAnimatedStyle}>
            <TouchableOpacity
              style={[styles.saveButton, { backgroundColor: theme.colors.primary }, !isDirty && styles.saveButtonIdle]}
              onPress={handleSave}
              activeOpacity={0.85}
            >
              <Text style={styles.saveButtonText}>Save</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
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
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 22,
    paddingTop: 18,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  closeButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 1,
    padding: 2,
  },
  iconRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  habitName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2563eb',
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 14,
  },
  dayGrid: {
    flexDirection: 'row',
    gap: 4,
    width: '100%',
    marginBottom: 16,
  },
  dayChip: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayChipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  dayChipLocked: {
    opacity: 0.85,
  },
  dayChipAvailable: {
    borderColor: '#e5e7eb',
    backgroundColor: '#eff6ff',
  },
  dayChipAddText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
    lineHeight: 14,
  },
  dayChipLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  dayChipLabelActive: {
    color: '#ffffff',
  },
  dayChipLabelAvailable: {
    color: '#2563eb',
  },
  saveButton: {
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
  },
  saveButtonIdle: {
    opacity: 0.55,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },
});
