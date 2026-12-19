import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import {
  getHabitDayClock,
  getHabitEndMinutes,
  getHabitScheduleDays,
  getHabitStartMinutes,
  isHabitScheduledForDay,
  isTodo,
} from '../utils/habitHelpers';

const FALLBACKS = ['#C4A15A', '#6E9468', '#D08A5A', '#7A8F6A', '#C48B84', '#8A7A62'];

interface Slice {
  name: string;
  color: string;
  minutes: number;
}

function weeklyMinutes(habit: Habit): number {
  let total = 0;
  for (const day of getHabitScheduleDays(habit)) {
    if (!isHabitScheduledForDay(habit, day) || !getHabitDayClock(habit, day).time) continue;
    const start = getHabitStartMinutes(habit, day);
    const end = getHabitEndMinutes(habit, day);
    if (end > start) total += end - start;
  }
  return total;
}

function formatHours(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours <= 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

function polar(cx: number, cy: number, radius: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function slicePath(cx: number, cy: number, radius: number, start: number, end: number) {
  const sweep = Math.min(end, start + 359.99);
  const large = sweep - start > 180 ? 1 : 0;
  const from = polar(cx, cy, radius, start);
  const to = polar(cx, cy, radius, sweep);
  return `M ${cx} ${cy} L ${from.x} ${from.y} A ${radius} ${radius} 0 ${large} 1 ${to.x} ${to.y} Z`;
}

export function WeekHoursPie({ habits }: { habits: Habit[] }) {
  const { theme } = useAppTheme();
  const slices = useMemo(() => {
    const grouped = new Map<string, Slice>();
    habits.forEach((habit, index) => {
      if (isTodo(habit)) return;
      const minutes = weeklyMinutes(habit);
      if (minutes <= 0) return;
      const name = habit.name.trim() || 'Habit';
      const key = name.toLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.minutes += minutes;
        return;
      }
      grouped.set(key, {
        name,
        color: habit.color || FALLBACKS[index % FALLBACKS.length],
        minutes,
      });
    });
    const ranked = [...grouped.values()].sort((a, b) => b.minutes - a.minutes);
    if (ranked.length <= 6) return ranked;
    const head = ranked.slice(0, 5);
    const rest = ranked.slice(5).reduce((sum, slice) => sum + slice.minutes, 0);
    head.push({ name: 'Other', color: '#A89876', minutes: rest });
    return head;
  }, [habits]);

  const total = slices.reduce((sum, slice) => sum + slice.minutes, 0);
  const leader = slices[0];
  const size = 168;
  const radius = 74;
  const center = size / 2;

  let cursor = 0;
  const arcs = slices.map((slice) => {
    const sweep = total > 0 ? (slice.minutes / total) * 360 : 0;
    const start = cursor;
    cursor += sweep;
    return { ...slice, start, sweep };
  });

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>Week hours</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
        {leader
          ? `Most of the week goes to ${leader.name}`
          : 'Add times to your habits to see where the week goes'}
      </Text>

      {total > 0 && (
        <View style={styles.body}>
          <Svg width={size} height={size}>
            {arcs.map((slice) => (
              <Path
                key={slice.name}
                d={slicePath(center, center, radius, slice.start, slice.start + slice.sweep)}
                fill={slice.color}
                stroke={theme.colors.surface}
                strokeWidth={2}
              />
            ))}
          </Svg>
          <View style={styles.legend}>
            {arcs.map((slice) => {
              const share = Math.round((slice.minutes / total) * 100);
              return (
                <View key={slice.name} style={styles.row}>
                  <View style={[styles.swatch, { backgroundColor: slice.color }]} />
                  <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={1}>
                    {slice.name}
                  </Text>
                  <Text style={[styles.hours, { color: theme.colors.textMuted }]}>
                    {formatHours(slice.minutes)} · {share}%
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  body: {
    marginTop: 16,
    alignItems: 'center',
    gap: 16,
  },
  legend: {
    alignSelf: 'stretch',
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  name: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  hours: {
    fontSize: 13,
    fontWeight: '600',
  },
});
