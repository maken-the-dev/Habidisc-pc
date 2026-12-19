import { NativeModules, Platform } from 'react-native';
import { Habit } from '../types/habit';
import {
  compareTodosByUpcoming,
  getDayOfWeek,
  getHabitEndMinutes,
  getHabitScheduleDays,
  getHabitStartMinutes,
  getTodayString,
  isHabitCompleted,
  isHabitScheduledForDay,
  isTodo,
  minutesToTimeString,
  parseLocalDateString,
  withHabitCompletion,
} from './habitHelpers';

type HomeWidgetNative = {
  update(json: string): Promise<void>;
  consumeToggles(): Promise<string>;
};

export type WidgetToggle = { id: string; date: string; done: boolean };

/** Reads checkmarks made on the home-screen widget and clears that queue. */
export async function consumeHomeWidgetToggles(): Promise<WidgetToggle[]> {
  if (Platform.OS !== 'android') return [];
  const native = NativeModules.HomeWidget as HomeWidgetNative | undefined;
  if (!native?.consumeToggles) return [];
  try {
    const raw = await native.consumeToggles();
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function applyHomeWidgetToggles(habits: Habit[], toggles: WidgetToggle[]): Habit[] {
  if (toggles.length === 0) return habits;
  return habits.map((habit) => {
    const matched = toggles.filter((toggle) => toggle.id === habit.id);
    return matched.reduce((item, toggle) => withHabitCompletion(item, toggle.date, !!toggle.done), habit);
  });
}

function clockMinutes(time?: string): number | null {
  if (!time || !time.includes(':')) return null;
  const [hours, minutes] = time.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

function dueNote(habit: Habit): string {
  if (!habit.dueDate) return '';
  const date = parseLocalDateString(habit.dueDate);
  const stamp = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  const minutes = clockMinutes(habit.time);
  if (minutes == null) date.setHours(23, 59, 0, 0);
  else date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  const left = date.getTime() - Date.now();
  if (left < 0) return `${stamp} - overdue`;
  const totalHours = Math.floor(left / 3600000);
  if (totalHours <= 0) return `${stamp} - under 1 hour left`;
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${days === 1 ? 'day' : 'days'}`);
  if (hours > 0 || days === 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  return `${stamp} - ${parts.join(' ')} left`;
}

function todoOverdue(habit: Habit, today: string, now: number, weekday: number): boolean {
  if (habit.dueDate && habit.frequency !== 'weekly' && habit.dueDate < today) return true;
  const todayItem = habit.dueDate && habit.frequency !== 'weekly'
    ? habit.dueDate === today
    : !habit.dueDate || habit.frequency !== 'weekly' || isHabitScheduledForDay(habit, weekday);
  if (!todayItem) return false;
  const minutes = clockMinutes(habit.time);
  return minutes != null && now > minutes;
}

function clockFields(habit: Habit, weekday: number) {
  const timed = !!habit.time;
  const startMin = timed ? getHabitStartMinutes(habit, weekday) : -1;
  const endMin = timed ? getHabitEndMinutes(habit, weekday) : -1;
  return {
    anytime: !timed,
    start: timed ? minutesToTimeString(startMin) : '',
    end: timed ? minutesToTimeString(endMin) : '',
    startMin,
    endMin,
  };
}

function widgetBridge(): HomeWidgetNative | undefined {
  const native = NativeModules.HomeWidget as HomeWidgetNative | undefined;
  return native?.update ? native : undefined;
}

/** Pushes the habit list and open to-dos to the Android home-screen widgets. */
export function publishHomeWidgets(habits: Habit[]): void {
  if (Platform.OS !== 'android') return;
  const native = widgetBridge();
  if (!native) {
    if (__DEV__) {
      console.warn(
        '[HomeWidget] Native module missing — widgets will stay empty in this build until HomeWidgetPackage is registered (run prebuild / ship a new store build).',
      );
    }
    return;
  }
  const today = getTodayString();
  const weekday = getDayOfWeek();
  const habitsPayload = habits
    .filter((habit) => !isTodo(habit))
    .slice(0, 40)
    .map((habit) => ({
      id: habit.id,
      icon: habit.icon || 'star',
      name: habit.name,
      meta: habit.location?.trim() || '',
      color: habit.color || '#1B4332',
      done: isHabitCompleted(habit, today),
      days: getHabitScheduleDays(habit),
      ...clockFields(habit, weekday),
    }));
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const visibleTodos = habits.filter((habit) => {
    if (!isTodo(habit)) return false;
    if (habit.dueDate && habit.frequency === 'weekly') return isHabitScheduledForDay(habit, weekday);
    return true;
  });
  const todoPayload = (habit: Habit, done: boolean) => {
    const mark = habit.dueDate && habit.frequency !== 'weekly' ? habit.dueDate : today;
    const stamp = habit.dueDate
      ? `${habit.dueDate.slice(8, 10)}/${habit.dueDate.slice(5, 7)}/${habit.dueDate.slice(0, 4)}`
      : '';
    return {
      id: habit.id,
      mark,
      name: habit.name,
      note: done ? stamp : dueNote(habit),
      color: habit.color || '#C4A574',
      due: habit.dueDate || '',
      done,
      flagged: !!habit.flagged,
      overdue: !done && todoOverdue(habit, today, nowMinutes, weekday),
      days: getHabitScheduleDays(habit),
      weekly: habit.frequency === 'weekly',
    };
  };
  const openTodos = visibleTodos
    .filter((habit) => !isHabitCompleted(habit, habit.dueDate && habit.frequency !== 'weekly' ? habit.dueDate : today))
    .sort(compareTodosByUpcoming)
    .slice(0, 40)
    .map((habit) => todoPayload(habit, false));
  const doneTodos = visibleTodos
    .filter((habit) => isHabitCompleted(habit, habit.dueDate && habit.frequency !== 'weekly' ? habit.dueDate : today))
    .sort(compareTodosByUpcoming)
    .slice(0, 40)
    .map((habit) => todoPayload(habit, true));
  const todos = [...openTodos, ...doneTodos];
  const snapshot = JSON.stringify({ asOf: today, habits: habitsPayload, todos });
  native.update(snapshot).catch((error) => {
    if (__DEV__) console.warn('[HomeWidget] snapshot update failed', error);
  });
}
