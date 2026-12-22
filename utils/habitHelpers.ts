// Update the import path below if your types/habit.ts file is located elsewhere
import { DailyStats, Habit, HabitCompletion } from '../types/habit';

export const ALL_WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const DEFAULT_HABIT_DURATION_MIN = 30;

/** Parse `HH:mm` to minutes from midnight. */
export const parseTimeToMinutes = (time?: string, fallback = 12 * 60): number => {
  if (!time) return fallback;
  const [hours, minutes] = time.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return fallback;
  return Math.max(0, Math.min(24 * 60 - 1, hours * 60 + minutes));
};

export const minutesToTimeString = (totalMinutes: number): string => {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

/** Clock for one weekday. An override wins; otherwise the habit's shared time is used. */
export const getHabitDayClock = (
  habit: Habit,
  dayOfWeek: number
): { time?: string; endTime?: string } => {
  const slot = habit.dayTimes?.[dayOfWeek];
  if (slot?.time) return { time: slot.time, endTime: slot.endTime };
  return { time: habit.time, endTime: habit.endTime };
};

export const setHabitDayTime = (
  habit: Habit,
  dayOfWeek: number,
  time: string,
  endTime: string
): Habit => ({
  ...habit,
  dayTimes: {
    ...(habit.dayTimes ?? {}),
    [dayOfWeek]: { time, endTime },
  },
});

export const getHabitStartMinutes = (habit: Habit, dayOfWeek?: number): number =>
  parseTimeToMinutes(dayOfWeek == null ? habit.time : getHabitDayClock(habit, dayOfWeek).time);

export const getHabitEndMinutes = (habit: Habit, dayOfWeek?: number): number => {
  const clock = dayOfWeek == null
    ? { time: habit.time, endTime: habit.endTime }
    : getHabitDayClock(habit, dayOfWeek);
  const start = parseTimeToMinutes(clock.time);
  if (clock.endTime) {
    const end = parseTimeToMinutes(clock.endTime, start + DEFAULT_HABIT_DURATION_MIN);
    if (end > start) return Math.min(24 * 60, end);
  }
  return Math.min(24 * 60, start + DEFAULT_HABIT_DURATION_MIN);
};

export const formatHabitTimeRange = (habit: Habit): string => {
  if (!habit.time) return '';
  return `${habit.time} – ${habit.endTime || minutesToTimeString(getHabitEndMinutes(habit))}`;
};

/** JS `Date#getDay` 0=Sun … 6=Sat → routine grid 0=Mon … 6=Sun */
export const jsDayToRoutineWeekday = (jsDay: number): 0 | 1 | 2 | 3 | 4 | 5 | 6 =>
  (jsDay === 0 ? 6 : jsDay - 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const routineWeekdayToJsDay = (weekday: number): number =>
  weekday === 6 ? 0 : weekday + 1;

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Two-letter labels — fit all 7 days on one row in compact pickers. */
export const DAY_LABELS_MINI = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

export const DAY_LABELS_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const getDayOfWeek = (date: Date = new Date()): number => date.getDay();

export const getHabitScheduleDays = (habit: Habit): number[] => {
  if (habit.scheduleDays && habit.scheduleDays.length > 0) {
    return habit.scheduleDays;
  }
  return [...ALL_WEEK_DAYS];
};

const DAY_END_MINUTES = 23 * 60 + 59;

export const habitTimesOverlap = (
  start: number,
  end: number,
  days: number[],
  habits: Habit[],
): boolean => habits.some(habit => days.some(day => {
  if (!isHabitScheduledForDay(habit, day)) return false;
  if (!getHabitDayClock(habit, day).time) return false;
  const otherStart = getHabitStartMinutes(habit, day);
  const otherEnd = getHabitEndMinutes(habit, day);
  return start < otherEnd && otherStart < end;
}));

/** First free block of `duration` minutes that does not overlap a timed habit. */
export const findFreeHour = (
  habits: Habit[],
  duration = 60,
  dayOfWeek?: number
): { start: number; end: number } | null => {
  const blocks = habits
    .filter(habit => {
      if (dayOfWeek != null && !isHabitScheduledForDay(habit, dayOfWeek)) return false;
      const time = dayOfWeek == null ? habit.time : getHabitDayClock(habit, dayOfWeek).time;
      return !!time;
    })
    .map(habit => ({
      start: getHabitStartMinutes(habit, dayOfWeek),
      end: getHabitEndMinutes(habit, dayOfWeek),
    }))
    .sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  blocks.forEach(block => {
    const last = merged[merged.length - 1];
    if (!last || block.start > last.end) merged.push({ ...block });
    else last.end = Math.max(last.end, block.end);
  });
  let cursor = 0;
  for (const block of merged) {
    if (block.start - cursor >= duration) return { start: cursor, end: cursor + duration };
    cursor = Math.max(cursor, block.end);
  }
  if (DAY_END_MINUTES - cursor >= duration) return { start: cursor, end: cursor + duration };
  return null;
};

export const isTodo = (habit: Habit): boolean => habit.kind === 'todo' || !!habit.dueDate;

/** Same set as the Flow to-do card (not only items due today). */
export const filterTodosForFlow = (
  habits: Habit[],
  today = getTodayString(),
  weekday = getDayOfWeek(),
): Habit[] =>
  habits.filter((habit) => {
    if (!isTodo(habit)) return false;
    if (habit.dueDate && habit.frequency === 'weekly') {
      return isHabitScheduledForDay(habit, weekday);
    }
    return true;
  });

/** Due instant for sort: date + optional time (end of day if no time). */
export function getTodoSortTimestamp(habit: Habit): number {
  const farFuture = parseLocalDateString('2099-12-31').getTime();
  if (!habit.dueDate) return farFuture;
  const date = parseLocalDateString(habit.dueDate);
  if (habit.time && habit.time.includes(':')) {
    const [hours, minutes] = habit.time.split(':').map(Number);
    if (!Number.isNaN(hours) && !Number.isNaN(minutes)) {
      date.setHours(hours, minutes, 0, 0);
      return date.getTime();
    }
  }
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

/** Flagged first, then soonest due (overdue → today → later). */
export function compareTodosByUpcoming(a: Habit, b: Habit): number {
  const flag = Number(Boolean(b.flagged)) - Number(Boolean(a.flagged));
  if (flag !== 0) return flag;
  const byDue = getTodoSortTimestamp(a) - getTodoSortTimestamp(b);
  if (byDue !== 0) return byDue;
  return a.name.localeCompare(b.name);
}

export const isHabitScheduledForDay = (habit: Habit, dayOfWeek: number): boolean =>
  getHabitScheduleDays(habit).includes(dayOfWeek);

export const filterHabitsForDay = (habits: Habit[], dayOfWeek: number): Habit[] =>
  habits.filter(habit => !isTodo(habit) && isHabitScheduledForDay(habit, dayOfWeek));

export const habitHasSubTasks = (habit: Habit): boolean =>
  (habit.subTasks?.length ?? 0) > 0;

export const habitHasCounter = (habit: Habit): boolean =>
  !!habit.counterConfig?.enabled;

export const habitHasTimer = (habit: Habit): boolean =>
  !!habit.timerConfig?.enabled;

export const habitHasExpandableContent = (habit: Habit): boolean =>
  habitHasSubTasks(habit) || habitHasCounter(habit) || habitHasTimer(habit);

export const normalizeHabit = (habit: Habit): Habit => ({
  ...habit,
  updatedAt: habit.updatedAt || habit.createdAt,
  hasSubTasks: habit.hasSubTasks || habitHasSubTasks(habit),
  requireAllSubTasks: habit.requireAllSubTasks ?? true,
  subTasks: habit.subTasks?.length
    ? habit.subTasks.map(({ id, title }) => ({ id, title }))
    : undefined,
});

export const habitActionAt = (habit: Habit): number =>
  Date.parse(habit.updatedAt || habit.createdAt || '') || 0;

export const touchHabit = (habit: Habit): Habit =>
  normalizeHabit({ ...habit, updatedAt: new Date().toISOString() });

export const getDefaultCompletion = (): HabitCompletion => ({
  completed: false,
  subTasks: {},
  counterValue: 0,
  timerCompleted: false,
});

/** Per-day completion data — each calendar day is independent. */
export const getCompletionForDate = (habit: Habit, dateStr: string): HabitCompletion => {
  const completion = habit.completions[dateStr];
  if (!completion || typeof completion === 'boolean') {
    return getDefaultCompletion();
  }
  return {
    ...getDefaultCompletion(),
    ...completion,
    subTasks: { ...(completion.subTasks ?? {}) },
  };
};

/** Remove habit from specific weekdays; returns null if no days remain. */
export const removeHabitFromScheduleDays = (habit: Habit, daysToRemove: number[]): Habit | null => {
  const current = getHabitScheduleDays(habit);
  const next = current.filter(day => !daysToRemove.includes(day)).sort((a, b) => a - b);
  if (next.length === 0) return null;

  return {
    ...habit,
    scheduleDays: next,
    frequency: deriveFrequencyFromSchedule(next),
  };
};

const deriveFrequencyFromSchedule = (days: number[]): string => {
  if (days.length === ALL_WEEK_DAYS.length) return 'daily';
  if (days.length === 1) return 'weekly';
  return 'custom';
};

/** Add habit to additional weekdays; merges with existing schedule. */
export const addHabitToScheduleDays = (habit: Habit, daysToAdd: number[]): Habit => {
  const current = getHabitScheduleDays(habit);
  const next = [...new Set([...current, ...daysToAdd])].sort((a, b) => a - b);

  return {
    ...habit,
    scheduleDays: next,
    frequency: deriveFrequencyFromSchedule(next),
  };
};

/** Replace habit schedule with the given weekdays (at least one required). */
export const updateHabitScheduleDays = (habit: Habit, scheduleDays: number[]): Habit => {
  const next = [...new Set(scheduleDays)].sort((a, b) => a - b);
  if (next.length === 0) return habit;

  return {
    ...habit,
    scheduleDays: next,
    frequency: deriveFrequencyFromSchedule(next),
  };
};

export const getScheduledDayLabels = (habit: Habit): { day: number; label: string }[] =>
  [...getHabitScheduleDays(habit)]
    .sort((a, b) => a - b)
    .map(day => ({ day, label: DAY_LABELS_FULL[day] }));

export const formatHabitFrequency = (habit: Habit): string => {
  const days = getHabitScheduleDays(habit);
  const freq = habit.frequency || 'daily';

  if (freq === 'daily' || days.length === ALL_WEEK_DAYS.length) {
    return 'Daily';
  }
  if (freq === 'weekly' && days.length === 1) {
    return `Weekly · ${DAY_LABELS[days[0]]}`;
  }
  const labels = [...days].sort((a, b) => a - b).map(day => DAY_LABELS[day]);
  return labels.join(', ');
};

export const formatListDayLabel = (date: Date): string => {
  const { dayName, dateLabel } = getListDayParts(date);
  return `${dayName} ${dateLabel}`;
};

export const getListDayParts = (date: Date): { dayName: string; dateLabel: string } => ({
  dayName: DAY_LABELS_FULL[date.getDay()],
  dateLabel: `${date.getDate()} ${date.toLocaleString(undefined, { month: 'long' })}`,
});

export const isSameLocalDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

export const shiftDateByDays = (date: Date, days: number): Date => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  next.setHours(0, 0, 0, 0);
  return next;
};

export const startOfDay = (date: Date = new Date()): Date => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

/** Parse YYYY-MM-DD as local calendar date (no UTC shift). */
export const parseLocalDateString = (dateStr: string): Date => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
};

/** Local calendar date as YYYY-MM-DD (device system timezone). */
export const getLocalDateString = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getTodayString = (): string => getLocalDateString(new Date());

export const getDateString = (date: Date): string => getLocalDateString(date);

/** Device-local calendar for AI and due-date resolution (authoritative "today"). */
export function getDeviceCalendarContext(now = new Date()) {
  const today = getLocalDateString(now);
  const todayDate = parseLocalDateString(today);
  const yesterday = getDateString(shiftDateByDays(todayDate, -1));
  const tomorrow = getDateString(shiftDateByDays(todayDate, 1));
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const now24 = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const nowLabel = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return {
    today,
    yesterday,
    tomorrow,
    /** Local wall clock on the device (authoritative for "what time is it"). */
    now: now24,
    now_label: nowLabel,
    minutes_now: hours * 60 + minutes,
    weekday: todayDate.toLocaleDateString('en-US', { weekday: 'long' }),
    label: todayDate.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'local',
  };
}

/** Friendly 12h label for a habit clock string (`HH:mm`). */
export function formatClockFriendly(time24?: string): string {
  if (!time24?.includes(':')) return '';
  const mins = parseTimeToMinutes(time24);
  const hours = Math.floor(mins / 60);
  const minutes = mins % 60;
  const stamp = new Date(2000, 0, 1, hours, minutes);
  return stamp.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: minutes ? '2-digit' : undefined,
    hour12: true,
  });
}

