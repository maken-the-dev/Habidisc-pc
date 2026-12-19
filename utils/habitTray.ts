import { NativeModules, Platform } from 'react-native';

export type TraySlot = { jsDay: number | null; hours: number; minutes: number };

const CLEAR_LEAD_MS = 2 * 60 * 1000;
const HORIZON_DAYS = 10;

type HabitTrayNative = {
  scheduleClears(times: number[]): Promise<number>;
};

function trayNative(): HabitTrayNative | null {
  if (Platform.OS !== 'android') return null;
  const native = NativeModules.HabitTray as HabitTrayNative | undefined;
  return native?.scheduleClears ? native : null;
}

/** Moments when a still-visible habit notification should leave the shade. */
export function trayClearTimes(slots: TraySlot[], now = Date.now()): number[] {
  if (slots.length === 0) return [];
  const occurrences: number[] = [];
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 1);
  for (let offset = 0; offset < HORIZON_DAYS + 1; offset += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + offset);
    const jsDay = day.getDay();
    for (const slot of slots) {
      if (slot.jsDay != null && slot.jsDay !== jsDay) continue;
      const at = new Date(day);
      at.setHours(slot.hours, slot.minutes, 0, 0);
      occurrences.push(at.getTime());
    }
  }
  const ordered = [...new Set(occurrences)].sort((a, b) => a - b);
  const clears: number[] = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const next = ordered[index];
    const early = next - CLEAR_LEAD_MS;
    // Habits closer than two minutes: clear as the next one arrives, not before the last one has shown.
    const at = early <= previous ? next : early;
    if (at > now + 1500) clears.push(at);
  }
  return clears;
}

export function scheduleHabitTrayClears(slots: TraySlot[]): void {
  const native = trayNative();
  if (!native) return;
  native.scheduleClears(trayClearTimes(slots)).catch(() => {});
}
