import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { getDateString, HabitDayCalendarStatus, parseLocalDateString } from '../utils/habitHelpers';
import { HabitCalendarDayCell } from './HabitCalendarDayCell';

const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAY_WIDE = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GRID_GAP = 4;

interface DayEntry {
  date: string;
  status: HabitDayCalendarStatus;
  progress: number;
}

interface HabitThirtyDayGridProps {
  days: DayEntry[];
  completeColor?: string;
}

function buildAlignedWeeks(days: DayEntry[]): (DayEntry | null)[][] {
  if (days.length === 0) return [];
  const startOffset = parseLocalDateString(days[0].date).getDay();
  const cells: (DayEntry | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...days,
  ];
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  const weeks: (DayEntry | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export function HabitThirtyDayGrid({ days, completeColor }: HabitThirtyDayGridProps) {
  const { theme } = useAppTheme();
  const { width, compact } = useDeviceLayout();
  const wide = width >= 900;
  const todayStr = getDateString(new Date());
  const weeks = useMemo(() => buildAlignedWeeks(days), [days]);
  const labels = wide ? WEEKDAY_WIDE : WEEKDAY_SHORT;
  const cellHeight = wide ? 48 : compact ? 34 : 40;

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
          {week.map((day, dayIndex) => (
            <View
              key={day?.date ?? `empty-${weekIndex}-${dayIndex}`}
              style={[styles.daySlot, { height: cellHeight }]}
            >
              {day ? (
                <HabitCalendarDayCell
                  fill
                  status={day.status}
                  progress={day.progress}
                  isToday={day.date === todayStr}
                  completeColor={completeColor}
                  dayNumber={parseLocalDateString(day.date).getDate()}
                />
              ) : null}
            </View>
          ))}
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