export type HabitsClockSummary = {
  date: string;
  in_progress: { name: string; time: string; time_label: string } | null;
  next: { name: string; time: string; time_label: string } | null;
  upcoming_today: { name: string; time: string; time_label: string }[];
  all_timed_today: { name: string; time: string; time_label: string }[];
};

/** Open timed habits for one calendar day, using per-weekday clocks (`dayTimes`). */
export function buildHabitsClockSummary(
  habits: Habit[],
  dateStr: string,
  minutesNow: number,
): HabitsClockSummary {
  const weekday = parseLocalDateString(dateStr).getDay();
  const open = filterHabitsForDay(habits, weekday).filter((habit) => {
    if (isHabitCompleted(habit, dateStr)) return false;
    return !!getHabitDayClock(habit, weekday).time;
  });

  const sorted = [...open].sort(
    (a, b) => getHabitStartMinutes(a, weekday) - getHabitStartMinutes(b, weekday),
  );

  const row = (habit: Habit) => {
    const clock = getHabitDayClock(habit, weekday);
    const time = clock.time || '';
    return {
      name: habit.name,
      time,
      time_label: formatClockFriendly(time),
    };
  };

  const rows = sorted.map(row);
  const inProgressHabit = sorted.find((habit) => {
    const start = getHabitStartMinutes(habit, weekday);
    const end = getHabitEndMinutes(habit, weekday);
    return minutesNow >= start && minutesNow < end;
  });
  const nextHabit = sorted.find((habit) => getHabitStartMinutes(habit, weekday) > minutesNow);

  const upcomingFrom = nextHabit
    ? sorted.filter((h) => getHabitStartMinutes(h, weekday) > minutesNow)
    : [];

  return {
    date: dateStr,
    in_progress: inProgressHabit ? row(inProgressHabit) : null,
    next: nextHabit ? row(nextHabit) : null,
    upcoming_today: upcomingFrom.map(row),
    all_timed_today: rows,
  };
}

