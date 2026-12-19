import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import { AudioService } from '../utils/audioService';
import { getDateString, isHabitCompleted, isHabitScheduledForDay, isTodo } from '../utils/habitHelpers';

interface RingPalette {
  filled: string;
  unfilled: string;
  unfilledStroke: string;
  accentText: string;
}

const START_DEG = 2;
const END_DEG = 242;
const TOTAL_DAYS = 31;
const RINGS_PER_PAGE = 5;
const STEP_DEG = (END_DEG - START_DEG) / TOTAL_DAYS;
const SPIN_MAX = 0;
const SPIN_MIN = -(TOTAL_DAYS - 1) * STEP_DEG;

function spinTick() {
  Haptics.selectionAsync().catch(() => {});
  AudioService.playDayTick();
}
/** Default window shows days 1–11; spin up to reveal later days. */
const VIEW_DAYS = 11;
const VIEW_END_DEG = START_DEG + VIEW_DAYS * STEP_DEG;
const VISIBLE_END_DEG = VIEW_END_DEG + 2;
const WEDGE_START_DEG = START_DEG - 8;

function rayXAt(cx: number, cy: number, y: number, deg: number) {
  const rad = degToRad(deg);
  const cos = Math.cos(rad);
  if (Math.abs(cos) < 1e-4) return cx;
  const t = (cy - y) / cos;
  if (t <= 0) return cx;
  return cx + t * Math.sin(rad);
}

function visibleWedgePath(layout: ReturnType<typeof ringLayout>) {
  const radius = layout.labelRadius + layout.dayFont * 2;
  const start = polarToXY(layout.cx, layout.cy, radius, degToRad(WEDGE_START_DEG));
  const end = polarToXY(layout.cx, layout.cy, radius, degToRad(VISIBLE_END_DEG));
  const large = VISIBLE_END_DEG - WEDGE_START_DEG > 180 ? 1 : 0;
  const f = (n: number) => n.toFixed(2);
  return `M ${f(layout.cx)} ${f(layout.cy)} L ${f(start.x)} ${f(start.y)} A ${f(radius)} ${f(radius)} 0 ${large} 1 ${f(end.x)} ${f(end.y)} Z`;
}

/** Hide arc segments left of each habit name bar's right edge. */
function nameEdgeMask(layout: ReturnType<typeof ringLayout>) {
  if (layout.barRights.length === 0) return '';
  const f = (n: number) => n.toFixed(2);
  const bands: { top: number; bottom: number; right: number }[] = [];

  layout.radii.forEach((radius, index) => {
    const next = layout.radii[index + 1];
    const gap = next == null ? 0 : radius - next - layout.thickness;
    const half = Math.max(0, gap / 2 - 0.25);
    const ringTop = layout.cy - radius - layout.thickness / 2;
    const ringBottom = layout.cy - radius + layout.thickness / 2;
    bands.push({
      top: ringTop - half,
      bottom: ringBottom + half,
      right: layout.barRights[index],
    });
  });

  return bands
    .map((band) => {
      if (!(band.bottom > band.top)) return '';
      const xTop = Math.min(rayXAt(layout.cx, layout.cy, band.top, WEDGE_START_DEG) + 0.4, band.right);
      const xBot = Math.min(rayXAt(layout.cx, layout.cy, band.bottom, WEDGE_START_DEG) + 0.4, band.right);
      if (xTop >= band.right - 0.05 && xBot >= band.right - 0.05) return '';
      return `M ${f(xTop)} ${f(band.top)} L ${f(band.right)} ${f(band.top)} L ${f(band.right)} ${f(band.bottom)} L ${f(xBot)} ${f(band.bottom)} Z`;
    })
    .join(' ');
}

function horizontalClipBottom(layout: ReturnType<typeof ringLayout>) {
  return layout.cy - layout.labelRadius * Math.cos(degToRad(VIEW_END_DEG)) + layout.dayFont * 1.6;
}

const SHORT_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
] as const;

const INK = '#1B3A2F';
const CREAM = { r: 246, g: 241, b: 230 };

const RING_PALETTES: RingPalette[] = [
  { filled: '#C4A15A', unfilled: '#F3E6C4', unfilledStroke: '#E6D4A4', accentText: '#6B5344' },
  { filled: '#D08A5A', unfilled: '#F6E2D0', unfilledStroke: '#E8CDB8', accentText: '#6B3E28' },
  { filled: '#6E9468', unfilled: '#E4EEDC', unfilledStroke: '#C9D8C0', accentText: '#2F4A32' },
  { filled: '#C48B84', unfilled: '#F6E6E2', unfilledStroke: '#E8D0CA', accentText: '#6A403C' },
  { filled: '#7A8F6A', unfilled: '#E7EEDC', unfilledStroke: '#D0DCC4', accentText: '#3A4A32' },
];

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function polarToXY(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.sin(angleRad),
    y: cy - r * Math.cos(angleRad),
  };
}

