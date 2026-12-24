import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { isSameLocalDay, startOfDay } from '../utils/habitHelpers';
import { WEEKDAY_LABELS } from '../utils/routineHelpers';

interface RoutineDateCalendarProps {
  visible: boolean;
  selectedDate: Date;
  onClose: () => void;
  onSelect: (date: Date) => void;
}

function buildMonthCells(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < mondayOffset; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function RoutineDateCalendar({
  visible,
  selectedDate,
  onClose,
  onSelect,
}: RoutineDateCalendarProps) {
  const { theme } = useAppTheme();
  const { dialogWidth, compact } = useDeviceLayout();
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState(() => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));

  useEffect(() => {
    if (!visible) return;
    setCursor(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  }, [visible, selectedDate]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const cells = useMemo(() => buildMonthCells(year, month), [year, month]);
  const monthTitle = cursor.toLocaleString('en-US', { month: 'long' });
  const popupWidth = Math.min(dialogWidth, compact ? 320 : 360);

  const shiftMonth = (delta: number) => {
    setCursor(current => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close calendar" />
        <View
          style={[
            styles.popup,
            {
              width: popupWidth,
              backgroundColor: theme.colors.dialogBg,
              borderColor: theme.colors.dialogBorder,
            },
          ]}
        >
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => shiftMonth(-1)}
              hitSlop={10}
              style={styles.navHit}
              accessibilityLabel="Previous month"
            >
              <Ionicons name="chevron-back" size={22} color={theme.colors.text} />
            </TouchableOpacity>
            <View style={styles.titleWrap}>
              <Text style={[styles.monthTitle, { color: theme.colors.text }]}>{monthTitle}</Text>
              <Text style={[styles.yearTitle, { color: theme.colors.textMuted }]}>{year}</Text>
            </View>
            <TouchableOpacity
              onPress={() => shiftMonth(1)}
              hitSlop={10}
              style={styles.navHit}
              accessibilityLabel="Next month"
            >
              <Ionicons name="chevron-forward" size={22} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAY_LABELS.map(label => (
              <Text key={label} style={[styles.weekday, { color: theme.colors.textMuted }]}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((date, index) => {
              if (!date) {
                return <View key={`empty-${index}`} style={styles.dayCell} />;
              }
              const selected = isSameLocalDay(date, selectedDate);
              const isToday = isSameLocalDay(date, today);
              return (
                <Pressable
                  key={date.toISOString()}
                  onPress={() => onSelect(startOfDay(date))}
                  style={styles.dayCell}
                  accessibilityRole="button"
                  accessibilityLabel={date.toDateString()}
                >
                  <View
                    style={[
                      styles.dayMark,
                      isToday && !selected && { borderColor: theme.colors.primary, borderWidth: 1.5 },
                      selected && { backgroundColor: theme.colors.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNum,
                        {
                          color: selected ? '#ffffff' : isToday ? theme.colors.primary : theme.colors.text,
                        },
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <TouchableOpacity
            onPress={() => onSelect(today)}
            style={[styles.todayBtn, { backgroundColor: theme.colors.primarySoft }]}
            accessibilityRole="button"
            accessibilityLabel="Go to today"
          >
            <Text style={[styles.todayText, { color: theme.colors.primary }]}>Today</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(27, 67, 50, 0.28)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popup: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    shadowColor: '#1B4332',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  navHit: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  monthTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  yearTitle: {
    marginTop: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayMark: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontSize: 14,
    fontWeight: '700',
  },
  todayBtn: {
    alignSelf: 'center',
    marginTop: 10,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  todayText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