export type FlowHabitPick = {
  habit: Habit;
  phase: 'now' | 'next';
};

/** Habit in its time window now, otherwise the next timed habit today. */
export function pickFlowHabit(habits: Habit[], dateStr: string, minutesNow: number): FlowHabitPick | null {
  const weekday = parseLocalDateString(dateStr).getDay();
  const today = filterHabitsForDay(habits, weekday);
  const timed = today
    .filter((habit) => !!getHabitDayClock(habit, weekday).time)
    .sort((a, b) => getHabitStartMinutes(a, weekday) - getHabitStartMinutes(b, weekday));

  const current = timed.find((habit) => {
    const start = getHabitStartMinutes(habit, weekday);
    const end = getHabitEndMinutes(habit, weekday);
    return minutesNow >= start && minutesNow < end;
  });
  if (current) return { habit: current, phase: 'now' };

  const next = timed.find((habit) => getHabitStartMinutes(habit, weekday) > minutesNow);
  if (next) return { habit: next, phase: 'next' };

  const openUntimed = today.find(
    (habit) => !getHabitDayClock(habit, weekday).time && !isHabitCompleted(habit, dateStr),
  );
  if (openUntimed) return { habit: openUntimed, phase: 'now' };

  return null;
}

export function buildTimeAndHabitsReply(habits: Habit[]): string {
  const cal = getDeviceCalendarContext();
  const clock = buildHabitsClockSummary(habits, cal.today, cal.minutes_now);
  const parts: string[] = [`It's ${cal.now_label}.`];

  if (clock.in_progress) {
    parts.push(`Right now it's time for ${clock.in_progress.name}.`);
  }

  const upcoming = clock.upcoming_today;
  if (upcoming.length === 1) {
    const only = upcoming[0];
    parts.push(`Coming up next is ${only.name} at ${only.time_label}.`);
  } else if (upcoming.length > 1) {
    const [first, ...rest] = upcoming;
    parts.push(`Coming up next is ${first.name} at ${first.time_label}.`);
    const laterBits = rest.map((h) => `${h.name} at ${h.time_label}`);
    parts.push(`After that, ${laterBits.join(', and ')}.`);
  } else if (!clock.in_progress && clock.all_timed_today.length) {
    parts.push('No more timed habits left on your schedule for today.');
  }

  return parts.join(' ');
}

