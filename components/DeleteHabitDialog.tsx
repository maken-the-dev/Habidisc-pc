import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { DAY_LABELS_FULL, DAY_LABELS_MINI } from '../utils/habitHelpers';
import { useDeviceLayout } from '../hooks/useDeviceLayout';

export type DeleteHabitChoice =
  | { type: 'all' }
  | { type: 'days'; days: number[] };

interface DeleteHabitDialogProps {
  visible: boolean;
  habitName: string;
  scheduleDays: number[];
  onConfirm: (choice: DeleteHabitChoice) => void;
  onCancel: () => void;
}

export function DeleteHabitDialog({
  visible,
  habitName,
  scheduleDays,
  onConfirm,
  onCancel,
}: DeleteHabitDialogProps) {
  const { dialogWidth } = useDeviceLayout();
  const sortedDays = [...scheduleDays].sort((a, b) => a - b);
  const [selectedDays, setSelectedDays] = useState<number[]>([]);

  useEffect(() => {
    if (visible) {
      setSelectedDays(sortedDays.length === 1 ? [...sortedDays] : []);
    }
  }, [visible, scheduleDays]);

  if (!visible) return null;

  const toggleDay = (day: number) => {
    setSelectedDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const canConfirm = selectedDays.length > 0;
  const multipleDays = sortedDays.length > 1;

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm({ type: 'days', days: selectedDays });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onCancel} />

        <View style={[styles.dialog, { width: dialogWidth }]}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onCancel}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color="#9ca3af" />
          </TouchableOpacity>

          <View style={styles.iconRow}>
            <Ionicons name="trash-outline" size={28} color="#dc2626" />
          </View>

          <Text style={styles.title}>Remove habit?</Text>
          <Text style={styles.habitName} numberOfLines={2}>{habitName}</Text>

          {multipleDays ? (
            <>
              <Text style={styles.subtitle}>Pick the days to remove this habit from.</Text>
              <View style={styles.dayGrid}>
                {sortedDays.map(day => {
                  const selected = selectedDays.includes(day);
                  return (
                    <TouchableOpacity
                      key={day}
                      style={[styles.dayChip, selected && styles.dayChipSelected]}
                      onPress={() => toggleDay(day)}
                      accessibilityLabel={DAY_LABELS_FULL[day]}
                    >
                      <Text style={[styles.dayChipText, selected && styles.dayChipTextSelected]}>
                        {DAY_LABELS_MINI[day]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : (
            <Text style={styles.subtitle}>
              Scheduled on {DAY_LABELS_FULL[sortedDays[0] ?? 0]}. All progress will be removed.
            </Text>
          )}

          <TouchableOpacity
            style={[styles.confirmButton, !canConfirm && styles.buttonDisabled]}
            onPress={handleConfirm}
            disabled={!canConfirm}
          >
            <Text style={styles.confirmButtonText}>
              {multipleDays ? 'Remove from days' : 'Delete habit'}
            </Text>
          </TouchableOpacity>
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
    color: '#374151',
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 12,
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
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
    alignItems: 'center',
  },
  dayChipSelected: {
    borderColor: '#dc2626',
    backgroundColor: '#fef2f2',
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6b7280',
  },
  dayChipTextSelected: {
    color: '#dc2626',
  },
  confirmButton: {
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#dc2626',
    alignItems: 'center',
  },
  confirmButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
});
