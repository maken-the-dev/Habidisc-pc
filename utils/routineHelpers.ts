import AsyncStorage from '@react-native-async-storage/async-storage';
import { RoutineCategory, RoutineEvent, RoutineGroupId, RoutineWeekday } from '../types/routine';
import { getDateString, startOfDay } from './habitHelpers';

export const ROUTINE_STORAGE_KEY = 'forge-routine-events';

export const HOUR_HEIGHT = 56;
export const EMPTY_BAND_HEIGHT = HOUR_HEIGHT / 2;
export const MIN_OCCUPIED_BAND = 40;
export const DAY_MINUTES = 24 * 60;
export const TIME_COL_WIDTH = 56;
export const DAY_COL_MIN_WIDTH = 80;
export const DAY_COL_ACTIVE_WIDTH = 100;
export const GRID_START_HOUR = 0;
export const GRID_END_HOUR = 24;
export const SNAP_MINUTES = 15;
export const MIN_DURATION = 30;
export const FREE_GAP_MINUTES = 45;
export const FREE_WINDOW_START = 6 * 60;
export const FREE_WINDOW_END = 23 * 60;

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const CATEGORY_META: Record<
  RoutineCategory,
  { label: string; color: string; bg: string }
> = {
  class: { label: 'Class', color: '#0F766E', bg: '#CCFBF1' },
  study: { label: 'Study', color: '#B45309', bg: '#FEF3C7' },
  work: { label: 'Work', color: '#6D28D9', bg: '#EDE9FE' },
  exercise: { label: 'Exercise', color: '#1D4ED8', bg: '#DBEAFE' },
  personal: { label: 'Personal', color: '#BE185D', bg: '#FCE7F3' },
  activity: { label: 'Activity', color: '#C2410C', bg: '#FFEDD5' },
  home: { label: 'Home', color: '#047857', bg: '#D1FAE5' },
};

export const GROUP_META: Record<RoutineGroupId, { label: string; color: string }> = {
  A: { label: 'Group A', color: '#E11D48' },
  B: { label: 'Group B', color: '#2563EB' },
  C: { label: 'Group C', color: '#059669' },
};

export const EVENT_COLORS = [
  '#0F766E',
  '#B45309',
  '#6D28D9',
  '#1D4ED8',
  '#BE185D',
  '#C2410C',
  '#047857',
  '#7C3AED',
];