export const isHabitCompleted = (habit: Habit, dateStr: string): boolean => {
  if (habitHasExpandableContent(habit)) {
    return isHabitFullyCompleted(habit, dateStr);
  }

  const completion = habit.completions[dateStr];

  if (typeof completion === 'boolean') {
    return completion;
  }

  if (!completion) return false;

  return completion.completed || false;
};

/** Write the same completed-day payload the habit page uses, including its tools. */
export const withHabitCompletion = (habit: Habit, dateStr: string, completed: boolean): Habit => {
  const day = getCompletionForDate(habit, dateStr);
  const next: HabitCompletion = {
    ...day,
    completed,
    completedAt: completed ? new Date().toISOString() : undefined,
    subTasks: completed && habitHasSubTasks(habit)
      ? Object.fromEntries(habit.subTasks!.map(task => [task.id, true]))
      : completed
        ? { ...day.subTasks }
        : {},
    counterValue: completed && habitHasCounter(habit)
      ? habit.counterConfig!.target
      : completed
        ? day.counterValue
        : 0,
    timerCompleted: completed && habitHasTimer(habit) ? true : completed ? !!day.timerCompleted : false,
  };
  return normalizeHabit({
    ...habit,
    completions: {
      ...habit.completions,
      [dateStr]: next,
    },
  });
};

