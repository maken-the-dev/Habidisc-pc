import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';
import { getDateString, getHabitDayCalendarStatus, parseLocalDateString } from '../utils/habitHelpers';
import { HabitCalendarDayCell } from './HabitCalendarDayCell';

const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAY_WIDE = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GRID_GAP = 4;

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
  const { width, compact } = useDeviceLayout();
  const wide = width >= 900;
  const todayStr = getDateString(new Date());
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const weeks = useMemo(() => buildMonthWeeks(year, month), [year, month]);
  const labels = wide ? WEEKDAY_WIDE : WEEKDAY_SHORT;
  const cellHeight = wide ? 52 : compact ? 36 : 42;

  return (
    <View style={styles.container}>
      <View style={[styles.weekdayRow, { borderBottomColor: theme.colors.border }]}>
        {labels.map(label => (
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
            const dayNumber = dateStr ? parseLocalDateString(dateStr).getDate() : undefined;

            return (
              <View
                key={dateStr ?? `empty-${weekIndex}-${dayIndex}`}
                style={[styles.daySlot, { height: cellHeight }]}
              >
                {dateStr && dayStatus ? (
                  <HabitCalendarDayCell
                    fill
                    status={dayStatus.status}
                    progress={dayStatus.progress}
                    isToday={dateStr === todayStr}
                    completeColor={habit.color}
                    dayNumber={dayNumber}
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
    marginBottom: 6,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
  },
  daySlot: {
    flex: 1,
    minWidth: 0,
  },
  weekdayLabel: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
});