export function startOfWeekMonday(date: Date): Date {
  const d = startOfDay(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function weekDates(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function formatWeekRange(weekStart: Date): string {
  const end = addDays(weekStart, 6);
  return `${formatWeekdayDate(weekStart)} – ${formatWeekdayDate(end)}`;
}

export function formatWeekdayDate(date: Date): string {
  const weekday = WEEKDAY_LABELS[toRoutineWeekday(date)];
  const day = date.getDate();
  const month = date.toLocaleString('en-GB', { month: 'short' });
  return `${weekday}, ${day} ${month} ${date.getFullYear()}`;
}

export function toRoutineWeekday(date: Date): RoutineWeekday {
  const js = date.getDay();
  return (js === 0 ? 6 : js - 1) as RoutineWeekday;
}

export function minutesFromMidnight(date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function snapMinutes(value: number): number {
  const clamped = Math.max(0, Math.min(24 * 60, value));
  return Math.round(clamped / SNAP_MINUTES) * SNAP_MINUTES;
}

export function formatMinutes(total: number): string {
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatTimeRange(startMinutes: number, endMinutes: number): string {
  return `${formatMinutes(startMinutes)} to ${formatMinutes(endMinutes)}`;
}

export function minutesToDate(minutes: number, base = new Date()): Date {
  const d = new Date(base);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d;
}

export interface HourBand {
  startHour: number;
  hourCount: number;
  startMinutes: number;
  endMinutes: number;
  occupied: boolean;
  y: number;
  height: number;
}

function clampDayMinutes(value: number): number {
  return Math.max(0, Math.min(DAY_MINUTES, value));
}

/** Split the day only at 00:00, 23:59, and event start/end times. Consecutive hours merge into one row unless another column needs a different boundary. */
export function buildHourBands(events: RoutineEvent[]): HourBand[] {
  const marks = new Set<number>([0, DAY_MINUTES]);
  for (const event of events) {
    marks.add(clampDayMinutes(event.startMinutes));
    marks.add(clampDayMinutes(event.endMinutes));
  }
  const times = [...marks].sort((a, b) => a - b);
  const bands: HourBand[] = [];
  let y = 0;
  for (let i = 0; i < times.length - 1; i++) {
    const startMinutes = times[i];
    const endMinutes = times[i + 1];
    if (endMinutes <= startMinutes) continue;
    const occupied = events.some(
      event => event.startMinutes < endMinutes && event.endMinutes > startMinutes
    );
    const hourCount = (endMinutes - startMinutes) / 60;
    const height = occupied
      ? Math.max(MIN_OCCUPIED_BAND, HOUR_HEIGHT * hourCount)
      : EMPTY_BAND_HEIGHT;
    bands.push({
      startHour: startMinutes / 60,
      hourCount,
      startMinutes,
      endMinutes,
      occupied,
      y,
      height,
    });
    y += height;
  }
  if (bands.length > 0) {
    const last = bands[bands.length - 1];
    last.height = Math.max(last.height, 36);
  }
  return bands;
}

export function bandsHeight(bands: HourBand[]): number {
  if (bands.length === 0) return 0;
  const last = bands[bands.length - 1];
  return last.y + last.height;
}

const CARD_CHROME = 46;
const CARD_DETAIL = 18;

function relayoutBands(bands: HourBand[]): HourBand[] {
  let y = 0;
  return bands.map(band => {
    const next = { ...band, y };
    y += next.height;
    return next;
  });
}

/** Grow the band that ends an event so a taller detail card still meets its end stamp. */
export function expandBandsForDetails(
  bands: HourBand[],
  events: Array<{ startMinutes: number; endMinutes: number; detailUnits?: number }>
): HourBand[] {
  if (bands.length === 0 || events.length === 0) return bands;
  let next = bands.map(band => ({ ...band }));
  for (const event of events) {
    const required = CARD_CHROME + Math.max(0, event.detailUnits ?? 0) * CARD_DETAIL;
    const span = minutesToY(event.endMinutes, next) - minutesToY(event.startMinutes, next);
    const deficit = required - span;
    if (deficit <= 1) continue;
    let target = -1;
    for (let index = 0; index < next.length; index++) {
      const band = next[index];
      if (event.startMinutes < band.endMinutes && event.endMinutes > band.startMinutes) target = index;
    }
    if (target < 0) continue;
    next[target] = { ...next[target], height: next[target].height + deficit };
    next = relayoutBands(next);
  }
  return next;
}

/** Grow empty (merged) bands so the grid fills the viewport when there is little data. */
export function stretchHourBandsToMinHeight(bands: HourBand[], minHeight: number): HourBand[] {
  if (minHeight <= 0 || bands.length === 0) return bands;
  const extra = Math.floor(minHeight - bandsHeight(bands));
  if (extra <= 0) return bands;
  const emptyIndexes = bands.flatMap((band, index) => (band.occupied ? [] : [index]));
  if (emptyIndexes.length === 0) return bands;
  const share = Math.floor(extra / emptyIndexes.length);
  let remainder = extra - share * emptyIndexes.length;
  const added = new Map<number, number>();
  for (const index of emptyIndexes) {
    added.set(index, share + (remainder > 0 ? 1 : 0));
    if (remainder > 0) remainder -= 1;
  }
  let y = 0;
  return bands.map((band, index) => {
    const height = band.height + (added.get(index) ?? 0);
    const next = { ...band, y, height };
    y += height;
    return next;
  });
}

export function minutesToY(minutes: number, bands: HourBand[]): number {
  if (bands.length === 0) return 0;
  if (minutes <= 0) return 0;
  if (minutes >= DAY_MINUTES) return bandsHeight(bands);
  const band =
    bands.find(item => minutes >= item.startMinutes && minutes < item.endMinutes) ?? bands[0];
  const span = band.endMinutes - band.startMinutes;
  const frac = span <= 0 ? 0 : (minutes - band.startMinutes) / span;
  return band.y + frac * band.height;
}

export function yToExactMinutes(y: number, bands: HourBand[]): number {
  if (bands.length === 0) return 0;
  const last = bands[bands.length - 1];
  const clamped = Math.min(Math.max(0, y), last.y + last.height);
  const band = bands.find(item => clamped >= item.y && clamped < item.y + item.height) ?? last;
  const frac = band.height <= 0 ? 0 : Math.min(1, (clamped - band.y) / band.height);
  const span = band.endMinutes - band.startMinutes;
  return band.startMinutes + frac * span;
}

export function yToMinutes(y: number, bands: HourBand[]): number {
  return snapMinutes(yToExactMinutes(y, bands));
}

export function gridHeight(): number {
  return (GRID_END_HOUR - GRID_START_HOUR) * HOUR_HEIGHT;
}

export function eventsForWeek(events: RoutineEvent[], weekStart: Date): RoutineEvent[] {
  const key = getDateString(weekStart);
  return events.filter(event => {
    if (event.repeat === 'weekly') return true;
    return event.weekStart === key;
  });
}

export function eventsForDay(events: RoutineEvent[], weekday: RoutineWeekday): RoutineEvent[] {
  return events.filter(event => event.weekday === weekday);
}

export interface TimeGap {
  startMinutes: number;
  endMinutes: number;
}

export function idleSpansForDay(events: RoutineEvent[]): TimeGap[] {
  const sorted = [...events].sort((a, b) => a.startMinutes - b.startMinutes);
  const gaps: TimeGap[] = [];
  let cursor = 0;
  for (const event of sorted) {
    if (event.startMinutes > cursor) {
      gaps.push({ startMinutes: cursor, endMinutes: Math.min(event.startMinutes, 24 * 60) });
    }
    cursor = Math.max(cursor, Math.min(event.endMinutes, 24 * 60));
  }
  if (cursor < 24 * 60) {
    gaps.push({ startMinutes: cursor, endMinutes: 24 * 60 });
  }
  return gaps;
}

export function emptyCellsForDay(events: RoutineEvent[], bands: HourBand[]): TimeGap[] {
  const cells: TimeGap[] = [];
  for (const band of bands) {
    const start = band.startMinutes;
    const end = band.endMinutes;
    const covering = events
      .filter(event => event.startMinutes < end && event.endMinutes > start)
      .sort((a, b) => a.startMinutes - b.startMinutes);
    let cursor = start;
    for (const event of covering) {
      const eventStart = Math.max(event.startMinutes, start);
      if (eventStart > cursor) {
        cells.push({ startMinutes: cursor, endMinutes: eventStart });
      }
      cursor = Math.max(cursor, Math.min(event.endMinutes, end));
    }
    if (end > cursor) {
      cells.push({ startMinutes: cursor, endMinutes: end });
    }
  }
  return cells;
}

export function freeGapsForDay(events: RoutineEvent[]): TimeGap[] {
  const dayEvents = [...events].sort((a, b) => a.startMinutes - b.startMinutes);
  const gaps: TimeGap[] = [];
  let cursor = FREE_WINDOW_START;

  for (const event of dayEvents) {
    const start = Math.max(event.startMinutes, FREE_WINDOW_START);
    const end = Math.min(event.endMinutes, FREE_WINDOW_END);
    if (end <= FREE_WINDOW_START || start >= FREE_WINDOW_END) continue;
    if (start - cursor >= FREE_GAP_MINUTES) {
      gaps.push({ startMinutes: cursor, endMinutes: start });
    }
    cursor = Math.max(cursor, end);
  }

  if (FREE_WINDOW_END - cursor >= FREE_GAP_MINUTES) {
    gaps.push({ startMinutes: cursor, endMinutes: FREE_WINDOW_END });
  }

  return gaps;
}

export interface EventLane {
  lane: number;
  lanes: number;
}

export function assignLanes(events: RoutineEvent[]): Record<string, EventLane> {
  const sorted = [...events].sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);
  const laneEnds: number[] = [];
  const raw: Record<string, number> = {};

  for (const event of sorted) {
    let lane = laneEnds.findIndex(end => end <= event.startMinutes);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(event.endMinutes);
    } else {
      laneEnds[lane] = event.endMinutes;
    }
    raw[event.id] = lane;
  }

  const overlapLanes: Record<string, number> = {};
  for (const event of sorted) {
    const overlapping = sorted.filter(
      other => other.startMinutes < event.endMinutes && other.endMinutes > event.startMinutes
    );
    const maxLane = Math.max(...overlapping.map(item => raw[item.id]));
    overlapLanes[event.id] = maxLane + 1;
  }

  const result: Record<string, EventLane> = {};
  for (const event of sorted) {
    result[event.id] = { lane: raw[event.id], lanes: overlapLanes[event.id] };
  }
  return result;
}

export async function loadRoutineEvents(): Promise<RoutineEvent[]> {
  try {
    const raw = await AsyncStorage.getItem(ROUTINE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RoutineEvent[];
    if (!Array.isArray(parsed)) return [];
    const real = parsed.filter(event => !String(event.id).startsWith('seed-'));
    if (real.length !== parsed.length) {
      await AsyncStorage.setItem(ROUTINE_STORAGE_KEY, JSON.stringify(real));
    }
    return real;
  } catch {
    return [];
  }
}

export async function saveRoutineEvents(events: RoutineEvent[]): Promise<void> {
  await AsyncStorage.setItem(ROUTINE_STORAGE_KEY, JSON.stringify(events));
}

export function newRoutineId(): string {
  return `routine-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