export const getSubTaskCompletionCount = (habit: Habit, dateStr: string): { completed: number; total: number } => {
  if (!habitHasSubTasks(habit)) {
    return { completed: 0, total: 0 };
  }
  
  const completion = habit.completions[dateStr];
  if (!completion || typeof completion === 'boolean') {
    return { completed: 0, total: habit.subTasks!.length };
  }
  
  const completedCount = habit.subTasks!.filter(st => completion.subTasks?.[st.id]).length;
  
    return {
    completed: completedCount,
    total: habit.subTasks!.length
  };
};

/** 0–1 progress: each sub-task, counter step, and timer counts toward 100%. */
export const getHabitProgressFraction = (habit: Habit, dateStr: string): number => {
  const completion = getCompletionForDate(habit, dateStr);
  let totalSteps = 0;
  let completedSteps = 0;

  if (habitHasSubTasks(habit)) {
    totalSteps += habit.subTasks!.length;
    completedSteps += habit.subTasks!.filter(st => completion.subTasks?.[st.id]).length;
  }

  if (habitHasCounter(habit)) {
    totalSteps += habit.counterConfig!.target;
    completedSteps += Math.min(completion.counterValue || 0, habit.counterConfig!.target);
  }

  if (habitHasTimer(habit)) {
    totalSteps += 1;
    if (completion.timerCompleted) {
      completedSteps += 1;
    }
  }

  if (totalSteps === 0) {
    return completion.completed ? 1 : 0;
  }

  return Math.min(1, completedSteps / totalSteps);
};

/** True only when every step (sub-tasks, counter, timer) is done, or simple habit is marked complete. */
export const isHabitFullyCompleted = (habit: Habit, dateStr: string): boolean =>
  getHabitProgressFraction(habit, dateStr) >= 1;

/** Yellow (#eab308) → green (#10b981) by completion fraction (0–1). */
export const getHabitProgressColor = (fraction: number): string => {
  const t = Math.max(0, Math.min(1, fraction));
  const yellow = { r: 234, g: 179, b: 8 };
  const green = { r: 16, g: 185, b: 129 };
  const r = Math.round(yellow.r + (green.r - yellow.r) * t);
  const g = Math.round(yellow.g + (green.g - yellow.g) * t);
  const b = Math.round(yellow.b + (green.b - yellow.b) * t);
  return `rgb(${r}, ${g}, ${b})`;
};