function parseColor(input: string): { r: number; g: number; b: number } | null {
  const hex = input.trim().match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hex) {
    const raw = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    const n = parseInt(raw, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const rgb = input.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!rgb) return null;
  return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) };
}

function withAlpha(color: string, alpha: number) {
  const rgb = parseColor(color);
  if (!rgb) return color;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function channelMix(from: number, to: number, amount: number) {
  return Math.round(from + (to - from) * amount);
}

function mixColor(input: string, toward: { r: number; g: number; b: number }, amount: number, fallback: string) {
  const rgb = parseColor(input);
  if (!rgb) return fallback;
  return `rgb(${channelMix(rgb.r, toward.r, amount)}, ${channelMix(rgb.g, toward.g, amount)}, ${channelMix(rgb.b, toward.b, amount)})`;
}

function textOn(color: string) {
  const rgb = parseColor(color);
  if (!rgb) return INK;
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance > 0.64 ? INK : '#FFFFFF';
}

function paletteFor(color: string | undefined, index: number): RingPalette {
  const fallback = RING_PALETTES[index % RING_PALETTES.length];
  if (!color || !parseColor(color)) return fallback;
  const filled = color;
  return {
    filled,
    unfilled: mixColor(filled, CREAM, 0.74, fallback.unfilled),
    unfilledStroke: mixColor(filled, CREAM, 0.5, fallback.unfilledStroke),
    accentText: mixColor(filled, { r: 27, g: 58, b: 47 }, 0.55, fallback.accentText),
  };
}

interface ChartRing {
  id: string;
  name: string;
  color: string;
  time: string;
  habits: Habit[];
}

function chartRings(habits: Habit[]): ChartRing[] {
  const groups = new Map<string, Habit[]>();
  for (const habit of habits) {
    if (isTodo(habit)) continue;
    const key = habit.name.trim().toLowerCase();
    const list = groups.get(key);
    if (list) list.push(habit);
    else groups.set(key, [habit]);
  }
  return [...groups.entries()]
    .map(([id, members]) => {
      const sorted = [...members].sort(
        (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')
      );
      const lead = sorted[0];
      return {
        id,
        name: lead.name.trim() || lead.name,
        color: lead.color,
        time: lead.time || '99:99',
        habits: sorted,
      };
    })
    .sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name));
}

function ringDayScheduled(ring: ChartRing, date: Date): boolean {
  return ring.habits.some((habit) => isHabitScheduledForDay(habit, date.getDay()));
}

function ringDayComplete(ring: ChartRing, date: Date, dateStr: string): boolean {
  const scheduled = ring.habits.filter((habit) => isHabitScheduledForDay(habit, date.getDay()));
  if (scheduled.length === 0) return false;
  return scheduled.some((habit) => isHabitCompleted(habit, dateStr));
}

function ringLayout(count: number) {
  const gap = 6;
  const thickness = count <= 5 ? 40 : count <= 7 ? 32 : 28;
  const centerR = 96;
  const innerEdge = centerR + 14;
  const outerEdge = innerEdge + count * thickness + Math.max(0, count - 1) * gap;
  const outerMid = outerEdge - thickness / 2;
  const radii = Array.from({ length: count }, (_, index) => outerMid - index * (thickness + gap));
  const labelRadius = outerEdge + (count <= 2 ? 42 : count <= 4 ? 34 : 26);
  const dayFont = Math.max(7, labelRadius * 0.042);
  const pad = Math.max(16, dayFont * 1.4);
  const cx = pad - labelRadius * Math.sin(degToRad(END_DEG));
  const cy = pad + labelRadius;
  const barLeft = 10;
  const dayStart = degToRad(START_DEG);
  const topPad = Math.max(3, outerEdge * 0.016);
  const bottomPad = Math.max(1, outerEdge * 0.003);
  const barRights = radii.map((radius, index) => {
    const blend = count <= 1 ? 0 : index / (count - 1);
    const inset = topPad + (bottomPad - topPad) * blend;
    const innerEdgeX = cx + (radius - thickness / 2) * Math.sin(dayStart);
    return innerEdgeX - inset;
  });
  return {
    cx,
    cy,
    viewW: cx + labelRadius + pad,
    viewH: cy + labelRadius + pad,
    thickness,
    radii,
    labelRadius,
    dayFont,
    barLeft,
    barRights,
    centerR,
    pad,
  };
}

