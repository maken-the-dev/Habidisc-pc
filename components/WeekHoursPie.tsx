import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  icon: string;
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

function ringPath(cx: number, cy: number, inner: number, outer: number, start: number, end: number) {
  const sweep = Math.max(0.01, end - start);
  const large = sweep > 180 ? 1 : 0;
  const outerStart = polar(cx, cy, outer, start);
  const outerEnd = polar(cx, cy, outer, start + sweep);
  const innerEnd = polar(cx, cy, inner, start + sweep);
  const innerStart = polar(cx, cy, inner, start);
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outer} ${outer} 0 ${large} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${inner} ${inner} 0 ${large} 0 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
}

function habitIcon(icon?: string) {
  if (icon && icon in Ionicons.glyphMap) return icon as keyof typeof Ionicons.glyphMap;
  return 'ellipse';
}

function explodeOffset(start: number, sweep: number, distance: number) {
  const mid = start + sweep / 2;
  const point = polar(0, 0, distance, mid);
  return { x: point.x, y: point.y };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function arcPath(cx: number, cy: number, radius: number, start: number, end: number) {
  const sweep = Math.max(0.01, end - start);
  const large = sweep > 180 ? 1 : 0;
  const from = polar(cx, cy, radius, start);
  const to = polar(cx, cy, radius, start + sweep);
  return `M ${from.x} ${from.y} A ${radius} ${radius} 0 ${large} 1 ${to.x} ${to.y}`;
}

function iconInk(color: string) {
  const hex = color.replace('#', '');
  if (hex.length < 6) return '#FFFFFF';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.72 ? '#1B4332' : '#FFFFFF';
}

function placeLabel(
  cx: number,
  cy: number,
  ringMax: number,
  mid: number,
  stageW: number,
  stageH: number,
  labelW: number,
  labelH: number,
) {
  const anchor = polar(cx, cy, ringMax + 18, mid);
  const dx = anchor.x - cx;
  const dy = anchor.y - cy;
  const side = Math.abs(dx) >= Math.abs(dy) * 0.55;
  if (side) {
    const right = dx >= 0;
    return {
      right,
      align: right ? 'left' as const : 'right' as const,
      left: right
        ? clamp(cx + ringMax + 12, 4, stageW - labelW - 4)
        : clamp(cx - ringMax - labelW - 12, 4, stageW - labelW - 4),
      top: clamp(anchor.y - labelH / 2, 2, stageH - labelH - 2),
    };
  }
  const above = dy < 0;
  return {
    right: dx >= 0,
    align: 'center' as const,
    left: clamp(anchor.x - labelW / 2, 4, stageW - labelW - 4),
    top: above
      ? clamp(cy - ringMax - labelH - 8, 2, stageH - labelH - 2)
      : clamp(cy + ringMax + 8, 2, stageH - labelH - 2),
  };
}

function separateLabels<T extends { left: number; top: number }>(
  labels: T[],
  stageH: number,
  labelW: number,
  labelH: number,
) {
  const order = labels.map((label, index) => ({ label, index })).sort((a, b) => a.label.top - b.label.top);
  for (let i = 1; i < order.length; i++) {
    const prev = order[i - 1].label;
    const cur = order[i].label;
    const overlapX = cur.left < prev.left + labelW && prev.left < cur.left + labelW;
    if (overlapX && cur.top < prev.top + labelH + 6) {
      cur.top = prev.top + labelH + 6;
    }
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const cur = order[i].label;
    cur.top = clamp(cur.top, 2, stageH - labelH - 2);
    if (i < order.length - 1) {
      const next = order[i + 1].label;
      const overlapX = cur.left < next.left + labelW && next.left < cur.left + labelW;
      if (overlapX && cur.top + labelH + 6 > next.top) {
        cur.top = Math.max(2, next.top - labelH - 6);
      }
    }
  }
  return labels;
}

export function WeekHoursPie({ habits, compact = false }: { habits: Habit[]; compact?: boolean }) {
  const { theme } = useAppTheme();
  const { desktop } = useDeviceLayout();
  const [hovered, setHovered] = useState<string | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const stageRef = useRef<View>(null);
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
        icon: habit.icon || 'ellipse',
      });
    });
    const ranked = [...grouped.values()].sort((a, b) => b.minutes - a.minutes);
    if (ranked.length <= 6) return ranked;
    const head = ranked.slice(0, 5);
    const rest = ranked.slice(5).reduce((sum, slice) => sum + slice.minutes, 0);
    head.push({ name: 'Other', color: '#A89876', minutes: rest, icon: 'ellipsis-horizontal' });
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

  useEffect(() => {
    if (!WEB) return;
    const node = stageRef.current as unknown as HTMLElement | null;
    if (!node) return;
    const apply = () => {
      const width = Math.round(node.clientWidth);
      const height = Math.round(node.clientHeight);
      if (width < 2 || height < 2) return;
      setBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    apply();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
  }, [total, desktop]);

  if (WEB && !desktop) {
    const rowW = box.width;
    const chart = Math.round(clamp((rowW || 280) * 0.58, 148, 200));
    const cx = chart / 2;
    const cy = chart / 2;
    const outer = chart / 2 - 4;
    const inner = outer * 0.6;
    const midR = (outer + inner) / 2;
    const thickness = outer - inner;
    const capDeg = ((thickness / 2) / midR) * (180 / Math.PI);
    let mobileCursor = 0;
    const mobileArcs = slices.map((slice) => {
      const sweep = total > 0 ? (slice.minutes / total) * 360 : 0;
      const start = mobileCursor;
      mobileCursor += sweep;
      const gap = multi && sweep > capDeg * 2 + 8 ? capDeg * 2 + 5 : multi ? Math.min(4, sweep * 0.2) : 0;
      return { ...slice, start: start + gap / 2, sweep: Math.max(0.4, sweep - gap) };
    });

    return (
      <View
        style={[styles.card, compact && styles.cardCompact, styles.cardMobile, { backgroundColor: theme.colors.surface }]}
        onLayout={(event: LayoutChangeEvent) => {
          const next = Math.round(event.nativeEvent.layout.width - 28);
          setBox((prev) => (prev.width === next ? prev : { width: next, height: prev.height }));
        }}
      >
        <Text style={[styles.title, { color: theme.colors.text }]}>Week hours</Text>
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
          {leader
            ? `Most of the week goes to ${leader.name}`
            : 'Add times to your habits to see where the week goes'}
        </Text>
        {total > 0 ? (
          <View style={styles.mobileBody}>
            <View style={{ width: chart, height: chart }}>
              <Svg width={chart} height={chart}>
                {mobileArcs.map((slice) => {
                  const full = !multi || slice.sweep >= 350;
                  if (full) {
                    return (
                      <Circle
                        key={slice.name}
                        cx={cx}
                        cy={cy}
                        r={midR}
                        stroke={slice.color}
                        strokeWidth={thickness}
                        fill="none"
                      />
                    );
                  }
                  return (
                    <Path
                      key={slice.name}
                      d={arcPath(cx, cy, midR, slice.start, slice.start + slice.sweep)}
                      stroke={slice.color}
                      strokeWidth={thickness}
                      strokeLinecap="round"
                      fill="none"
                    />
                  );
                })}
              </Svg>
              {mobileArcs.map((slice) => {
                const mid = slice.start + slice.sweep / 2;
                const point = polar(cx, cy, midR, mid);
                return (
                  <View
                    key={`${slice.name}-icon`}
                    pointerEvents="none"
                    style={[styles.mobileIcon, { left: point.x - 10, top: point.y - 10 }]}
                  >
                    <Ionicons name={habitIcon(slice.icon)} size={16} color={iconInk(slice.color)} />
                  </View>
                );
              })}
              <View pointerEvents="none" style={styles.mobileCenter}>
                <Text style={[styles.mobileCenterValue, { color: theme.colors.text }]} numberOfLines={1}>
                  {formatHours(total)}
                </Text>
                <Text style={[styles.mobileCenterMeta, { color: theme.colors.textMuted }]}>this week</Text>
              </View>
            </View>
            <View style={styles.mobileLegend}>
              {mobileArcs.map((slice) => {
                const share = Math.round((slice.minutes / total) * 100);
                return (
                  <View key={slice.name} style={styles.mobileLegendItem}>
                    <View style={[styles.mobileSwatch, { backgroundColor: slice.color }]} />
                    <View style={styles.mobileLegendText}>
                      <Text style={[styles.mobileLabelName, { color: slice.color }]} numberOfLines={1}>
                        {slice.name}
                      </Text>
                      <Text style={[styles.mobileLabelMeta, { color: theme.colors.textMuted }]} numberOfLines={1}>
                        {formatHours(slice.minutes)} · {share}%
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
    );
  }

  if (WEB) {
    const stageW = box.width;
    const stageH = box.height;
    const labelW = Math.round(clamp(stageW * 0.22, 92, 118));
    const labelH = 36;
    const maxOuter = Math.max(
      64,
      Math.min(stageW / 2 - labelW - 16, stageH / 2 - labelH - 8, 220),
    );
    const cx = stageW / 2;
    const cy = stageH / 2;
    const innerR = maxOuter * 0.7;
    const ringInner = innerR + 4;
    const ringMin = ringInner + 10;
    const ringMax = maxOuter;
    const maxMinutes = Math.max(...slices.map((slice) => slice.minutes), 1);
    const grayA = theme.colors.surfaceAlt;
    const grayB = theme.colors.border;
    const ready = stageW > 80 && stageH > 80;

    return (
      <View style={[styles.card, compact && styles.cardCompact, { backgroundColor: theme.colors.surface }]}>
        <Text style={[styles.title, { color: theme.colors.text }]}>Week hours</Text>
        <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
          {leader
            ? `Most of the week goes to ${leader.name}`
            : 'Add times to your habits to see where the week goes'}
        </Text>

        {total > 0 ? (
          <View
            ref={stageRef}
            style={styles.webStage}
            onLayout={(event: LayoutChangeEvent) => {
              const { width, height } = event.nativeEvent.layout;
              if (width < 2 || height < 2) return;
              setBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
            }}
          >
            {ready ? (
            <View style={{ width: stageW, height: stageH, position: 'relative' }}>
            <Svg width={stageW} height={stageH}>
              {arcs.map((slice, index) => {
                const full = !multi || slice.sweep >= 359;
                const lifted = hovered === slice.name;
                const dimmed = hovered != null && hovered !== slice.name;
                const outer = ringMin + ((slice.minutes / maxMinutes) * (ringMax - ringMin));
                const shift = lifted ? explodeOffset(slice.start, slice.sweep, full ? 0 : 6) : { x: 0, y: 0 };
                const transform = lifted
                  ? `translate(${shift.x.toFixed(2)}, ${shift.y.toFixed(2)})`
                  : undefined;
                const innerPath = full ? null : slicePath(cx, cy, innerR, slice.start, slice.start + slice.sweep);
                const outerPath = full ? null : ringPath(cx, cy, ringInner, outer, slice.start, slice.start + slice.sweep);
                return (
                  <G
                    key={slice.name}
                    transform={transform}
                    opacity={dimmed ? 0.34 : 1}
                    {...({ style: { transition: 'transform 160ms ease, opacity 160ms ease' } } as object)}
                  >
                    {full ? (
                      <Circle cx={cx} cy={cy} r={innerR} fill={index % 2 === 0 ? grayA : grayB} />
                    ) : (
                      <Path
                        d={innerPath!}
                        fill={index % 2 === 0 ? grayA : grayB}
                        stroke={theme.colors.surface}
                        strokeWidth={3}
                      />
                    )}
                    {full ? (
                      <>
                        <Circle cx={cx} cy={cy} r={outer} fill={slice.color} />
                        <Circle cx={cx} cy={cy} r={ringInner} fill={theme.colors.surface} />
                      </>
                    ) : (
                      <Path
                        d={outerPath!}
                        fill={slice.color}
                        stroke={theme.colors.surface}
                        strokeWidth={3}
                        strokeLinejoin="round"
                      />
                    )}
                    {full ? (
                      <Circle
                        cx={cx}
                        cy={cy}
                        r={outer}
                        fill="transparent"
                        onMouseEnter={() => setHover(slice.name)}
                        onMouseLeave={() => setHover(null)}
                        {...({ style: { cursor: 'pointer' } } as object)}
                      />
                    ) : (
                      <Path
                        d={slicePath(cx, cy, outer, slice.start, slice.start + slice.sweep)}
                        fill="transparent"
                        onMouseEnter={() => setHover(slice.name)}
                        onMouseLeave={() => setHover(null)}
                        {...({ style: { cursor: 'pointer' } } as object)}
                      />
                    )}
                  </G>
                );
              })}
            </Svg>
            {arcs.map((slice) => {
              const mid = slice.start + slice.sweep / 2;
              const iconAt = polar(cx, cy, innerR * 0.62, mid);
              const dimmed = hovered != null && hovered !== slice.name;
              return (
                <View
                  key={`${slice.name}-icon`}
                  pointerEvents="none"
                  style={[
                    styles.webIcon,
                    {
                      left: iconAt.x - 13,
                      top: iconAt.y - 13,
                      opacity: dimmed ? 0.34 : 1,
                    },
                  ]}
                >
                  <Ionicons name={habitIcon(slice.icon)} size={22} color={slice.color} />
                </View>
              );
            })}
            {separateLabels(
              arcs.map((slice) => {
                const mid = slice.start + slice.sweep / 2;
                return {
                  slice,
                  ...placeLabel(cx, cy, ringMax, mid, stageW, stageH, labelW, labelH),
                };
              }),
              stageH,
              labelW,
              labelH,
            ).map((spot) => {
              const slice = spot.slice;
              const share = Math.round((slice.minutes / total) * 100);
              const lit = hovered === slice.name;
              return (
                <Pressable
                  key={`${slice.name}-label`}
                  onHoverIn={() => setHover(slice.name)}
                  onHoverOut={() => setHover(null)}
                  style={[
                    styles.webLabel,
                    spot.align === 'center'
                      ? styles.webLabelCenter
                      : spot.right
                        ? styles.webLabelRight
                        : styles.webLabelLeft,
                    {
                      width: labelW,
                      top: spot.top,
                      left: spot.left,
                      opacity: hovered && !lit ? 0.4 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.webLabelName, { color: slice.color }]} numberOfLines={1}>
                    {slice.name}
                  </Text>
                  <Text style={[styles.webLabelMeta, { color: theme.colors.textMuted }]} numberOfLines={2}>
                    {formatHours(slice.minutes)} · {share}%
                  </Text>
                </Pressable>
              );
            })}
            </View>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }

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
  cardMobile: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    overflow: 'visible',
  },
  mobileBody: {
    marginTop: 12,
    width: '100%',
    alignItems: 'center',
  },
  mobileLegend: {
    marginTop: 14,
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
  },
  mobileLegendItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  mobileSwatch: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mobileLegendText: {
    flex: 1,
    minWidth: 0,
  },
  mobileSide: {
    position: 'relative',
  },
  mobileLabel: {
    position: 'absolute',
  },
  mobileLabelLeft: {
    alignItems: 'flex-end',
    paddingRight: 6,
  },
  mobileLabelRight: {
    alignItems: 'flex-start',
    paddingLeft: 6,
  },
  mobileLabelName: {
    fontSize: 12,
    fontWeight: '800',
  },
  mobileLabelMeta: {
    marginTop: 1,
    fontSize: 10,
    fontWeight: '600',
  },
  mobileIcon: {
    position: 'absolute',
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileCenterValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  mobileCenterMeta: {
    marginTop: 1,
    fontSize: 10,
    fontWeight: '600',
  },
  webStage: {
    flex: 1,
    minHeight: 0,
    marginTop: 8,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webIcon: {
    position: 'absolute',
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webLabel: {
    position: 'absolute',
  },
  webLabelRight: {
    alignItems: 'flex-start',
  },
  webLabelLeft: {
    alignItems: 'flex-end',
  },
  webLabelCenter: {
    alignItems: 'center',
  },
  webLabelName: {
    fontSize: 13,
    fontWeight: '800',
  },
  webLabelMeta: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14,
  },
});
