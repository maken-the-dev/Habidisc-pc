import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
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
const WEB = Platform.OS === 'web';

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
  const sweep = Math.max(0.01, end - start);
  const large = sweep > 180 ? 1 : 0;
  const from = polar(cx, cy, radius, start);
  const to = polar(cx, cy, radius, start + sweep);
  return `M ${cx} ${cy} L ${from.x} ${from.y} A ${radius} ${radius} 0 ${large} 1 ${to.x} ${to.y} Z`;
}

function explodeOffset(start: number, sweep: number, distance: number) {
  const mid = start + sweep / 2;
  const point = polar(0, 0, distance, mid);
  return { x: point.x, y: point.y };
}

export function WeekHoursPie({ habits, compact = false }: { habits: Habit[]; compact?: boolean }) {
  const { theme } = useAppTheme();
  const { desktop } = useDeviceLayout();
  const [hovered, setHovered] = useState<string | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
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
  const fitted = compact && box.height > 0
    ? Math.min(desktop ? 240 : 168, Math.max(140, box.height - 120), Math.max(140, box.width * 0.38))
    : compact ? (desktop ? 188 : 156) : desktop ? 220 : 196;
  const size = Math.round(fitted);
  const pad = 14;
  const radius = size / 2 - pad;
  const center = size / 2;
  const multi = slices.length > 1;

  let cursor = 0;
  const arcs = slices.map((slice) => {
    const sweep = total > 0 ? (slice.minutes / total) * 360 : 0;
    const start = cursor;
    cursor += sweep;
    const gap = multi && sweep > 8 ? 1.4 : 0;
    return { ...slice, start: start + gap / 2, sweep: Math.max(0.2, sweep - gap) };
  });

  const active = arcs.find((slice) => slice.name === hovered) ?? null;
  const caption = active
    ? `${active.name} · ${formatHours(active.minutes)} · ${Math.round((active.minutes / total) * 100)}%`
    : `${formatHours(total)} this week`;

  const setHover = (name: string | null) => {
    if (WEB) setHovered(name);
  };

  return (
    <View
      style={[styles.card, compact && styles.cardCompact, { backgroundColor: theme.colors.surface }]}
      onLayout={compact ? (event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
      } : undefined}
    >
      <Text style={[styles.title, { color: theme.colors.text }]}>Week hours</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
        {leader
          ? `Most of the week goes to ${leader.name}`
          : 'Add times to your habits to see where the week goes'}
      </Text>

      {total > 0 && (
        <View style={[styles.body, (desktop || compact) && styles.bodyWide, compact && styles.bodyCompact]}>
          <View style={styles.chartWrap}>
            <Svg width={size} height={size}>
              {arcs.map((slice) => {
                const full = !multi || slice.sweep >= 359;
                const lifted = WEB && hovered === slice.name;
                const dimmed = WEB && hovered != null && hovered !== slice.name;
                const shift = lifted ? explodeOffset(slice.start, slice.sweep, full ? 0 : 10) : { x: 0, y: 0 };
                const scale = lifted && full ? 1.045 : 1;
                const transform = lifted
                  ? `translate(${(center + shift.x).toFixed(2)}, ${(center + shift.y).toFixed(2)}) scale(${scale}) translate(${(-center).toFixed(2)}, ${(-center).toFixed(2)})`
                  : undefined;
                const path = full ? null : slicePath(center, center, radius, slice.start, slice.start + slice.sweep);
                return (
                  <G key={slice.name}>
                    <G
                      transform={transform}
                      opacity={dimmed ? 0.38 : 1}
                      pointerEvents={WEB ? 'none' : undefined}
                      {...(WEB ? ({ style: { transition: 'transform 160ms ease, opacity 160ms ease' } } as object) : null)}
                    >
                      {full ? (
                        <Circle
                          cx={center}
                          cy={center}
                          r={radius}
                          fill={slice.color}
                          stroke={theme.colors.surface}
                          strokeWidth={3}
                        />
                      ) : (
                        <Path
                          d={path!}
                          fill={slice.color}
                          stroke={theme.colors.surface}
                          strokeWidth={2.5}
                          strokeLinejoin="round"
                        />
                      )}
                    </G>
                    {WEB &&
                      (full ? (
                        <Circle
                          cx={center}
                          cy={center}
                          r={radius}
                          fill="transparent"
                          onMouseEnter={() => setHover(slice.name)}
                          onMouseLeave={() => setHover(null)}
                          {...({ style: { cursor: 'pointer' } } as object)}
                        />
                      ) : (
                        <Path
                          d={path!}
                          fill="transparent"
                          onMouseEnter={() => setHover(slice.name)}
                          onMouseLeave={() => setHover(null)}
                          {...({ style: { cursor: 'pointer' } } as object)}
                        />
                      ))}
                  </G>
                );
              })}
            </Svg>
            <Text style={[styles.caption, { color: theme.colors.textMuted }]}>{caption}</Text>
          </View>
          <View style={[styles.legend, desktop && styles.legendWide, compact && styles.legendCompact]}>
            {arcs.map((slice) => {
              const share = Math.round((slice.minutes / total) * 100);
              const lit = hovered === slice.name;
              return (
                <Pressable
                  key={slice.name}
                  onHoverIn={() => setHover(slice.name)}
                  onHoverOut={() => setHover(null)}
                  style={[
                    styles.row,
                    lit && { backgroundColor: theme.colors.surfaceAlt },
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: slice.color }]} />
                  <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={1}>
                    {slice.name}
                  </Text>
                  <Text style={[styles.hours, { color: theme.colors.textMuted }]}>
                    {formatHours(slice.minutes)} · {share}%
                  </Text>
                </Pressable>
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
  cardCompact: {
    flex: 1,
    minHeight: 0,
    marginBottom: 0,
    padding: 14,
    overflow: 'hidden',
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
    gap: 12,
  },
  bodyWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
  },
  bodyCompact: {
    flex: 1,
    minHeight: 0,
    marginTop: 10,
    gap: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartWrap: {
    alignItems: 'center',
  },
  caption: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
  },
  legend: {
    alignSelf: 'stretch',
    gap: 4,
  },
  legendWide: {
    flex: 1,
  },
  legendCompact: {
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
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
