import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import {
  getDateString,
  getHabitDayCalendarStatus,
  getHabitProgressColor,
} from '../utils/habitHelpers';

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const DAY_GAP = 1;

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
}: {
  habit: Habit;
  year: number;
  month: number;
  todayStr: string;
}) {
  const { theme } = useAppTheme();
  const weeks = useMemo(() => buildMonthWeeks(year, month), [year, month]);

  return (
    <View style={styles.miniMonthGrid}>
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
  const todayStr = getDateString(new Date());

  return (
    <View style={styles.yearGrid}>
      {MONTH_LABELS.map((label, month) => (
        <View key={label} style={styles.monthBlock}>
          <Text style={[styles.monthLabel, { color: theme.colors.textMuted }]} numberOfLines={1}>
            {label}
          </Text>
          <MiniMonthGrid habit={habit} year={year} month={month} todayStr={todayStr} />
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
    rowGap: 10,
  },
  monthBlock: {
    width: '32%',
    minWidth: 0,
  },
  monthLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6b7280',
    marginBottom: 4,
    textAlign: 'center',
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
  },
  miniDay: {
    width: '100%',
    height: '100%',
    borderRadius: 1,
  },
  miniDayInactive: {
    backgroundColor: '#f3f4f6',
  },
  miniDayUndone: {
    backgroundColor: '#9ca3af',
  },
  miniDayComplete: {
    backgroundColor: '#10b981',
  },
  miniDayToday: {
    borderWidth: 1,
    borderColor: '#111827',
  },
});
