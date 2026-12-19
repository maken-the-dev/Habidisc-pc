import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { DAY_LABELS_FULL, DAY_LABELS_MINI } from '../utils/habitHelpers';

interface DayOfWeekPickerProps {
  selectedDays: number[];
  onChange: (days: number[]) => void;
  mode: 'single' | 'multi';
  accentColor?: string;
  /** @deprecated All layouts are compact; kept for call-site compatibility */
  compact?: boolean;
}

export function DayOfWeekPicker({
  selectedDays,
  onChange,
  mode,
  accentColor,
}: DayOfWeekPickerProps) {
  const { theme } = useAppTheme();
  const selectedColor = accentColor ?? theme.colors.primary;
  const handlePress = (day: number) => {
    if (mode === 'single') {
      onChange([day]);
      return;
    }

    if (selectedDays.includes(day)) {
      if (selectedDays.length > 1) {
        onChange(selectedDays.filter(d => d !== day));
      }
    } else {
      onChange([...selectedDays, day].sort((a, b) => a - b));
    }
  };

  return (
    <View style={styles.row}>
      {DAY_LABELS_MINI.map((label, day) => {
        const selected = selectedDays.includes(day);
        return (
          <TouchableOpacity
            key={day}
            style={[
              styles.chip,
              {
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
              },
              selected && { backgroundColor: selectedColor, borderColor: selectedColor },
            ]}
            onPress={() => handlePress(day)}
            activeOpacity={0.8}
            accessibilityLabel={DAY_LABELS_FULL[day]}
          >
            <Text style={[styles.chipText, { color: theme.colors.textMuted }, selected && styles.chipTextSelected]}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 4,
    width: '100%',
    paddingVertical: 2,
  },
  chip: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6b7280',
  },
  chipTextSelected: {
    color: '#ffffff',
  },
});
