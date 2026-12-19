import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import { getDateString, getHabitDayCalendarStatus } from '../utils/habitHelpers';
import { HabitCalendarDayCell } from './HabitCalendarDayCell';

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const GRID_GAP = 3;

interface HabitMonthCalendarProps {
  habit: Habit;
  referenceDate?: Date;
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

export function HabitMonthCalendar({
  habit,
  referenceDate = new Date(),
}: HabitMonthCalendarProps) {
  const { theme } = useAppTheme();
  const todayStr = getDateString(new Date());
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const weeks = useMemo(() => buildMonthWeeks(year, month), [year, month]);

  return (
    <View style={styles.container}>
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map(label => (
          <View key={label} style={styles.headerSlot}>
            <Text style={[styles.weekdayLabel, { color: theme.colors.textMuted }]} numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>

      {weeks.map((week, weekIndex) => (
        <View key={`week-${weekIndex}`} style={styles.weekRow}>
          {week.map((dateStr, dayIndex) => {
            const dayStatus = dateStr
              ? getHabitDayCalendarStatus(habit, dateStr)
              : null;

            return (
              <View key={dateStr ?? `empty-${weekIndex}-${dayIndex}`} style={styles.daySlot}>
                {dateStr && dayStatus ? (
                  <HabitCalendarDayCell
                    fill
                    status={dayStatus.status}
                    progress={dayStatus.progress}
                    isToday={dateStr === todayStr}
                    completeColor={habit.color}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignSelf: 'stretch',
  },
  weekdayRow: {
    flexDirection: 'row',
    width: '100%',
    gap: GRID_GAP,
    marginBottom: 4,
  },
  weekRow: {
    flexDirection: 'row',
    width: '100%',
    gap: GRID_GAP,
    marginBottom: GRID_GAP,
  },
  headerSlot: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 2,
  },
  daySlot: {
    flex: 1,
    aspectRatio: 1,
    minWidth: 0,
  },
  weekdayLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#9ca3af',
    textAlign: 'center',
  },
});
