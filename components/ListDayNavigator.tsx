import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { isSameLocalDay, shiftDateByDays } from '../utils/habitHelpers';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface ListDayNavigatorProps {
  date: Date;
  onSelect: (date: Date) => void;
}

export function ListDayNavigator({ date, onSelect }: ListDayNavigatorProps) {
  const { theme } = useAppTheme();
  const today = new Date();
  const weekStart = useMemo(() => shiftDateByDays(date, -date.getDay()), [date]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => shiftDateByDays(weekStart, index)),
    [weekStart]
  );
  const monthLabel = date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <View style={styles.container}>
      <View style={styles.monthRow}>
        <TouchableOpacity
          onPress={() => onSelect(shiftDateByDays(weekStart, -7))}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Previous week"
        >
          <Text style={[styles.shift, { color: theme.colors.textMuted }]}>Prev</Text>
        </TouchableOpacity>
        <Text style={[styles.month, { color: theme.colors.text }]}>{monthLabel}</Text>
        <TouchableOpacity
          onPress={() => onSelect(shiftDateByDays(weekStart, 7))}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Next week"
        >
          <Text style={[styles.shift, { color: theme.colors.textMuted }]}>Next</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.week}>
        {days.map((day, index) => {
          const selected = isSameLocalDay(day, date);
          const isToday = isSameLocalDay(day, today);
          return (
            <TouchableOpacity
              key={day.toISOString()}
              style={styles.day}
              onPress={() => onSelect(day)}
              activeOpacity={0.7}
              accessibilityLabel={day.toDateString()}
            >
              <Text style={[styles.letter, { color: theme.colors.textMuted }]}>{DAY_LETTERS[index]}</Text>
              <View
                style={[
                  styles.dateMark,
                  selected && { backgroundColor: theme.colors.primary },
                  !selected && isToday && { borderColor: theme.colors.primary, borderWidth: 1.5 },
                ]}
              >
                <Text
                  style={[
                    styles.dateNum,
                    { color: selected ? '#ffffff' : isToday ? theme.colors.primary : theme.colors.text },
                  ]}
                >
                  {day.getDate()}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    paddingBottom: 4,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  month: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  shift: {
    fontSize: 13,
    fontWeight: '600',
    minWidth: 40,
  },
  week: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: {
    alignItems: 'center',
    gap: 6,
    minWidth: 36,
    minHeight: 44,
  },
  letter: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateMark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateNum: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
