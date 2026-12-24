import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
  ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, ScrollView } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { useNowMinutes } from '../hooks/useNowMinutes';
import {
  getDateString,
  getHabitEndMinutes,
  getHabitScheduleDays,
  getHabitStartMinutes,
  isHabitCompleted,
  isTodo,
  setHabitDayTime,
  isSameLocalDay,
  jsDayToRoutineWeekday,
  minutesToTimeString,
  normalizeHabit,
  routineWeekdayToJsDay,
  startOfDay,
  updateHabitScheduleDays,
} from '../utils/habitHelpers';
import { Habit } from '../types/habit';
import { RoutineEvent, RoutineWeekday } from '../types/routine';
import { SIDE_NAV_WIDTH } from './BottomNavBar';
import { HabitHoldMenu } from './HabitHoldMenu';
import { RoutineDateCalendar } from './RoutineDateCalendar';
import {
  DAY_MINUTES,
  HourBand,
  MIN_DURATION,
  TIME_COL_WIDTH,
  WEEKDAY_LABELS,
  addDays,
  assignLanes,
  bandsHeight,
  buildHourBands,
  eventsForDay,
  eventsForWeek,
  expandBandsForDetails,
  formatMinutes,
  minutesToY,
  startOfWeekMonday,
  stretchHourBandsToMinHeight,
  toRoutineWeekday,
  yToExactMinutes,
  yToMinutes,
} from '../utils/routineHelpers';

interface HabitBlock extends RoutineEvent {
  habitId: string;
  icon: string;
  detailUnits: number;
  detailLabel: string;
}

function freeRanges(events: { startMinutes: number; endMinutes: number }[]) {
  const merged: { start: number; end: number }[] = [];
  const sorted = [...events].sort((a, b) => a.startMinutes - b.startMinutes);
  sorted.forEach(event => {
    const last = merged[merged.length - 1];
    if (!last || event.startMinutes > last.end) merged.push({ start: event.startMinutes, end: event.endMinutes });
    else last.end = Math.max(last.end, event.endMinutes);
  });
  const gaps: { start: number; end: number }[] = [];
  let cursor = 0;
  merged.forEach(block => {
    if (block.start > cursor) gaps.push({ start: cursor, end: block.start });
    cursor = Math.max(cursor, block.end);
  });
  if (cursor < DAY_MINUTES) gaps.push({ start: cursor, end: DAY_MINUTES });
  return gaps;
}

function FreeGapSlot({
  top,
  height,
  muted,
  border,
  onPress,
}: {
  top: number;
  height: number;
  muted: string;
  border: string;
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const web = Platform.OS === 'web';
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel="Create new habit"
      onHoverIn={web ? () => setHovered(true) : undefined}
      onHoverOut={web ? () => setHovered(false) : undefined}
      style={[
        styles.freeBox,
        { top, height },
        web && hovered && styles.freeBoxHover,
        web && hovered && {
          backgroundColor: `${muted}22`,
          borderColor: border,
        },
        web ? ({ cursor: 'pointer' } as ViewStyle) : null,
      ]}
    >
      {web && hovered ? (
        height >= 28 ? (
          <Text style={[styles.freeBoxHint, { color: muted }]} numberOfLines={1}>
            Create new habit
          </Text>
        ) : null
      ) : (
        <RoutineDashes color={muted} />
      )}
    </Pressable>
  );
}

function RoutineDashes({ color }: { color: string }) {
  const across = Array.from({ length: 28 }, (_, index) => index);
  return (
    <>
      <View pointerEvents="none" style={[styles.dashRow, styles.dashTop]}>
        {across.map(index => (
          <View key={`t${index}`} style={[styles.edgeDash, { backgroundColor: color }]} />
        ))}
      </View>
      <View pointerEvents="none" style={[styles.dashRow, styles.dashBottom]}>
        {across.map(index => (
          <View key={`b${index}`} style={[styles.edgeDash, { backgroundColor: color }]} />
        ))}
      </View>
    </>
  );
}

function habitDetail(habit: Habit): { units: number; label: string } {
  const parts: string[] = [];
  let units = 0;
  if (habit.location?.trim()) units += 1;
  if (habit.description?.trim()) units += 1;
  if (habit.subTasks?.length) {
    units += habit.subTasks.length;
    parts.push(`${habit.subTasks.length} task${habit.subTasks.length === 1 ? '' : 's'}`);
  }
  if (habit.counterConfig?.enabled) {
    units += 1;
    parts.push('Counter');
  }
  if (habit.timerConfig?.enabled) {
    units += 1;
    parts.push('Timer');
  }
  return { units, label: parts.join(' · ') };
}

interface RoutineViewProps {
  bottomInset: number;
  habits: Habit[];
  landscape?: boolean;
  onToggleLandscape?: () => void;
  onUpdateHabit: (habit: Habit) => void;
  onEditHabit: (habitId: string) => void;
  onCreateInGap?: (startMinutes: number, endMinutes: number, jsDay: number) => void;
  onToggleComplete?: (habitId: string, dateStr: string) => void;
  onViewDetails?: (habitId: string, dateStr: string) => void;
}

function blocksFromHabits(habits: Habit[]): HabitBlock[] {
  const blocks: HabitBlock[] = [];
  for (const habit of habits) {
    if (isTodo(habit)) continue;
    const detail = habitDetail(habit);
    for (const jsDay of getHabitScheduleDays(habit)) {
      const weekday = jsDayToRoutineWeekday(jsDay);
      const startMinutes = getHabitStartMinutes(habit, jsDay);
      const endMinutes = getHabitEndMinutes(habit, jsDay);
      blocks.push({
        id: `${habit.id}:${weekday}`,
        habitId: habit.id,
        icon: habit.icon,
        title: habit.name,
        category: 'personal',
        weekday,
        startMinutes,
        endMinutes,
        group: null,
        location: habit.location ?? '',
        color: habit.color,
        notes: habit.description ?? '',
        repeat: 'weekly',
        detailUnits: detail.units,
        detailLabel: detail.label,
      });
    }
  }
  return blocks;
}

const NOW_COLOR = '#E11D48';