export type HabitDayCalendarStatus = 'inactive' | 'undone' | 'partial' | 'complete';

export const getHabitDayCalendarStatus = (
  habit: Habit,
  dateStr: string,
): { status: HabitDayCalendarStatus; progress: number } => {
  const date = parseLocalDateString(dateStr);
  const createdAt = startOfDay(new Date(habit.createdAt));
  const dayStart = startOfDay(date);

  if (dayStart < createdAt || !isHabitScheduledForDay(habit, date.getDay())) {
    return { status: 'inactive', progress: 0 };
  }

  const today = startOfDay(new Date());
  if (dayStart > today) {
    return { status: 'inactive', progress: 0 };
  }

  const progress = getHabitProgressFraction(habit, dateStr);
  if (progress >= 1) {
    return { status: 'complete', progress: 1 };
  }
  if (progress > 0) {
    return { status: 'partial', progress };
  }
  return { status: 'undone', progress: 0 };
};

export const getCurrentStreak = (habit: Habit): number => {
  const today = new Date();
  let streak = 0;
  
  for (let i = 0; i < 365; i++) {
    const checkDate = new Date(today);
    checkDate.setDate(today.getDate() - i);
    const dateStr = getDateString(checkDate);
    
    if (isHabitCompleted(habit, dateStr)) {
      streak++;
    } else {
      break;
    }
  }
  
  return streak;
};

