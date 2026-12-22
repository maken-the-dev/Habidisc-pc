import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';
import {
  getDateString,
  getHabitDayCalendarStatus,
  getHabitProgressColor,
} from '../utils/habitHelpers';

const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_LABELS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const WEEKDAY_DOTS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_GAP = 2;

interface HabitYearCalendarProps {
  habit: Habit;
  year?: number;
}

function buildMonthWeeks(year: number, month: number): (string | null)[][] {
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = firstDay.getDay();
  const weeks: (string | null)[][] = [];
  let currentWeek: (string | null)[] = [];

  for (let i = 0; i < startOffset; i++) {
    currentWeek.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    currentWeek.push(getDateString(new Date(year, month, day)));
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }

  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) {
      currentWeek.push(null);
    }
    weeks.push(currentWeek);
  }

  return weeks;
}

function MiniMonthGrid({
  habit,
  year,
  month,
  todayStr,
  showWeekdays,
}: {
  habit: Habit;
  year: number;
  month: number;
  todayStr: string;
  showWeekdays: boolean;
}) {
  const { theme } = useAppTheme();
  const weeks = useMemo(() => buildMonthWeeks(year, month), [year, month]);

  return (
    <View style={styles.miniMonthGrid}>
      {showWeekdays ? (
        <View style={styles.miniWeekRow}>
          {WEEKDAY_DOTS.map((label, index) => (
            <View key={`${month}-h-${index}`} style={styles.miniDaySlot}>
              <Text style={[styles.miniWeekday, { color: theme.colors.textMuted }]}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {weeks.map((week, weekIndex) => (
        <View key={`${month}-w${weekIndex}`} style={styles.miniWeekRow}>
          {week.map((dateStr, dayIndex) => {
            if (!dateStr) {
              return (
                <View
                  key={`${month}-e-${weekIndex}-${dayIndex}`}
                  style={styles.miniDaySlot}
                />
              );
            }

            const { status, progress } = getHabitDayCalendarStatus(habit, dateStr);
            const isToday = dateStr === todayStr;

            return (
              <View key={dateStr} style={styles.miniDaySlot}>
                <View
                  style={[
                    styles.miniDay,
                    status === 'inactive' && { backgroundColor: theme.colors.surfaceAlt },
                    status === 'undone' && { backgroundColor: theme.colors.border },
                    status === 'partial' && { backgroundColor: getHabitProgressColor(progress) },
                    status === 'complete' && { backgroundColor: habit.color },
                    isToday && { borderWidth: 1, borderColor: theme.colors.text },
                  ]}
                />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function HabitYearCalendar({ habit, year = new Date().getFullYear() }: HabitYearCalendarProps) {
  const { theme } = useAppTheme();
  const { width, compact } = useDeviceLayout();
  const wide = width >= 900;
  const todayStr = getDateString(new Date());
  const columns = wide ? 4 : compact ? 2 : 3;
  const labels = wide ? MONTH_LABELS : MONTH_LABELS_SHORT;
  const monthWidth = `${100 / columns - 1.6}%` as `${number}%`;

  return (
    <View style={[styles.yearGrid, { rowGap: wide ? 18 : 12 }]}>
      {labels.map((label, month) => (
        <View key={label} style={[styles.monthBlock, { width: monthWidth }]}>
          <Text
            style={[
              styles.monthLabel,
              wide && styles.monthLabelWide,
              { color: theme.colors.textMuted },
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
          <MiniMonthGrid
            habit={habit}
            year={year}
            month={month}
            todayStr={todayStr}
            showWeekdays={wide || !compact}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    justifyContent: 'space-between',
  },
  monthBlock: {
    minWidth: 0,
  },
  monthLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
    textAlign: 'left',
  },
  monthLabelWide: {
    fontSize: 12,
    marginBottom: 8,
  },
  miniMonthGrid: {
    width: '100%',
  },
  miniWeekRow: {
    flexDirection: 'row',
    width: '100%',
    gap: DAY_GAP,
    marginBottom: DAY_GAP,
  },
  miniDaySlot: {
    flex: 1,
    aspectRatio: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniWeekday: {
    fontSize: 8,
    fontWeight: '500',
    textAlign: 'center',
  },
  miniDay: {
    width: '100%',
    height: '100%',
    borderRadius: 2,
  },
});
