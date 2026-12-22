import type { Habit } from '../types/habit';
import {
  ALL_WEEK_DAYS,
  findFreeHour,
  getHabitDayClock,
  getHabitEndMinutes,
  getHabitScheduleDays,
  getHabitStartMinutes,
  isHabitScheduledForDay,
  minutesToTimeString,
} from './habitHelpers';

export type HabitOverlap = {
  first: Habit;
  second: Habit;
};

export function findHabitOverlaps(habits: Habit[]): HabitOverlap[] {
  const timed = habits.filter((habit) => habit.kind !== 'todo' && habit.time);
  const pairs: HabitOverlap[] = [];
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const first = timed[i];
      const second = timed[j];
      const days = ALL_WEEK_DAYS.filter((day) => isHabitScheduledForDay(first, day) && isHabitScheduledForDay(second, day));
      const overlaps = days.some((day) => {
        if (!getHabitDayClock(first, day).time || !getHabitDayClock(second, day).time) return false;
        const aStart = getHabitStartMinutes(first, day);
        const aEnd = getHabitEndMinutes(first, day);
        const bStart = getHabitStartMinutes(second, day);
        const bEnd = getHabitEndMinutes(second, day);
        return aStart < bEnd && bStart < aEnd;
      });
      if (overlaps) pairs.push({ first, second });
    }
  }
  return pairs;
}

export function moveHabitToFreeTime(habit: Habit, others: Habit[]): Habit {
  const duration = Math.max(15, getHabitEndMinutes(habit) - getHabitStartMinutes(habit));
  const days = getHabitScheduleDays(habit);
  const slot = findFreeHour(others.filter((item) => item.id !== habit.id), duration, days[0]);
  if (!slot) return habit;
  return {
    ...habit,
    time: minutesToTimeString(slot.start),
    endTime: minutesToTimeString(slot.end),
  };
}