function visibleBounds(layout: ReturnType<typeof ringLayout>, fullDisc = false) {
  const reach = layout.labelRadius + layout.dayFont * 2;
  const outer = (layout.radii[0] ?? layout.centerR) + layout.thickness / 2;
  let minX = layout.barLeft;
  let maxX = layout.barLeft;
  let minY = layout.cy;
  let maxY = layout.cy;
  const endDeg = fullDisc ? END_DEG : VISIBLE_END_DEG;
  const samples = fullDisc
    ? Array.from({ length: 13 }, (_, index) => START_DEG + ((endDeg - START_DEG) * index) / 12)
    : [START_DEG, 90, VISIBLE_END_DEG];
  for (const deg of samples) {
    for (const radius of [reach, outer]) {
      const point = polarToXY(layout.cx, layout.cy, radius, degToRad(deg));
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }
  }
  return {
    left: minX,
    top: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

function legacyFit(layout: ReturnType<typeof ringLayout>, boxW: number, boxH: number) {
  const contentLeft = Math.min(layout.barLeft, layout.pad * 0.25);
  const contentRight = layout.cx + layout.labelRadius * Math.sin(degToRad(VIEW_END_DEG)) + layout.dayFont * 1.6;
  const contentTop = layout.pad * 0.2;
  const contentBottom = horizontalClipBottom(layout);
  const contentW = Math.max(1, contentRight - contentLeft);
  const contentH = Math.max(1, contentBottom - contentTop);
  const scale = boxW > 0 && boxH > 0
    ? Math.min(boxW / contentW, boxH / contentH) * 1.14
    : 0;
  return {
    scale,
    canvasLeft: 2 - contentLeft * scale,
    canvasTop: 2 - contentTop * scale,
  };
}

function fitArc(layout: ReturnType<typeof ringLayout>, boxW: number, boxH: number, fullDisc = false) {
  const bounds = visibleBounds(layout, fullDisc);
  const margin = 8;
  const availW = Math.max(1, boxW - margin * 2);
  const availH = Math.max(1, boxH - margin * 2);
  const scale = boxW > 0 && boxH > 0
    ? Math.min(availW / bounds.width, availH / bounds.height)
    : 0;
  return {
    scale,
    canvasLeft: margin + (availW - bounds.width * scale) / 2 - bounds.left * scale,
    canvasTop: margin + (availH - bounds.height * scale) / 2 - bounds.top * scale,
  };
}

function buildRoundedSegmentPath(
  cx: number,
  cy: number,
  rMid: number,
  thickness: number,
  dayIndex: number,
  gapPx = 4.2,
  cornerRadius = 5.5
): string {
  const stepDeg = (END_DEG - START_DEG) / TOTAL_DAYS;
  const aStart = degToRad(START_DEG + dayIndex * stepDeg);
  const aEnd = degToRad(START_DEG + (dayIndex + 1) * stepDeg);

  const r1 = rMid - thickness / 2;
  const r2 = rMid + thickness / 2;
  const halfGap = gapPx / 2;

  const da1 = halfGap / r1;
  const da2 = halfGap / r2;

  const t1Start = aStart + da1;
  const t1End = aEnd - da1;
  const t2Start = aStart + da2;
  const t2End = aEnd - da2;

  const innerArcLen = (t1End - t1Start) * r1;
  const cIn = Math.max(2, Math.min(cornerRadius, innerArcLen * 0.38, thickness * 0.35));
  const cOut = Math.max(2, Math.min(cornerRadius, thickness * 0.35));

  const rOutInset = r2 - cOut;
  const rInInset = r1 + cIn;
  const daOutInset = halfGap / rOutInset;
  const daInInset = halfGap / rInInset;

  const p1 = polarToXY(cx, cy, r2, t2Start + cOut / r2);
  const p2 = polarToXY(cx, cy, r2, t2End - cOut / r2);
  const cTR = polarToXY(cx, cy, r2, t2End);
  const p3 = polarToXY(cx, cy, rOutInset, aEnd - daOutInset);
  const p4 = polarToXY(cx, cy, rInInset, aEnd - daInInset);
  const cBR = polarToXY(cx, cy, r1, t1End);
  const p5 = polarToXY(cx, cy, r1, t1End - cIn / r1);
  const p6 = polarToXY(cx, cy, r1, t1Start + cIn / r1);
  const cBL = polarToXY(cx, cy, r1, t1Start);
  const p7 = polarToXY(cx, cy, rInInset, aStart + daInInset);
  const p8 = polarToXY(cx, cy, rOutInset, aStart + daOutInset);
  const cTL = polarToXY(cx, cy, r2, t2Start);

  const f = (n: number) => n.toFixed(2);

  return [
    `M ${f(p1.x)} ${f(p1.y)}`,
    `A ${f(r2)} ${f(r2)} 0 0 1 ${f(p2.x)} ${f(p2.y)}`,
    `Q ${f(cTR.x)} ${f(cTR.y)} ${f(p3.x)} ${f(p3.y)}`,
    `L ${f(p4.x)} ${f(p4.y)}`,
    `Q ${f(cBR.x)} ${f(cBR.y)} ${f(p5.x)} ${f(p5.y)}`,
    `A ${f(r1)} ${f(r1)} 0 0 0 ${f(p6.x)} ${f(p6.y)}`,
    `Q ${f(cBL.x)} ${f(cBL.y)} ${f(p7.x)} ${f(p7.y)}`,
    `L ${f(p8.x)} ${f(p8.y)}`,
    `Q ${f(cTL.x)} ${f(cTL.y)} ${f(p1.x)} ${f(p1.y)}`,
    'Z',
  ].join(' ');
}

function getDayLabelTransform(cx: number, cy: number, dayIndex: number, labelRadius: number) {
  const stepDeg = (END_DEG - START_DEG) / TOTAL_DAYS;
  const midDeg = START_DEG + (dayIndex + 0.5) * stepDeg;
  const pos = polarToXY(cx, cy, labelRadius, degToRad(midDeg));
  const rotationDeg = midDeg;
  return { x: pos.x, y: pos.y, rotationDeg };
}

function getSegmentCenter(cx: number, cy: number, radius: number, dayIndex: number) {
  const stepDeg = (END_DEG - START_DEG) / TOTAL_DAYS;
  const midDeg = START_DEG + (dayIndex + 0.5) * stepDeg;
  return polarToXY(cx, cy, radius, degToRad(midDeg));
}

function EmptyMonthChart() {
  const { theme } = useAppTheme();
  const layout = useMemo(() => ringLayout(1), []);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const placed = fitArc(layout, box.width, box.height, Platform.OS === 'web');
  const scale = placed.scale;
  const canvasWidth = layout.viewW * scale;
  const canvasHeight = layout.viewH * scale;
  const radius = layout.radii[0];
  const segments = useMemo(
    () => Array.from({ length: TOTAL_DAYS }, (_, dayIndex) =>
      buildRoundedSegmentPath(layout.cx, layout.cy, radius, layout.thickness, dayIndex)
    ),
    [layout, radius]
  );
  const centerDiameter = layout.centerR * 2 * scale;

  return (
    <View
      style={[styles.sheet, styles.placeholderSheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
      onLayout={(event) => {
        const next = { width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height };
        setBox((current) => (current.width === next.width && current.height === next.height ? current : next));
      }}
    >
      {scale > 0 && (
        <View style={[styles.canvas, { position: 'absolute', width: canvasWidth, height: canvasHeight, left: placed.canvasLeft, top: placed.canvasTop }]}>
          <Svg width={canvasWidth} height={canvasHeight} viewBox={`0 0 ${layout.viewW} ${layout.viewH}`}>
            {segments.map((path, index) => (
              <Path
                key={index}
                d={path}
                fill={theme.colors.primarySoft}
                stroke={theme.colors.border}
                strokeWidth={1}
              />
            ))}
            <Circle cx={layout.cx} cy={layout.cy} r={layout.centerR} fill={theme.colors.bg} />
          </Svg>
          <View
            style={[
              styles.centerOverlay,
              {
                width: centerDiameter,
                height: centerDiameter,
                left: layout.cx * scale - centerDiameter / 2,
                top: layout.cy * scale - centerDiameter / 2,
                borderRadius: centerDiameter / 2,
                paddingHorizontal: 12,
              },
            ]}
          >
            <Text style={[styles.placeholderTitle, { color: theme.colors.text }]}>No habits yet</Text>
            <Text style={[styles.placeholderBody, { color: theme.colors.textMuted }]}>
              Create your first habit and track your progress
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

function MonthChart({
  habits,
  onToggle,
}: {
  habits: Habit[];
  onToggle?: (habitId: string, date: string) => void;
}) {
  const { theme } = useAppTheme();
  const { width: windowW } = useWindowDimensions();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hoveredBead, setHoveredBead] = useState<string | null>(null);
  const webInteractive = Platform.OS === 'web' && !!onToggle;
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [monthIndex, setMonthIndex] = useState(now.getMonth());

  const rings = useMemo(() => chartRings(habits), [habits]);
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(rings.length / RINGS_PER_PAGE));
  const safePage = Math.min(page, pageCount - 1);
  const visibleRings = rings.slice(safePage * RINGS_PER_PAGE, safePage * RINGS_PER_PAGE + RINGS_PER_PAGE);

  const layout = useMemo(() => ringLayout(Math.max(visibleRings.length, 1)), [visibleRings.length]);
  const hasActive = activeId != null && visibleRings.some((habit) => habit.id === activeId);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const isCurrentMonth = year === now.getFullYear() && monthIndex === now.getMonth();
  const todayDay = isCurrentMonth ? now.getDate() : null;

  const geometry = useMemo(() => {
    const segments = layout.radii.map((radius) =>
      Array.from({ length: TOTAL_DAYS }, (_, dayIndex) => ({
        dayIndex,
        day: dayIndex + 1,
        path: buildRoundedSegmentPath(layout.cx, layout.cy, radius, layout.thickness, dayIndex),
        center: getSegmentCenter(layout.cx, layout.cy, radius, dayIndex),
      }))
    );
    const dayLabels = Array.from({ length: TOTAL_DAYS }, (_, dayIndex) => ({
      day: dayIndex + 1,
      label: String(dayIndex + 1).padStart(2, '0'),
      ...getDayLabelTransform(layout.cx, layout.cy, dayIndex, layout.labelRadius),
    }));
    return { segments, dayLabels };
  }, [layout]);

  const sideInset = pageCount > 1 ? 36 : 0;
  const fitWidth = Math.max(0, (Platform.OS === 'web' ? box.width : windowW >= 768 ? Math.min(box.width, 520) : box.width) - sideInset * 2);
  const fitHeight = box.height;
  const fullDisc = Platform.OS === 'web';
  const placed = fullDisc
    ? fitArc(layout, fitWidth, fitHeight, true)
    : visibleRings.length >= RINGS_PER_PAGE
      ? legacyFit(layout, fitWidth, fitHeight)
      : fitArc(layout, fitWidth, fitHeight);
  const scale = placed.scale;
  const canvasWidth = layout.viewW * scale;
  const canvasHeight = layout.viewH * scale;
  const canvasTop = placed.canvasTop;
  const canvasLeft = placed.canvasLeft;
  const clipHeight = fullDisc
    ? fitHeight
    : Math.min(
      fitHeight,
      Math.max(1, canvasTop + horizontalClipBottom(layout) * scale + 6),
    );
  const centerDiameter = layout.centerR * 2 * scale;
  const pivotX = layout.cx * scale;
  const pivotY = layout.cy * scale;
  const rotation = useSharedValue(0);
  const pivotXSV = useSharedValue(0);
  const pivotYSV = useSharedValue(0);
  const startAngle = useSharedValue(0);
  const startSpin = useSharedValue(0);
  const lastTick = useSharedValue(0);
  const centerX = useSharedValue(0);
  const centerY = useSharedValue(0);
  const spunKey = useRef('');
  useLayoutEffect(() => {
    if (scale <= 0) return;
    pivotXSV.value = pivotX;
    pivotYSV.value = pivotY;
    centerX.value = canvasLeft + pivotX;
    centerY.value = canvasTop + pivotY;
  }, [canvasLeft, canvasTop, centerX, centerY, pivotX, pivotXSV, pivotY, pivotYSV, scale]);

  const spinStyle = useAnimatedStyle(() => ({
    transformOrigin: [pivotXSV.value, pivotYSV.value, 0],
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  useEffect(() => {
    if (scale <= 0) return;
    if (fullDisc) {
      cancelAnimation(rotation);
      rotation.value = 0;
      return;
    }
    const spinKey = `${year}-${monthIndex}-${todayDay ?? 'na'}`;
    if (spunKey.current === spinKey) return;
    spunKey.current = spinKey;
    const target = isCurrentMonth && todayDay != null
      ? Math.max(SPIN_MIN, Math.min(SPIN_MAX, -(todayDay - 1) * STEP_DEG))
      : 0;
    const duration = Math.min(900, 320 + Math.abs(target) * 3.2);
    cancelAnimation(rotation);
    rotation.value = 0;
    rotation.value = withTiming(target, { duration, easing: Easing.out(Easing.cubic) });
  }, [fullDisc, isCurrentMonth, monthIndex, rotation, scale, todayDay, year]);

  useEffect(() => () => cancelAnimation(rotation), [rotation]);

  const spinGesture = useMemo(() => {
    return Gesture.Pan()
      .minDistance(4)
      .onBegin((event) => {
        startAngle.value = Math.atan2(event.x - centerX.value, -(event.y - centerY.value));
        startSpin.value = rotation.value;
        lastTick.value = Math.round(rotation.value / STEP_DEG);
      })
      .onUpdate((event) => {
        const angle = Math.atan2(event.x - centerX.value, -(event.y - centerY.value));
        let delta = angle - startAngle.value;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        let next = startSpin.value + (delta * 180) / Math.PI;
        if (next > SPIN_MAX) next = SPIN_MAX + (next - SPIN_MAX) * 0.22;
        if (next < SPIN_MIN) next = SPIN_MIN + (next - SPIN_MIN) * 0.22;
        rotation.value = next;
        const step = Math.round(next / STEP_DEG);
        if (step !== lastTick.value) {
          lastTick.value = step;
          runOnJS(spinTick)();
        }
      })
      .onEnd(() => {
        const current = rotation.value;
        if (current > SPIN_MAX || current < SPIN_MIN) {
          rotation.value = withSpring(Math.min(SPIN_MAX, Math.max(SPIN_MIN, current)), {
            damping: 24,
            stiffness: 260,
          });
        }
      });
  }, [centerX, centerY, lastTick, rotation, startAngle, startSpin]);

  const prevMonth = () => {
    setMonthIndex((month) => {
      if (month === 0) {
        setYear((value) => value - 1);
        return 11;
      }
      return month - 1;
    });
  };

  const nextMonth = () => {
    setMonthIndex((month) => {
      if (month === 11) {
        setYear((value) => value + 1);
        return 0;
      }
      return month + 1;
    });
  };

  const toggleRingDay = (ring: ChartRing, date: Date, dateStr: string) => {
    if (!onToggle) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);
    if (dayStart > today) return;
    const scheduled = ring.habits.filter((habit) => isHabitScheduledForDay(habit, date.getDay()));
    if (scheduled.length === 0) return;
    const allDone = scheduled.every((habit) => isHabitCompleted(habit, dateStr));
    scheduled.forEach((habit) => {
      const done = isHabitCompleted(habit, dateStr);
      if (allDone ? done : !done) onToggle(habit.id, dateStr);
    });
  };

  return (
    <GestureHandlerRootView
      style={styles.sheet}
      onLayout={(event) => {
        const next = { width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height };
        if (next.width <= 0 || next.height <= 0) return;
        setBox((current) => (current.width === next.width && current.height === next.height ? current : next));
      }}
    >
      {scale > 0 && (
        <View
          collapsable={false}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: box.width,
            height: clipHeight,
            overflow: fullDisc ? 'visible' : 'hidden',
          }}
        >
        <Animated.View
          pointerEvents={webInteractive ? 'box-none' : 'none'}
          style={[
            styles.canvas,
            {
              position: 'absolute',
              width: canvasWidth,
              height: canvasHeight,
              left: canvasLeft,
              top: canvasTop,
            },
            fullDisc ? null : spinStyle,
          ]}
        >
          <Svg
            pointerEvents={webInteractive ? 'auto' : 'none'}
            width={canvasWidth}
            height={canvasHeight}
            viewBox={`0 0 ${layout.viewW} ${layout.viewH}`}
          >
            <G>
              {geometry.dayLabels.map(({ day, label, x, y, rotationDeg }) => {
                const isValid = day <= daysInMonth;
                const isToday = todayDay === day;
                return (
                  <SvgText
                    key={day}
                    x={x}
                    y={y}
                    fill={isToday ? '#C4893A' : INK}
                    fontSize={layout.dayFont}
                    fontWeight={isToday ? '800' : '700'}
                    textAnchor="middle"
                    alignmentBaseline="central"
                    opacity={isValid ? 0.9 : 0.25}
                    rotation={rotationDeg}
                    originX={x}
                    originY={y}
                  >
                    {label}
                  </SvgText>
                );
              })}
            </G>

            {geometry.segments.map((ringSegments, ringIndex) => {
              const ring = visibleRings[ringIndex];
              if (!ring) return null;
              const palette = paletteFor(ring.color, ringIndex);
              const dimmed = hasActive && ring.id !== activeId;
              return (
                <G key={ring.id} opacity={dimmed ? 0.16 : 1}>
                  {ringSegments.map(({ dayIndex, day, path, center }) => {
                    const isValid = day <= daysInMonth;
                    const date = new Date(year, monthIndex, day);
                    const dateStr = getDateString(date);
                    const isScheduled = isValid && ringDayScheduled(ring, date);
                    const isChecked = isScheduled && ringDayComplete(ring, date, dateStr);
                    const beadKey = `${ring.id}-${day}`;
                    const dayStart = new Date(year, monthIndex, day);
                    dayStart.setHours(0, 0, 0, 0);
                    const todayStart = new Date(now);
                    todayStart.setHours(0, 0, 0, 0);
                    const canToggle = webInteractive && isScheduled && dayStart <= todayStart;
                    const lifted = canToggle && hoveredBead === beadKey;
                    const midDeg = START_DEG + (dayIndex + 0.5) * STEP_DEG;
                    const lift = lifted ? Math.max(8, layout.thickness * 0.28) : 0;
                    const liftX = Math.sin(degToRad(midDeg)) * lift;
                    const liftY = -Math.cos(degToRad(midDeg)) * lift;
                    const beadTransform = lifted ? `translate(${liftX.toFixed(2)}, ${liftY.toFixed(2)})` : undefined;
                    return (
                      <G key={beadKey}>
                        <G
                          transform={beadTransform}
                          pointerEvents={canToggle ? 'none' : undefined}
                          {...(canToggle
                            ? ({
                                style: { transition: 'transform 140ms ease' },
                              } as object)
                            : null)}
                        >
                          <Path
                            d={path}
                            fill={isChecked ? palette.filled : palette.unfilled}
                            stroke={lifted ? palette.filled : isChecked ? 'rgba(27, 58, 47, 0.1)' : palette.unfilledStroke}
                            strokeWidth={Math.max(0.6, layout.thickness * (lifted ? 0.06 : 0.035))}
                            opacity={isScheduled ? 1 : 0.25}
                          />
                          {isChecked && (
                            <Circle
                              cx={center.x}
                              cy={center.y}
                              r={Math.max(1.6, layout.thickness * 0.1)}
                              fill={palette.accentText}
                              opacity={0.45}
                            />
                          )}
                        </G>
                        {canToggle && (
                          <Path
                            d={path}
                            fill="transparent"
                            stroke="transparent"
                            strokeWidth={Math.max(4, layout.thickness * 0.12)}
                            onPress={() => toggleRingDay(ring, date, dateStr)}
                            onMouseEnter={() => setHoveredBead(beadKey)}
                            onMouseLeave={() => setHoveredBead((current) => (current === beadKey ? null : current))}
                            {...({
                              style: { cursor: 'pointer' },
                            } as object)}
                          />
                        )}
                      </G>
                    );
                  })}
                </G>
              );
            })}

            <Circle cx={layout.cx} cy={layout.cy} r={layout.centerR} fill="#F4EFE4" />
          </Svg>
        </Animated.View>

        {!fullDisc && (
        <Svg
          pointerEvents="none"
          width={canvasWidth}
          height={canvasHeight}
          viewBox={`0 0 ${layout.viewW} ${layout.viewH}`}
          style={{ position: 'absolute', left: canvasLeft, top: canvasTop, zIndex: 3 }}
        >
          <Path
            d={`M 0 0 H ${layout.viewW} V ${layout.viewH} H 0 Z ${visibleWedgePath(layout)} ${nameEdgeMask(layout)}`}
            fill={theme.colors.bg}
            fillRule="evenodd"
          />
        </Svg>
        )}

        {!fullDisc && (
        <GestureDetector gesture={spinGesture}>
          <View collapsable={false} style={StyleSheet.absoluteFill} />
        </GestureDetector>
        )}

          {visibleRings.map((ring, ringIndex) => {
            const palette = paletteFor(ring.color, ringIndex);
            const dimmed = hasActive && ring.id !== activeId;
            const top = (layout.cy - layout.radii[ringIndex] - layout.thickness / 2) * scale;
            const height = layout.thickness * scale;
            const fontSize = Math.max(1, Math.min(18, height * 0.72));
            const textHeight = Math.min(height * 0.92, fontSize + 1);
            return (
              <Pressable
                key={ring.id}
                onPress={() => setActiveId((current) => (current === ring.id ? null : ring.id))}
                style={[
                  styles.inputBar,
                  {
                    top: canvasTop + top,
                    left: canvasLeft + layout.barLeft * scale,
                    width: Math.max(0, (layout.barRights[ringIndex] - layout.barLeft) * scale),
                    height,
                    borderRadius: Math.min(8, Math.max(2, height * 0.28)),
                    paddingHorizontal: Math.min(10, Math.max(2, height * 0.28)),
                    backgroundColor: withAlpha(palette.filled, dimmed ? 0.28 : 0.92),
                    opacity: dimmed ? 0.45 : 1,
                    zIndex: 4,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                    style={[
                    styles.inputText,
                    {
                      color: textOn(palette.filled),
                      fontSize,
                      lineHeight: textHeight,
                      height: textHeight,
                    },
                  ]}
                >
                  {ring.name}
                </Text>
              </Pressable>
            );
          })}

          <View
            style={[
              styles.centerOverlay,
              {
                width: centerDiameter,
                height: centerDiameter,
                left: canvasLeft + layout.cx * scale - centerDiameter / 2,
                top: canvasTop + layout.cy * scale - centerDiameter / 2,
                borderRadius: centerDiameter / 2,
                zIndex: 5,
              },
            ]}
            pointerEvents="box-none"
          >
            <View
              style={[
                styles.monthPill,
                {
                  width: centerDiameter * 0.86,
                  borderRadius: centerDiameter * 0.14,
                  paddingVertical: 2,
                },
              ]}
            >
              <Pressable onPress={prevMonth} hitSlop={6} style={[styles.monthArrowHit, { width: centerDiameter * 0.2 }]}>
                <Text style={[styles.monthArrow, { fontSize: centerDiameter * 0.2, lineHeight: centerDiameter * 0.22 }]}>‹</Text>
              </Pressable>
              <View style={styles.monthStack}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.5}
                  style={[styles.monthValue, { fontSize: centerDiameter * 0.18, lineHeight: centerDiameter * 0.2 }]}
                >
                  {SHORT_MONTHS[monthIndex]}
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.5}
                  style={[styles.yearValue, { fontSize: centerDiameter * 0.11, lineHeight: centerDiameter * 0.13 }]}
                >
                  {year}
                </Text>
              </View>
              <Pressable onPress={nextMonth} hitSlop={6} style={[styles.monthArrowHit, { width: centerDiameter * 0.2 }]}>
                <Text style={[styles.monthArrow, { fontSize: centerDiameter * 0.2, lineHeight: centerDiameter * 0.22 }]}>›</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      {pageCount > 1 && (
        <View style={styles.cornerButtons}>
          <Pressable
            onPress={() => {
              setActiveId(null);
              setPage((current) => Math.max(0, Math.min(current, pageCount - 1) - 1));
            }}
            disabled={safePage === 0}
            accessibilityLabel="Previous habits"
            style={[styles.sideButton, safePage === 0 && styles.pageButtonOff]}
          >
            <Ionicons name="chevron-back" size={20} color={INK} />
          </Pressable>
          <Pressable
            onPress={() => {
              setActiveId(null);
              setPage((current) => Math.min(pageCount - 1, Math.min(current, pageCount - 1) + 1));
            }}
            disabled={safePage >= pageCount - 1}
            accessibilityLabel="Next habits"
            style={[styles.sideButton, safePage >= pageCount - 1 && styles.pageButtonOff]}
          >
            <Ionicons name="chevron-forward" size={20} color={INK} />
          </Pressable>
        </View>
      )}
    </GestureHandlerRootView>
  );
}

export function StatsRadialChart({
  habits,
  onToggle,
}: {
  habits: Habit[];
  onToggle?: (habitId: string, date: string) => void;
}) {
  const tracked = habits.filter((habit) => !isTodo(habit));
  if (tracked.length === 0) return <EmptyMonthChart />;
  return <MonthChart habits={tracked} onToggle={onToggle} />;
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    backgroundColor: 'transparent',
    borderRadius: 18,
    overflow: Platform.OS === 'web' ? 'visible' : 'hidden',
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderSheet: {
    borderWidth: 1,
    paddingVertical: 8,
  },
  placeholderTitle: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  placeholderBody: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
  canvas: {
    position: 'relative',
  },
  cornerButtons: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    flexDirection: 'row',
    gap: 8,
    zIndex: 6,
  },
  sideButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8E0D0',
  },
  pageButtonOff: {
    opacity: 0.35,
  },
  inputBar: {
    position: 'absolute',
    zIndex: 4,
    elevation: 0,
    justifyContent: 'center',
    alignItems: 'flex-start',
    overflow: 'hidden',
  },
  inputText: {
    fontWeight: '400',
    width: '100%',
    textAlign: 'left',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  centerOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthPill: {
    backgroundColor: '#F7F3EA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthArrowHit: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  monthArrow: {
    color: INK,
    fontWeight: '700',
    includeFontPadding: false,
    textAlign: 'center',
  },
  monthStack: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthValue: {
    color: INK,
    fontWeight: '800',
    textAlign: 'center',
    width: '100%',
    includeFontPadding: false,
  },
  yearValue: {
    color: INK,
    fontWeight: '600',
    textAlign: 'center',
    opacity: 0.75,
    includeFontPadding: false,
  },
});