export const getLongestStreak = (habit: Habit): number => {
  const dates = Object.keys(habit.completions)
    .filter(date => isHabitCompleted(habit, date))
    .sort();
  
  if (dates.length === 0) return 0;
  
  let longestStreak = 1;
  let currentStreak = 1;
  
  for (let i = 1; i < dates.length; i++) {
    const prevDate = parseLocalDateString(dates[i - 1]);
    const currDate = parseLocalDateString(dates[i]);
    const diffDays = Math.floor((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 1) {
      currentStreak++;
      longestStreak = Math.max(longestStreak, currentStreak);
    } else {
      currentStreak = 1;
    }
  }
  
  return longestStreak;
};

export const getCompletionRate = (habit: Habit): number => {
  const createdDate = new Date(habit.createdAt);
  const today = new Date();
  const daysSinceCreation = Math.floor((today.getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  
  const completedDays = Object.keys(habit.completions).filter(date => isHabitCompleted(habit, date)).length;
  
  return Math.round((completedDays / daysSinceCreation) * 100);
};

export const getCurrentStreakAsOf = (habit: Habit, asOf: Date): number => {
  const end = startOfDay(asOf);
  let streak = 0;

  for (let i = 0; i < 365; i++) {
    const checkDate = new Date(end);
    checkDate.setDate(end.getDate() - i);
    if (isHabitCompleted(habit, getDateString(checkDate))) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
};

export const getLongestStreakAsOf = (habit: Habit, asOf: Date): number => {
  const cutoff = getDateString(startOfDay(asOf));
  const dates = Object.keys(habit.completions)
    .filter(date => date <= cutoff && isHabitCompleted(habit, date))
    .sort();

  if (dates.length === 0) return 0;

  let longestStreak = 1;
  let currentStreak = 1;

  for (let i = 1; i < dates.length; i++) {
    const prevDate = parseLocalDateString(dates[i - 1]);
    const currDate = parseLocalDateString(dates[i]);
    const diffDays = Math.floor((currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      currentStreak++;
      longestStreak = Math.max(longestStreak, currentStreak);
    } else {
      currentStreak = 1;
    }
  }

  return longestStreak;
};

export const getCompletionRateForLastDays = (habit: Habit, days: number, endOffset = 0): number => {
  const today = startOfDay(new Date());
  const createdAt = startOfDay(new Date(habit.createdAt));
  let scheduled = 0;
  let completed = 0;

  for (let i = endOffset; i < endOffset + days; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const dayStart = startOfDay(date);
    if (dayStart < createdAt) continue;
    if (!isHabitScheduledForDay(habit, date.getDay())) continue;
    scheduled++;
    if (isHabitCompleted(habit, getDateString(date))) {
      completed++;
    }
  }

  if (scheduled === 0) return 0;
  return Math.round((completed / scheduled) * 100);
};

export const getHabitStatTrends = (habit: Habit, lookbackDays = 7) => {
  const asOf = startOfDay(new Date());
  asOf.setDate(asOf.getDate() - lookbackDays);

  const currentStreak = getCurrentStreak(habit);
  const longestStreak = getLongestStreak(habit);
  const completionRate = getCompletionRate(habit);

  return {
    currentStreak,
    longestStreak,
    completionRate,
    streakDelta: currentStreak - getCurrentStreakAsOf(habit, asOf),
    bestDelta: longestStreak - getLongestStreakAsOf(habit, asOf),
    rateDelta: getCompletionRateForLastDays(habit, lookbackDays, 0)
      - getCompletionRateForLastDays(habit, lookbackDays, lookbackDays),
  };
};

export const getOverallStatTrends = (habits: Habit[], lookbackDays = 7) => {
  const asOf = startOfDay(new Date());
  asOf.setDate(asOf.getDate() - lookbackDays);

  const totalStreaks = habits.reduce((sum, habit) => sum + getCurrentStreak(habit), 0);
  const avgCompletion = habits.length > 0
    ? Math.round(habits.reduce((sum, habit) => sum + getCompletionRate(habit), 0) / habits.length)
    : 0;
  const bestStreak = habits.length > 0
    ? Math.max(...habits.map(habit => getLongestStreak(habit)))
    : 0;
  const streakDelta = totalStreaks - habits.reduce((sum, habit) => sum + getCurrentStreakAsOf(habit, asOf), 0);
  const rateNow = habits.length > 0
    ? Math.round(habits.reduce((sum, habit) => sum + getCompletionRateForLastDays(habit, lookbackDays, 0), 0) / habits.length)
    : 0;
  const ratePrev = habits.length > 0
    ? Math.round(habits.reduce((sum, habit) => sum + getCompletionRateForLastDays(habit, lookbackDays, lookbackDays), 0) / habits.length)
    : 0;

  return {
    totalStreaks,
    avgCompletion,
    bestStreak,
    streakDelta,
    rateDelta: rateNow - ratePrev,
  };
};

/** Short momentum line for habit reminder notifications (recent scheduled-day completion rate). */
export const getHabitRateMessage = (habit: Habit, lookbackDays = 14): string => {
  const today = startOfDay(new Date());
  const createdAt = startOfDay(new Date(habit.createdAt));
  let scheduled = 0;
  let completed = 0;

  for (let i = 1; i <= lookbackDays; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const dayStart = startOfDay(date);
    if (dayStart < createdAt) continue;
    if (!isHabitScheduledForDay(habit, date.getDay())) continue;
    scheduled++;
    if (isHabitFullyCompleted(habit, getDateString(date))) {
      completed++;
    }
  }

  if (scheduled === 0) {
    return "Let's build momentum today.";
  }

  const rate = completed / scheduled;
  if (rate >= 0.85) return 'Going excellent — keep it up!';
  if (rate >= 0.65) return 'Going strong — stay consistent.';
  if (rate >= 0.4) return 'Mixed lately — you can turn it around today.';
  if (rate >= 0.2) return 'Slipping — time to get back on track.';
  return 'Going rough lately — restart with today.';
};

export const getHabitNotificationTitle = (habit: Habit, mode: 'alarm' | 'notification' | 'silent' = 'notification'): string => {
  const title = `Time for ${habit.name}`;
  return mode === 'alarm' ? `🔔 ${title}` : title;
};

export const getLast7DaysStats = (habits: Habit[]): DailyStats[] => {
  const stats: DailyStats[] = [];
  const today = new Date();
  
  for (let i = 6; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const dateStr = getDateString(date);
    
    const completed = habits.filter(habit => isHabitCompleted(habit, dateStr)).length;
    
    stats.push({
      date: dateStr,
      completed,
      total: habits.length,
    });
  }
  
  return stats;
};

export const getWeekdayShort = (dateStr: string): string => {
  const date = parseLocalDateString(dateStr);
  return date.toLocaleDateString('en-US', { weekday: 'short' });
};