export const RoutineView = forwardRef<unknown, RoutineViewProps>(function RoutineView({
  bottomInset,
  habits,
  landscape = false,
  onToggleLandscape,
  onUpdateHabit,
  onEditHabit,
  onCreateInGap,
  onToggleComplete,
  onViewDetails,
}, _ref) {
  const { theme } = useAppTheme();
  const { width: windowWidth, timeColWidth, compact, desktop } = useDeviceLayout();
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [events, setEvents] = useState<HabitBlock[]>(() => blocksFromHabits(habits));
  const nowMinutes = useNowMinutes();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [heldHabit, setHeldHabit] = useState<Habit | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resizeLive, setResizeLive] = useState<{
    id: string;
    edge: 'start' | 'end';
    origin: number;
    minutes: number;
  } | null>(null);
  const [frozenBands, setFrozenBands] = useState<HourBand[] | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => startOfDay(new Date()));
  const [focusedDate, setFocusedDate] = useState<Date | null>(null);
  const focusedDateRef = useRef<Date | null>(null);
  focusedDateRef.current = focusedDate;
  const gridCardRef = useRef<View>(null);
  const detailTapRef = useRef(false);

  const verticalRef = useRef<ScrollView>(null);
  const headerHRef = useRef<ScrollView>(null);
  const bodyHRef = useRef<ScrollView>(null);
  const hSyncRef = useRef(false);
  const eventsRef = useRef<HabitBlock[]>([]);
  const habitsRef = useRef(habits);
  habitsRef.current = habits;
  const onUpdateHabitRef = useRef(onUpdateHabit);
  onUpdateHabitRef.current = onUpdateHabit;
  const dragRef = useRef<{
    id: string;
    habitId: string;
    weekday: RoutineWeekday;
    restWidth: number;
    startMin: number;
    endMin: number;
    edge: 'move' | 'start' | 'end';
  } | null>(null);
  eventsRef.current = events;

  const [daysAreaWidth, setDaysAreaWidth] = useState(() =>
    Math.max(240, windowWidth - 20 - timeColWidth)
  );
  const [viewportHeight, setViewportHeight] = useState(0);
  const today = new Date();
  const activeWeekStart = weekStart;
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(activeWeekStart, i)), [activeWeekStart]);
  const visibleDays = weekDays;
  const selectedIndex = Math.max(
    0,
    visibleDays.findIndex(date => isSameLocalDay(date, selectedDate))
  );
  const focusedIndex = focusedDate
    ? visibleDays.findIndex(date => isSameLocalDay(date, focusedDate as Date))
    : -1;
  const columnFocused = focusedIndex >= 0;
  const weekColMin = compact ? 118 : 132;
  const columnWidths = useMemo(() => {
    const width = Math.max(daysAreaWidth, 1);
    const count = Math.max(1, visibleDays.length);
    const fitted = width / count;
    if (!columnFocused) {
      if (count === 1) return [Math.max(weekColMin, Math.floor(width))];
      if (fitted >= weekColMin) {
        const base = Math.floor(fitted);
        const remainder = width - base * count;
        return visibleDays.map((_, index) => base + (index === count - 1 ? remainder : 0));
      }
      return visibleDays.map(() => weekColMin);
    }
    const activeIndex = Math.max(0, Math.min(count - 1, focusedIndex));
    if (count === 1) return [Math.max(weekColMin, Math.floor(width))];
    if (fitted >= weekColMin) {
      const activeWidth = Math.round(fitted * 1.24);
      const leftover = Math.max(count - 1, width - activeWidth);
      const otherBase = Math.floor(leftover / (count - 1));
      let remainder = leftover - otherBase * (count - 1);
      return visibleDays.map((_, index) => {
        if (index === activeIndex) return activeWidth;
        const extra = remainder > 0 ? 1 : 0;
        if (remainder > 0) remainder -= 1;
        return otherBase + extra;
      });
    }
    const activeWidth = Math.round(weekColMin * 1.22);
    const passiveWidth = Math.max(weekColMin - 6, Math.round(weekColMin * 0.96));
    return visibleDays.map((_, index) => (index === activeIndex ? activeWidth : passiveWidth));
  }, [visibleDays, daysAreaWidth, weekColMin, columnFocused, focusedIndex]);
  const daysContentWidth = columnWidths.reduce((sum, width) => sum + width, 0);
  const canScrollDays = daysContentWidth > daysAreaWidth + 1;
  const restColumnWidth = columnWidths[columnFocused ? focusedIndex : selectedIndex] ?? weekColMin;
  const restWidthRef = useRef(restColumnWidth);
  restWidthRef.current = restColumnWidth;
  const columnWidthsRef = useRef(columnWidths);
  columnWidthsRef.current = columnWidths;
  const weekEvents = useMemo(() => eventsForWeek(events, activeWeekStart), [events, activeWeekStart]);
  const isSelectedToday = isSameLocalDay(selectedDate, today);
  const isCurrentWeek = isSameLocalDay(activeWeekStart, startOfWeekMonday(today));
  const bandSourceEvents = weekEvents;
  const computedBands = useMemo(
    () =>
      stretchHourBandsToMinHeight(
        expandBandsForDetails(buildHourBands(bandSourceEvents), bandSourceEvents),
        viewportHeight
      ),
    [bandSourceEvents, viewportHeight]
  );
  const computedBandsRef = useRef(computedBands);
  computedBandsRef.current = computedBands;
  const hourBands = frozenBands ?? computedBands;
  const gridHeight = Math.max(viewportHeight, bandsHeight(hourBands));
  const showNowIndicator = isCurrentWeek;
  const hourBandsRef = useRef(hourBands);
  hourBandsRef.current = hourBands;
  const nowAnchor = useMemo(() => {
    const startGap = 28;
    const y = Math.max(minutesToY(nowMinutes, hourBands), startGap);
    if (!showNowIndicator) return y;
    const weekday = toRoutineWeekday(new Date());
    let nextStart = Number.POSITIVE_INFINITY;
    for (const event of weekEvents) {
      if (event.weekday !== weekday || event.startMinutes <= nowMinutes) continue;
      if (event.startMinutes < nextStart) nextStart = event.startMinutes;
    }
    if (!Number.isFinite(nextStart)) return y;
    const habitY = minutesToY(nextStart, hourBands);
    if (nextStart - nowMinutes <= 1) return habitY;
    const aboveHabit = habitY - 28;
    if (aboveHabit < startGap) return startGap;
    return Math.min(y, aboveHabit);
  }, [nowMinutes, hourBands, showNowIndicator, weekEvents]);

  const monthTitle = selectedDate.toLocaleString('en-US', { month: 'long' });
  const yearTitle = String(selectedDate.getFullYear());

  const jumpToDate = useCallback((date: Date) => {
    const next = startOfDay(date);
    setSelectedDate(next);
    setWeekStart(startOfWeekMonday(next));
  }, []);

  const focusDayColumn = useCallback((date: Date) => {
    const next = startOfDay(date);
    jumpToDate(next);
    setFocusedDate(next);
  }, [jumpToDate]);

  const clearColumnFocus = useCallback(() => {
    setFocusedDate(null);
  }, []);

  const syncHorizontal = useCallback((x: number, source: 'header' | 'body') => {
    if (hSyncRef.current) return;
    hSyncRef.current = true;
    const target = source === 'header' ? bodyHRef : headerHRef;
    target.current?.scrollTo({ x, animated: false });
    requestAnimationFrame(() => {
      hSyncRef.current = false;
    });
  }, []);

  useEffect(() => {
    const reset = (x: number, animated: boolean) => {
      headerHRef.current?.scrollTo({ x, animated });
      bodyHRef.current?.scrollTo({ x, animated });
    };
    if (daysAreaWidth <= 0 || !canScrollDays) {
      reset(0, false);
      return;
    }
    const scrollIndex = columnFocused ? focusedIndex : selectedIndex;
    const offset = columnWidths.slice(0, scrollIndex).reduce((sum, width) => sum + width, 0);
    const maxX = Math.max(0, daysContentWidth - daysAreaWidth);
    const target = Math.min(maxX, Math.max(0, offset - 12));
    requestAnimationFrame(() => reset(target, false));
  }, [columnFocused, focusedIndex, selectedIndex, daysContentWidth, daysAreaWidth, canScrollDays, columnWidths]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onPointerDown = (event: PointerEvent) => {
      if (!focusedDateRef.current) return;
      const card = gridCardRef.current as unknown as HTMLElement | null;
      const target = event.target as Node | null;
      if (!card || !target || card.contains(target)) return;
      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const probe = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + Math.min(28, rect.height / 2)
      );
      if (probe && probe !== card && !card.contains(probe)) return;
      clearColumnFocus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [clearColumnFocus]);

  const didScrollToNow = useRef(false);
  useEffect(() => {
    if (dragging || viewportHeight <= 0 || !showNowIndicator || didScrollToNow.current) return;
    didScrollToNow.current = true;
    const y = Math.max(0, nowAnchor - viewportHeight * 0.42);
    const scroll = verticalRef.current;
    scroll?.scrollTo({ y: 0, animated: false });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        scroll?.scrollTo({ y, animated: true });
      });
    });
  }, [dragging, viewportHeight, showNowIndicator, nowAnchor]);

  useEffect(() => {
    if (dragging) return;
    setEvents(blocksFromHabits(habits));
  }, [habits, dragging]);

  const updateEvent = useCallback((id: string, patch: Partial<HabitBlock>) => {
    const next = eventsRef.current.map(event => (event.id === id ? { ...event, ...patch } : event));
    eventsRef.current = next;
    setEvents(next);
  }, []);

  const beginDrag = useCallback((id: string) => {
    const active = dragRef.current;
    if (active && active.id === id && active.edge !== 'move') return;
    const event = eventsRef.current.find(item => item.id === id);
    if (!event) return;
    dragRef.current = {
      id: event.id,
      habitId: event.habitId,
      weekday: event.weekday,
      restWidth: columnWidthsRef.current[event.weekday] ?? restWidthRef.current,
      startMin: event.startMinutes,
      endMin: event.endMinutes,
      edge: 'move',
    };
    setFrozenBands(computedBandsRef.current);
    setSelectedId(event.id);
    setDragging(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const moveDrag = useCallback((dx: number, dy: number) => {
    const drag = dragRef.current;
    if (!drag || drag.edge !== 'move') return;
    const weekday = Math.max(0, Math.min(6, drag.weekday + Math.round(dx / Math.max(1, drag.restWidth)))) as RoutineWeekday;
    const duration = Math.max(MIN_DURATION, drag.endMin - drag.startMin);
    const startY = minutesToY(drag.startMin, hourBandsRef.current);
    const startMinutes = Math.max(
      0,
      Math.min(DAY_MINUTES - duration, yToMinutes(startY + dy, hourBandsRef.current))
    );
    updateEvent(drag.id, { weekday, startMinutes, endMinutes: startMinutes + duration });
  }, [updateEvent]);

  const endDrag = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    const event = eventsRef.current.find(item => item.id === drag.id);
    dragRef.current = null;
    setDragging(false);
    setResizeLive(null);
    setFrozenBands(null);
    if (!event) return;
    const habit = habitsRef.current.find(item => item.id === event.habitId);
    if (!habit) return;
    const time = minutesToTimeString(event.startMinutes);
    const endTime = minutesToTimeString(event.endMinutes);
    const originDay = routineWeekdayToJsDay(drag.weekday);
    const jsDay = routineWeekdayToJsDay(event.weekday);
    let next = habit;
    if (event.weekday !== drag.weekday) {
      const days = getHabitScheduleDays(habit);
      if (days.length < 7) {
        const without = days.filter(day => day !== originDay);
        const moved = [...new Set([...without, jsDay])];
        next = updateHabitScheduleDays(habit, moved);
        const dayTimes = { ...(next.dayTimes ?? {}) };
        delete dayTimes[originDay];
        dayTimes[jsDay] = { time, endTime };
        next = { ...next, dayTimes };
      } else {
        next = setHabitDayTime(habit, originDay, time, endTime);
      }
    } else {
      next = setHabitDayTime(habit, jsDay, time, endTime);
    }
    onUpdateHabitRef.current(normalizeHabit(next));
  }, []);

  const beginResize = useCallback((id: string, edge: 'start' | 'end') => {
    beginDrag(id);
    const drag = dragRef.current;
    if (!drag) return;
    drag.edge = edge;
    const origin = edge === 'end' ? drag.endMin : drag.startMin;
    setResizeLive({ id, edge, origin, minutes: origin });
  }, [beginDrag]);

  const hideRailStamp = (minute: number) => {
    if (!resizeLive) return false;
    const live = Math.min(resizeLive.minutes, 23 * 60 + 59);
    const stamp = Math.min(minute, 23 * 60 + 59);
    if (stamp === live) return true;
    if (stamp !== Math.min(resizeLive.origin, 23 * 60 + 59)) return false;
    return !events.some(event =>
      event.id !== resizeLive.id && (event.startMinutes === minute || event.endMinutes === minute || Math.min(event.endMinutes, 23 * 60 + 59) === stamp)
    );
  };

  const moveResize = useCallback((dy: number) => {
    const drag = dragRef.current;
    if (!drag || drag.edge === 'move') return;
    const bands = hourBandsRef.current;
    const others = eventsRef.current.filter(
      item => item.weekday === drag.weekday && item.habitId !== drag.habitId
    );
    const floor = others.reduce(
      (max, item) => (item.endMinutes <= drag.startMin ? Math.max(max, item.endMinutes) : max),
      0
    );
    const ceiling = others.reduce(
      (min, item) => (item.startMinutes >= drag.endMin ? Math.min(min, item.startMinutes) : min),
      DAY_MINUTES
    );
    const snap5 = (value: number) => Math.round(value / 5) * 5;
    if (drag.edge === 'end') {
      const y = minutesToY(drag.endMin, bands) + dy;
      const end = Math.max(drag.startMin + 5, Math.min(ceiling, snap5(yToExactMinutes(y, bands))));
      if (end === eventsRef.current.find(item => item.id === drag.id)?.endMinutes) return;
      updateEvent(drag.id, { endMinutes: end });
      setResizeLive({ id: drag.id, edge: 'end', origin: drag.endMin, minutes: end });
      return;
    }
    const y = minutesToY(drag.startMin, bands) + dy;
    const start = Math.min(drag.endMin - 5, Math.max(floor, snap5(yToExactMinutes(y, bands))));
    if (start === eventsRef.current.find(item => item.id === drag.id)?.startMinutes) return;
    updateEvent(drag.id, { startMinutes: start });
    setResizeLive({ id: drag.id, edge: 'start', origin: drag.startMin, minutes: start });
  }, [updateEvent]);

  return (
    <GestureHandlerRootView
      style={[
        styles.page,
        landscape
          ? { paddingBottom: 8, paddingRight: SIDE_NAV_WIDTH + 10, paddingTop: 0, paddingLeft: Math.max(6, 4) }
          : { paddingBottom: bottomInset + 8 },
      ]}
    >
      {!landscape && (
      <View
        style={styles.header}
        onTouchStart={() => {
          if (focusedDateRef.current) clearColumnFocus();
        }}
      >
        <View style={styles.headerTop}>
          <View style={styles.titleRow}>
            <TouchableOpacity
              onPress={() => {
                clearColumnFocus();
                jumpToDate(addDays(selectedDate, -7));
              }}
              hitSlop={10}
              style={styles.navHit}
            >
              <Ionicons name="chevron-back" size={22} color={theme.colors.text} />
            </TouchableOpacity>
            <View style={styles.titleText}>
              <Text
                numberOfLines={1}
                style={[styles.monthTitle, compact && styles.monthTitleCompact, { color: theme.colors.text }]}
              >
                {monthTitle}
              </Text>
              <Text numberOfLines={1} style={[styles.yearTitle, { color: theme.colors.textMuted }]}>
                {yearTitle}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                clearColumnFocus();
                jumpToDate(addDays(selectedDate, 7));
              }}
              hitSlop={10}
              style={styles.navHit}
            >
              <Ionicons name="chevron-forward" size={22} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          {!isSelectedToday && (
            <TouchableOpacity
              onPress={() => {
                clearColumnFocus();
                jumpToDate(today);
              }}
              style={[styles.todayPill, { backgroundColor: theme.colors.primarySoft }]}
            >
              <Text style={[styles.todayPillText, { color: theme.colors.primary }]}>Today</Text>
            </TouchableOpacity>
          )}
          <View style={styles.headerIcons}>
            <HeaderIcon
              name="calendar-outline"
              color={theme.colors.text}
              bg={theme.colors.surface}
              onPress={() => {
                clearColumnFocus();
                setShowDatePicker(true);
              }}
            />
            {Platform.OS !== 'web' && (
              <HeaderIcon
                name="phone-landscape-outline"
                color={theme.colors.text}
                bg={theme.colors.surface}
                onPress={() => onToggleLandscape?.()}
              />
            )}
          </View>
        </View>
      </View>
      )}

      <View
        ref={gridCardRef}
        style={[styles.gridCard, { backgroundColor: theme.colors.surface }]}
      >
        <View style={[styles.dayHeaderRow, { borderBottomColor: theme.colors.border }]}>
          <View style={[styles.timeGutter, { width: timeColWidth }]} />
          <View
            style={styles.dayHeaderClip}
            onLayout={event => {
              const width = event.nativeEvent.layout.width;
              if (width > 0 && Math.abs(width - daysAreaWidth) > 0.5) {
                setDaysAreaWidth(width);
              }
            }}
          >
            <ScrollView
              ref={headerHRef}
              horizontal
              nestedScrollEnabled
              directionalLockEnabled
              showsHorizontalScrollIndicator={false}
              scrollEnabled={!dragging && canScrollDays}
              scrollEventThrottle={16}
              bounces={canScrollDays}
              decelerationRate="fast"
              snapToInterval={!columnFocused && canScrollDays ? weekColMin : undefined}
              disableIntervalMomentum={canScrollDays}
              onScroll={event => syncHorizontal(event.nativeEvent.contentOffset.x, 'header')}
            >
              <View style={[styles.dayHeaderTrack, { width: daysContentWidth }]}>
                {weekDays.map((date, index) => {
                  const weekday = toRoutineWeekday(date);
                  const isToday = isSameLocalDay(date, today);
                  const isActive = isSameLocalDay(date, selectedDate);
                  const isFocused = !!focusedDate && isSameLocalDay(date, focusedDate);
                  const colWidth = columnWidths[index] ?? weekColMin;
                  return (
                    <Pressable
                      key={getDateString(date)}
                      onPress={() => focusDayColumn(date)}
                      style={[
                        styles.dayHeaderCell,
                        styles.dayHeaderCellFixed,
                        { width: colWidth, opacity: columnFocused && !isFocused ? 0.55 : 1 },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.dayName,
                          { color: isToday || isActive ? theme.colors.primary : theme.colors.textMuted },
                        ]}
                      >
                        {WEEKDAY_LABELS[weekday]}
                      </Text>
                      <View
                        style={[
                          styles.dayNumWrap,
                          compact && styles.dayNumWrapCompact,
                          isToday && { backgroundColor: theme.colors.primary },
                          isActive && !isToday && { backgroundColor: theme.colors.primarySoft },
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.dayNum,
                            compact && styles.dayNumCompact,
                            {
                              color: isToday
                                ? '#ffffff'
                                : isActive
                                  ? theme.colors.primary
                                  : theme.colors.text,
                            },
                          ]}
                        >
                          {date.getDate()}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>

        <ScrollView
          ref={verticalRef}
          style={styles.verticalScroll}
          contentContainerStyle={{ flexGrow: 1, minHeight: gridHeight }}
          showsVerticalScrollIndicator={landscape}
          scrollEnabled={!dragging}
          nestedScrollEnabled
          directionalLockEnabled
          decelerationRate="fast"
          overScrollMode="never"
          bounces={false}
          onLayout={event => {
            const height = event.nativeEvent.layout.height;
            if (height > 0 && Math.abs(height - viewportHeight) > 1) {
              setViewportHeight(height);
            }
          }}
        >
          <View style={[styles.gridBody, { height: gridHeight }]}>
            <View style={[styles.timeColumn, { width: timeColWidth, height: gridHeight }]}>
              {hourBands.map((band, index) => {
                const isLast = index === hourBands.length - 1;
                return (
                  <View
                    key={band.startMinutes}
                    style={[styles.timeCell, { height: band.height }]}
                  >
                    {!hideRailStamp(band.startMinutes) && (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.timeLabel,
                        styles.timeLabelStart,
                        { color: theme.colors.textMuted, fontSize: band.occupied || index === 0 ? 11 : 10 },
                      ]}
                    >
                      {formatMinutes(band.startMinutes)}
                    </Text>
                    )}
                    {isLast && !hideRailStamp(23 * 60 + 59) ? (
                      <Text numberOfLines={1} style={[styles.timeLabel, styles.timeLabelEnd, { color: theme.colors.textMuted }]}>
                        23:59
                      </Text>
                    ) : null}
                  </View>
                );
              })}
              {resizeLive && (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.timeLabel,
                    {
                      top: minutesToY(Math.min(resizeLive.minutes, DAY_MINUTES), hourBands) - 7,
                      color: theme.colors.text,
                      fontSize: 11,
                      zIndex: 5,
                    },
                  ]}
                >
                  {formatMinutes(Math.min(resizeLive.minutes, 23 * 60 + 59))}
                </Text>
              )}
            </View>

            <ScrollView
              ref={bodyHRef}
              horizontal
              style={styles.daysHScroll}
              contentContainerStyle={{ width: daysContentWidth, height: gridHeight }}
              nestedScrollEnabled
              directionalLockEnabled
              showsHorizontalScrollIndicator={canScrollDays}
              scrollEnabled={!dragging && canScrollDays}
              scrollEventThrottle={16}
              bounces={canScrollDays}
              decelerationRate="fast"
              snapToInterval={!columnFocused && canScrollDays ? weekColMin : undefined}
              disableIntervalMomentum={canScrollDays}
              onScroll={event => syncHorizontal(event.nativeEvent.contentOffset.x, 'body')}
            >
            <View style={[styles.daysArea, { height: gridHeight, width: daysContentWidth }]}>
              {hourBands.map(band => (
                <View
                  key={`line-${band.startMinutes}`}
                  pointerEvents="none"
                  style={[styles.hourLine, { top: band.y, borderColor: theme.colors.border }]}
                />
              ))}

              {visibleDays.map((date, index) => {
                const weekday = toRoutineWeekday(date);
                const isActive = index === selectedIndex;
                const isFocused = columnFocused && index === focusedIndex;
                const colWidth = columnWidths[index] ?? 0;
                const dayEvents = [...eventsForDay(weekEvents, weekday)].sort(
                  (a, b) => a.startMinutes - b.startMinutes
                );
                const lanes = assignLanes(dayEvents);
                return (
                  <Pressable
                    key={getDateString(date)}
                    delayPressIn={120}
                    onPress={() => {
                      if (selectedId) setSelectedId(null);
                    }}
                    style={[
                      styles.dayColumn,
                      {
                        width: colWidth,
                        height: gridHeight,
                        opacity: columnFocused && !isFocused ? 0.52 : 1,
                        backgroundColor: isFocused
                          ? `${theme.colors.primary}12`
                          : isActive && !columnFocused
                            ? `${theme.colors.primary}0A`
                            : 'transparent',
                        borderRightColor: theme.colors.border,
                        borderRightWidth: StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    {freeRanges(dayEvents).map(gap => {
                      const gapTop = minutesToY(gap.start, hourBands);
                      const gapHeight = minutesToY(gap.end, hourBands) - gapTop;
                      if (gapHeight < 8) return null;
                      return (
                        <FreeGapSlot
                          key={`free-${gap.start}`}
                          top={gapTop}
                          height={gapHeight}
                          muted={theme.colors.textMuted}
                          border={theme.colors.border}
                          onPress={() => {
                            if (gap.end - gap.start >= 5) {
                              onCreateInGap?.(gap.start, gap.end, routineWeekdayToJsDay(weekday));
                            }
                          }}
                        />
                      );
                    })}
                    {dayEvents.map(event => {
                      const block = event as HabitBlock;
                      const lane = lanes[event.id] ?? { lane: 0, lanes: 1 };
                      const width = Math.max(20, (colWidth - 4) / lane.lanes);
                      const left = 2 + lane.lane * width;
                      const top = minutesToY(event.startMinutes, hourBands) + 1;
                      const height = Math.max(
                        26,
                        minutesToY(event.endMinutes, hourBands) - minutesToY(event.startMinutes, hourBands) - 2
                      );
                      const selected = selectedId === event.id;
                      const hovered = desktop && hoveredId === event.id;
                      const isDragging = dragging && selectedId === event.id;
                      const resizingThis = resizeLive?.id === event.id;
                      const showStartGrip = desktop
                        ? (hovered || (resizingThis && resizeLive?.edge === 'start'))
                        : selected;
                      const showEndGrip = desktop
                        ? (hovered || (resizingThis && resizeLive?.edge === 'end'))
                        : selected;
                      const iconValid = typeof block.icon === 'string' && !block.icon.match(/[\u{1F300}-\u{1F9FF}]/u);
                      const iconName = (iconValid ? block.icon : 'star') as keyof typeof Ionicons.glyphMap;
                      const hasLocation = !!event.location?.trim();
                      const hasNote = !!event.notes?.trim();
                      const done = habits.some(item => item.id === block.habitId && isHabitCompleted(item, getDateString(date)));
                      const ink = done ? '#ffffff' : event.color;
                      return (
                        <DraggableEventBlock
                          key={event.id}
                          eventId={event.id}
                          label={`${event.title} ${WEEKDAY_LABELS[weekday]}`}
                          onPress={(x, y) => {
                            if (detailTapRef.current) {
                              detailTapRef.current = false;
                              return;
                            }
                            const mark = height < 36 ? 24 : 28;
                            if (x >= width - 2 - mark && y <= mark) {
                              onToggleComplete?.(block.habitId, getDateString(date));
                              return;
                            }
                            setSelectedId(current => current === event.id ? null : event.id);
                          }}
                          immediateDrag={desktop}
                          onHoverChange={desktop ? (next) => {
                            setHoveredId(current => (next ? event.id : current === event.id ? null : current));
                          } : undefined}
                          onDragStart={beginDrag}
                          onDragMove={moveDrag}
                          onDragEnd={() => {
                            if (dragRef.current && dragRef.current.edge !== 'move') return;
                            endDrag();
                          }}
                          onLongPress={() => {
                            Vibration.vibrate(40);
                            const habit = habits.find(item => item.id === block.habitId);
                            if (habit) setHeldHabit(habit);
                          }}
                          style={[
                            styles.eventCard,
                            {
                              top,
                              left,
                              width: width - 2,
                              height,
                              backgroundColor: done ? event.color : `${event.color}24`,
                              borderColor: event.color,
                              zIndex: isDragging ? 20 : selected || hovered ? 4 : 1,
                              ...(Platform.OS === 'web' ? { cursor: 'pointer' } as ViewStyle : {}),
                              ...(hovered ? { backgroundColor: done ? event.color : `${event.color}33` } : {}),
                            },
                          ]}
                        >
                          {showStartGrip && (
                            <ResizeGrip
                              edge="start"
                              color={event.color}
                              onStart={() => beginResize(event.id, 'start')}
                              onMove={moveResize}
                              onEnd={endDrag}
                            />
                          )}
                          <View style={styles.completeMark} pointerEvents="none">
                            <Ionicons
                              name={done ? 'checkmark-circle' : 'checkmark-circle-outline'}
                              size={height < 36 ? 14 : 16}
                              color={done ? '#ffffff' : event.color}
                            />
                          </View>
                          <View style={styles.eventBody}>
                            <View style={[styles.eventHead, styles.eventHeadMark]}>
                              {desktop && <NotionDragHandle color={ink} dragging={isDragging} />}
                              <Pressable
                                onPressIn={() => {
                                  detailTapRef.current = true;
                                }}
                                onPress={() => {
                                  detailTapRef.current = true;
                                  setSelectedId(null);
                                  onViewDetails?.(block.habitId, getDateString(date));
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={`${event.title} icon`}
                                hitSlop={4}
                                style={Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null}
                              >
                                <View style={[styles.iconBadge, Platform.OS === 'web' && styles.iconBadgeWeb, { backgroundColor: done ? '#ffffff' : event.color, borderColor: done ? event.color : theme.colors.surface }]}>
                                  <Ionicons name={iconName} size={Platform.OS === 'web' ? 14 : 11} color={done ? event.color : '#ffffff'} />
                                </View>
                              </Pressable>
                              <Pressable
                                onPressIn={() => {
                                  detailTapRef.current = true;
                                }}
                                onPress={() => {
                                  detailTapRef.current = true;
                                  setSelectedId(null);
                                  onViewDetails?.(block.habitId, getDateString(date));
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={event.title}
                                style={[styles.eventTitleHit, Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null]}
                              >
                                <Text
                                  style={[styles.eventTitle, Platform.OS === 'web' && styles.eventTitleWeb, { color: ink }]}
                                  numberOfLines={height < 40 ? 1 : 2}
                                >
                                  {event.title}
                                </Text>
                              </Pressable>
                            </View>
                            {hasLocation && height >= 36 && (
                              <View style={styles.metaRow}>
                                <Ionicons name="location" size={Platform.OS === 'web' ? 13 : 11} color={ink} />
                                <Text style={[styles.eventLoc, Platform.OS === 'web' && styles.eventLocWeb, styles.metaText, { color: ink }]} numberOfLines={1}>
                                  {event.location}
                                </Text>
                              </View>
                            )}
                            {hasNote && height >= 52 && (
                              <View style={styles.metaRow}>
                                <Ionicons name="document-text" size={11} color={ink} />
                                <Text style={[styles.eventSubtitle, styles.metaText, { color: ink }]} numberOfLines={height < 72 ? 1 : 2}>
                                  {event.notes}
                                </Text>
                              </View>
                            )}
                            {!!block.detailLabel && height >= 68 && (
                              <Text style={[styles.eventLoc, { color: ink }]} numberOfLines={1}>
                                {block.detailLabel}
                              </Text>
                            )}
                          </View>
                          {showEndGrip && (
                            <ResizeGrip
                              edge="end"
                              color={event.color}
                              onStart={() => beginResize(event.id, 'end')}
                              onMove={moveResize}
                              onEnd={endDrag}
                            />
                          )}
                        </DraggableEventBlock>
                      );
                    })}
                  </Pressable>
                );
              })}

            </View>
            </ScrollView>
            {showNowIndicator && nowMinutes >= 0 && nowMinutes <= DAY_MINUTES && (
              <>
                <View
                  pointerEvents="none"
                  style={[
                    styles.nowBadgeWrap,
                    {
                      top: nowAnchor - 9,
                      width: timeColWidth,
                    },
                  ]}
                >
                  <View style={styles.nowBadge}>
                    <Text style={styles.nowBadgeText}>{formatMinutes(nowMinutes)}</Text>
                  </View>
                </View>
                <View
                  pointerEvents="none"
                  style={[
                    styles.nowLine,
                    {
                      top: nowAnchor - 4,
                      left: timeColWidth - 6,
                      right: 0,
                    },
                  ]}
                >
                  <View style={styles.nowDot} />
                  <View style={styles.nowHairline} />
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </View>

      <RoutineDateCalendar
        visible={showDatePicker}
        selectedDate={selectedDate}
        onClose={() => setShowDatePicker(false)}
        onSelect={(date) => {
          const next = startOfDay(date);
          setSelectedDate(next);
          setWeekStart(startOfWeekMonday(next));
          setFocusedDate(null);
          setShowDatePicker(false);
        }}
      />

      <HabitHoldMenu
        habit={heldHabit}
        onClose={() => setHeldHabit(null)}
        onEdit={(habitId) => {
          setHeldHabit(null);
          onEditHabit(habitId);
        }}
      />

    </GestureHandlerRootView>
  );
});
RoutineView.displayName = 'RoutineView';

const CardMoveGesture = createContext<ReturnType<typeof Gesture.Pan> | null>(null);

function NotionDragHandle({ color, dragging = false }: { color: string; dragging?: boolean }) {
  const moveGesture = useContext(CardMoveGesture);
  const handle = (
    <View
      collapsable={false}
      style={[
        styles.notionHandleHit,
        Platform.OS === 'web' ? ({ cursor: dragging ? 'grabbing' : 'grab' } as ViewStyle) : null,
      ]}
    >
      <View style={styles.notionHandle}>
        {[0, 1, 2].map(row => (
          <View key={row} style={styles.notionHandleRow}>
            <View style={[styles.notionDot, { backgroundColor: color }]} />
            <View style={[styles.notionDot, { backgroundColor: color }]} />
          </View>
        ))}
      </View>
    </View>
  );
  if (!moveGesture) return handle;
  return <GestureDetector gesture={moveGesture}>{handle}</GestureDetector>;
}

function ResizeGrip({
  edge,
  color,
  onStart,
  onMove,
  onEnd,
}: {
  edge: 'start' | 'end';
  color: string;
  onStart: () => void;
  onMove: (dy: number) => void;
  onEnd: () => void;
}) {
  const moveGesture = useContext(CardMoveGesture);
  const startRef = useRef(onStart);
  const moveRef = useRef(onMove);
  const endRef = useRef(onEnd);
  startRef.current = onStart;
  moveRef.current = onMove;
  endRef.current = onEnd;

  const gesture = useMemo(() => {
    const handleStart = () => startRef.current();
    const handleMove = (dy: number) => moveRef.current(dy);
    const handleEnd = () => endRef.current();
    let pan = Gesture.Pan()
      .activeOffsetY([-6, 6])
      .shouldCancelWhenOutside(false)
      .onStart(() => {
        runOnJS(handleStart)();
      })
      .onUpdate(event => {
        runOnJS(handleMove)(event.translationY);
      })
      .onFinalize(() => {
        runOnJS(handleEnd)();
      });
    if (moveGesture) pan = pan.blocksExternalGesture(moveGesture);
    return pan;
  }, [moveGesture]);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={[
          styles.grip,
          edge === 'start' ? styles.gripTop : styles.gripBottom,
          Platform.OS === 'web' ? ({ cursor: 'ns-resize' } as ViewStyle) : null,
        ]}
      >
        <View style={[styles.gripBar, { backgroundColor: color }]} />
      </View>
    </GestureDetector>
  );
}

function DraggableEventBlock({
  eventId,
  label,
  style,
  children,
  onPress,
  onLongPress,
  onDragStart,
  onDragMove,
  onDragEnd,
  onHoverChange,
  immediateDrag = false,
}: {
  eventId: string;
  label?: string;
  style: StyleProp<ViewStyle>;
  children: React.ReactNode;
  onPress: (x: number, y: number) => void;
  onLongPress?: () => void;
  onDragStart: (id: string) => void;
  onDragMove: (dx: number, dy: number) => void;
  onDragEnd: () => void;
  onHoverChange?: (hovered: boolean) => void;
  immediateDrag?: boolean;
}) {
  const onPressRef = useRef(onPress);
  const onLongPressRef = useRef(onLongPress);
  const onDragStartRef = useRef(onDragStart);
  const onDragMoveRef = useRef(onDragMove);
  const onDragEndRef = useRef(onDragEnd);
  const onHoverChangeRef = useRef(onHoverChange);
  const draggedRef = useRef(false);
  onPressRef.current = onPress;
  onLongPressRef.current = onLongPress;
  onDragStartRef.current = onDragStart;
  onDragMoveRef.current = onDragMove;
  onDragEndRef.current = onDragEnd;
  onHoverChangeRef.current = onHoverChange;

  const gesture = useMemo(() => {
    const handlePress = (x: number, y: number) => {
      if (draggedRef.current) return;
      onPressRef.current(x, y);
    };
    const handleLongPress = () => onLongPressRef.current?.();
    const handleStart = () => {
      draggedRef.current = true;
      onDragStartRef.current(eventId);
    };
    const handleMove = (dx: number, dy: number) => onDragMoveRef.current(dx, dy);
    const handleEnd = () => {
      onDragEndRef.current();
      requestAnimationFrame(() => {
        draggedRef.current = false;
      });
    };

    const tap = Gesture.Tap()
      .maxDuration(200)
      .onEnd((event) => {
        runOnJS(handlePress)(event.x, event.y);
      });
    const longPress = Gesture.LongPress()
      .minDuration(450)
      .maxDistance(18)
      .onStart(() => {
        runOnJS(handleLongPress)();
      });
    let pan = Gesture.Pan()
      .minDistance(immediateDrag ? 3 : 12)
      .maxPointers(1)
      .onStart(() => {
        runOnJS(handleStart)();
      })
      .onUpdate(event => {
        runOnJS(handleMove)(event.translationX, event.translationY);
      })
      .onFinalize(() => {
        runOnJS(handleEnd)();
      });
    if (immediateDrag) pan = pan.activeOffsetX([-4, 4]).activeOffsetY([-4, 4]);
    else pan = pan.activateAfterLongPress(250);
    return {
      exclusive: immediateDrag ? Gesture.Exclusive(longPress, tap) : Gesture.Race(tap, longPress, pan),
      pan,
    };
  }, [eventId, immediateDrag]);

  return (
    <CardMoveGesture.Provider value={gesture.pan}>
    <GestureDetector gesture={gesture.exclusive}>
      <View
        collapsable={false}
        style={style}
        accessibilityLabel={label}
        {...(Platform.OS === 'web' ? {
          onMouseEnter: () => onHoverChangeRef.current?.(true),
          onMouseLeave: () => onHoverChangeRef.current?.(false),
        } : {})}
      >
        {children}
      </View>
    </GestureDetector>
    </CardMoveGesture.Provider>
  );
}

function HeaderIcon({
  name,
  color,
  bg,
  onPress,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.iconBtn, { backgroundColor: bg }]}
      activeOpacity={0.7}
    >
      <Ionicons name={name} size={18} color={color} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  header: {
    paddingHorizontal: 6,
    paddingBottom: 2,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  titleText: {
    flexShrink: 1,
    minWidth: 0,
    marginHorizontal: 2,
  },
  monthTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 32,
  },
  monthTitleCompact: {
    fontSize: 24,
    lineHeight: 28,
  },
  yearTitle: {
    marginTop: 1,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  navHit: {
    width: 28,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  todayPill: {
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  todayPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modeToggle: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 2,
  },
  modeChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  modeChipActive: {
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  modeChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
  },
  gridCard: {
    flex: 1,
    minHeight: 0,
    borderRadius: 18,
    overflow: 'hidden',
  },
  dayHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  dayHeaderClip: {
    flex: 1,
    overflow: 'hidden',
  },
  dayHeaderTrack: {
    flexDirection: 'row',
    width: '100%',
  },
  timeGutter: {
    width: TIME_COL_WIDTH,
  },
  dayHeaderCell: {
    flex: 1,
    paddingTop: 8,
    paddingBottom: 8,
    alignItems: 'center',
    gap: 4,
  },
  dayHeaderCellFixed: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
  },
  daysHScroll: {
    flex: 1,
  },
  dayName: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  dayNumWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNumWrapCompact: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  dayNum: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  dayNumCompact: {
    fontSize: 15,
  },
  verticalScroll: {
    flex: 1,
  },
  gridBody: {
    flexDirection: 'row',
    position: 'relative',
    width: '100%',
  },
  timeColumn: {
    width: TIME_COL_WIDTH,
    overflow: 'visible',
    zIndex: 4,
  },
  timeCell: {
    position: 'relative',
    alignItems: 'flex-end',
  },
  timeLabel: {
    position: 'absolute',
    right: 6,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  timeLabelStart: {
    top: -7,
  },
  timeLabelEnd: {
    bottom: -7,
  },
  daysArea: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
  },
  dayColumn: {
    position: 'relative',
  },
  hourLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  freeBox: {
    position: 'absolute',
    left: 2,
    right: 2,
    overflow: 'hidden',
    zIndex: 0,
  },
  freeBoxHover: {
    left: 6,
    right: 6,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ scale: 0.98 }],
  },
  freeBoxHint: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.85,
  },
  dashRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  dashTop: {
    top: 0,
  },
  dashBottom: {
    bottom: 0,
  },
  edgeDash: {
    width: 5,
    height: 1,
    marginRight: 2,
    opacity: 0.45,
  },
  eventCard: {
    position: 'absolute',
    borderRadius: 7,
    borderWidth: 1.5,
    paddingHorizontal: 6,
    paddingTop: 4,
    paddingBottom: 4,
    overflow: 'visible',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  grip: {
    position: 'absolute',
    left: 8,
    right: 8,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
  },
  gripTop: {
    top: -11,
  },
  gripBottom: {
    bottom: -11,
  },
  gripBar: {
    width: 28,
    height: 4,
    borderRadius: 2,
  },
  notionHandleHit: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    marginVertical: -4,
    marginLeft: -4,
    marginRight: -2,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
    zIndex: 5,
  },
  notionHandle: {
    width: 10,
    height: 14,
    justifyContent: 'space-between',
    marginRight: 1,
    opacity: 0.7,
    flexShrink: 0,
  },
  notionHandleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  notionDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  eventBody: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  iconBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    flexShrink: 0,
  },
  iconBadgeWeb: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 3,
    marginTop: 2,
    width: '100%',
  },
  metaText: {
    flex: 1,
    marginTop: 0,
  },
  eventHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    width: '100%',
  },
  eventHeadMark: {
    paddingRight: 16,
  },
  completeMark: {
    position: 'absolute',
    top: 2,
    right: 2,
    zIndex: 4,
  },
  eventCardDay: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingTop: 7,
    paddingBottom: 7,
  },
  groupBadge: {
    alignSelf: 'flex-start',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginBottom: 2,
  },
  groupBadgeText: {
    color: '#ffffff',
    fontSize: 8,
    fontWeight: '800',
  },
  eventTitleHit: {
    flex: 1,
    minWidth: 0,
  },
  eventTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 15,
    textAlign: 'left',
  },
  eventTitleWeb: {
    fontSize: 14,
    lineHeight: 18,
  },
  eventTitleDay: {
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  eventSubtitle: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 15,
    textAlign: 'left',
  },
  eventLoc: {
    marginTop: 3,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    textAlign: 'left',
    opacity: 0.8,
  },
  eventLocWeb: {
    fontSize: 12,
    lineHeight: 16,
  },
  nowLine: {
    position: 'absolute',
    height: 8,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 20,
  },
  nowHairline: {
    flex: 1,
    height: 2,
    backgroundColor: NOW_COLOR,
  },
  nowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: NOW_COLOR,
    marginRight: -2,
  },
  nowBadgeWrap: {
    position: 'absolute',
    left: 0,
    height: 18,
    zIndex: 30,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 4,
  },
  nowBadge: {
    backgroundColor: NOW_COLOR,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  nowBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 13,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
});
