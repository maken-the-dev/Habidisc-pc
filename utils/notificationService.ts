import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Habit } from '../types/habit';
import AlarmPermissionService from './alarmPermissionModule';
import { getHabitDayClock, getHabitNotificationTitle, getHabitRateMessage, getHabitScheduleDays, parseLocalDateString } from './habitHelpers';
import { TraySlot, scheduleHabitTrayClears } from './habitTray';

const NOTIFICATION_STORAGE_KEY = 'habit-notifications';

// Configure how notifications should be handled when received
try {
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const mode = notification.request.content.data?.mode || 'notification';
    const isAlarm = mode === 'alarm';
    const isSilent = mode === 'silent';
    
    return {
      shouldShowAlert: true,
      shouldPlaySound: !isSilent && (isAlarm || mode === 'notification'), // Play sound for alarms and notifications, not for silent
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    };
  },
});
} catch {
  /* web and some runtimes do not support the native notification handler */
}

interface ScheduledNotification {
  habitId: string;
  habitName: string;
  time: string; // HH:MM format
  notificationId?: string;
  notificationIds?: string[];
  mode: 'alarm' | 'notification' | 'silent';
  /** Weekday and clock signature. Missing on reminders created before weekday scheduling. */
  slotKey?: string;
}

type ReminderSlot = { hours: number; minutes: number; weekday?: number };

/** One daily trigger when every day shares a clock. Otherwise one weekly trigger per selected day. */
const reminderSlots = (habit: Habit, fallbackTime: string): ReminderSlot[] => {
  const byTime = new Map<string, number[]>();
  for (const day of [...new Set(getHabitScheduleDays(habit))]) {
    const slot = getHabitDayClock(habit, day).time || fallbackTime;
    if (!slot?.includes(':')) continue;
    const group = byTime.get(slot) ?? [];
    group.push(day);
    byTime.set(slot, group);
  }
  const slots: ReminderSlot[] = [];
  for (const [time, days] of byTime) {
    const [hours, minutes] = time.split(':').map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) continue;
    if (days.length === 7) slots.push({ hours, minutes });
    else days.forEach((day) => slots.push({ hours, minutes, weekday: expoWeekday(day) }));
  }
  return slots;
};

const NOTIFICATION_CHANNEL_ID = 'habit-reminders-instant';
const NOTIFICATION_SOUND = 'instant_notification';

const slotKeyFor = (slots: ReminderSlot[]) =>
  `tray:${slots.map((slot) => `${slot.weekday ?? 'daily'}:${slot.hours}:${slot.minutes}`).sort().join('|')}|instant`;

const onceSlotKey = (habit: Habit) => {
  if (!habit.dueDate || habit.frequency === 'weekly' || !habit.time?.includes(':')) return null;
  const [hours, minutes] = habit.time.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return `once:${habit.dueDate}:${hours}:${minutes}|instant`;
};

const onceMoment = (habit: Habit) => {
  const key = onceSlotKey(habit);
  if (!key || !habit.dueDate || !habit.time) return null;
  const [hours, minutes] = habit.time.split(':').map(Number);
  const when = parseLocalDateString(habit.dueDate);
  when.setHours(hours, minutes, 0, 0);
  return when;
};

const reminderIsPending = (habit: Habit) => {
  if (!habit.time || !habit.notificationConfig?.mode) return false;
  const once = onceMoment(habit);
  if (!once) return true;
  return habit.notificationConfig.mode !== 'silent' && once.getTime() > Date.now();
};

const slotsFromMapping = (mapping: ScheduledNotification): TraySlot[] => {
  const body = mapping.slotKey?.startsWith('tray:') ? mapping.slotKey.slice(5) : mapping.slotKey;
  if (!body) {
    const [hours, minutes] = (mapping.time || '').split(':').map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return [];
    return [{ hours, minutes, jsDay: null }];
  }
  return body.split('|').flatMap((part) => {
    const [day, hourText, minuteText] = part.split(':');
    const hours = Number(hourText);
    const minutes = Number(minuteText);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return [];
    if (day === 'daily') return [{ hours, minutes, jsDay: null }];
    const expoDay = Number(day);
    if (Number.isNaN(expoDay)) return [];
    return [{ hours, minutes, jsDay: expoDay - 1 }];
  });
};

const habitNotificationId = (habitId: string, hours: number, minutes: number, weekday?: number) =>
  weekday == null
    ? `habit-${habitId}-daily-${hours}-${minutes}`
    : `habit-${habitId}-d${weekday}-${hours}-${minutes}`;

/** Expo weekdays are 1–7 with Sunday as 1. JavaScript weekdays are 0–6 with Sunday as 0. */
const expoWeekday = (jsDay: number) => jsDay + 1;

const mappingIds = (mapping: ScheduledNotification): string[] => {
  if (mapping.notificationIds?.length) return mapping.notificationIds;
  return mapping.notificationId ? [mapping.notificationId] : [];
};

class NotificationService {
  private static initialized = false;
  private static initializing: Promise<boolean> | null = null;

  /**
   * Request notification permissions and initialize the service
   */
  static initialize(): Promise<boolean> {
    if (this.initialized) {
      return Promise.resolve(true);
    }
    if (!this.initializing) {
      this.initializing = this.prepare().finally(() => {
        this.initializing = null;
      });
    }
    return this.initializing;
  }

  private static async prepare(): Promise<boolean> {
    if (this.initialized) return true;
    if (Platform.OS === 'web') {
      this.initialized = true;
      return true;
    }

    try {
      console.log('🔵 [NotificationService] Starting initialization...');
      // Request basic notification permission (expo-notifications)
      console.log('🔵 [NotificationService] Checking existing permissions...');
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      console.log('🔵 [NotificationService] Existing permission status:', existingStatus);

      if (existingStatus !== 'granted') {
        console.log('🔵 [NotificationService] Requesting notification permissions...');
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
        console.log('🔵 [NotificationService] Permission request result:', status);
      }

      if (finalStatus !== 'granted') {
        console.log('❌ [NotificationService] Notification permission not granted');
        return false;
      }

      console.log('✅ [NotificationService] Basic notification permission granted');

      // On Android, also check native permissions
      if (Platform.OS === 'android') {
        console.log('🔵 [NotificationService] Checking Android native permissions...');
        try {
          // Check and request notification permission (for reminders)
          const hasNotificationPerm = await AlarmPermissionService.hasNotificationPermission();
          console.log('🔵 [NotificationService] Has notification permission:', hasNotificationPerm);
          if (!hasNotificationPerm) {
            console.log('🔵 [NotificationService] Requesting notification permission...');
            await AlarmPermissionService.requestNotificationPermission();
          }

          // Alarm permission will be requested when user tries to set an alarm
          // We don't request it here to avoid showing permission dialogs on app start
        } catch (error) {
          console.warn('⚠️ [NotificationService] Native permission check failed (non-critical):', error);
          // Don't fail initialization if native module isn't available
        }
      }

      // Configure notification channels for Android
      if (Platform.OS === 'android') {
        // Android keeps the first sound registered on a channel. A new channel id
        // picks up Instant_Notification, which the system plays even if the app is closed.
        await Notifications.deleteNotificationChannelAsync('habit-reminders').catch(() => {});
        await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
          name: 'Habit Reminders',
          importance: Notifications.AndroidImportance.HIGH,
          sound: NOTIFICATION_SOUND,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#9333ea',
          enableVibrate: true,
          enableLights: true,
          showBadge: true,
          audioAttributes: {
            usage: Notifications.AndroidAudioUsage.NOTIFICATION,
            contentType: Notifications.AndroidAudioContentType.SONIFICATION,
            flags: {
              enforceAudibility: false,
              requestHardwareAudioVideoSynchronization: false,
            },
          },
        });

        // Channel for alarms (Android default alarm ringtone)
        await Notifications.setNotificationChannelAsync('habit-alarms', {
          name: 'Habit Alarms',
          importance: Notifications.AndroidImportance.MAX,
          sound: 'default', // Use Android default alarm sound
          vibrationPattern: [0, 500, 500, 500],
          lightColor: '#f59e0b',
          enableVibrate: true,
          enableLights: true,
          showBadge: true,
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          audioAttributes: {
            usage: Notifications.AndroidAudioUsage.ALARM,
            contentType: Notifications.AndroidAudioContentType.SONIFICATION,
            flags: {
              enforceAudibility: true,
              requestHardwareAudioVideoSynchronization: false,
            },
          },
        });

        // Channel for silent notifications (no sound, just visual)
        await Notifications.setNotificationChannelAsync('habit-silent', {
          name: 'Habit Silent Reminders',
          importance: Notifications.AndroidImportance.DEFAULT,
          sound: null, // No sound
          vibrationPattern: null, // No vibration
          lightColor: '#9333ea',
          enableVibrate: false,
          enableLights: true,
          showBadge: true,
        });
      }

      // Set up notification categories for actions
      await Notifications.setNotificationCategoryAsync('HABIT_ALARM', [
        {
          identifier: 'STOP_ALARM',
          buttonTitle: 'Stop Alarm',
          options: {
            isDestructive: true,
            isAuthenticationRequired: false,
          },
        },
        {
          identifier: 'COMPLETE_HABIT',
          buttonTitle: 'Mark Complete',
          options: {
            isDestructive: false,
            isAuthenticationRequired: false,
          },
        },
      ]);

      Notifications.addNotificationReceivedListener((notification) => {
        const current = notification.request.identifier;
        if (!current.startsWith('habit-')) return;
        Notifications.getPresentedNotificationsAsync()
          .then((shown) => {
            shown.forEach((item) => {
              const identifier = item.request.identifier;
              if (identifier.startsWith('habit-') && identifier !== current) {
                Notifications.dismissNotificationAsync(identifier).catch(() => {});
              }
            });
          })
          .catch(() => {});
      });

      this.initialized = true;
      console.log('✅ Notification service initialized');
      return true;
    } catch (error) {
      console.error('Failed to initialize notifications:', error);
      return false;
    }
  }

  /**
   * Schedule one reminder per scheduled weekday. A habit that runs every day gets a single
   * daily trigger. Anything else gets a weekly trigger for each selected day, so off-days stay quiet.
   */
  static async scheduleHabitNotification(
    habit: Habit,
    time: string,
    mode: 'alarm' | 'notification' | 'silent' = 'notification'
  ): Promise<string | null> {
    try {
      const ready = await this.initialize();
      if (!ready) return null;
      const { id: habitId, name: habitName } = habit;
      if (habit.dueDate && habit.frequency !== 'weekly' && time.includes(':')) {
        const [hours, minutes] = time.split(':').map(Number);
        const when = parseLocalDateString(habit.dueDate);
        when.setHours(hours, minutes, 0, 0);
        await this.cancelHabitNotification(habitId);
        if (mode === 'silent' || Number.isNaN(hours) || when.getTime() <= Date.now()) return null;
        if (Platform.OS === 'android') {
          const hasPermission = await AlarmPermissionService.requestPermissionForMode(mode);
          if (!hasPermission) {
            console.warn(`⚠️ Permission not granted for ${mode} mode. Notification may not work properly.`);
          }
        }
        const notificationId = await this.scheduleExpoNotification(habit, hours, minutes, mode, undefined, when);
        if (notificationId) {
          await this.saveNotificationMapping(habitId, habitName, time, [notificationId], mode, onceSlotKey(habit) ?? undefined);
        }
        return notificationId;
      }
      const slots = reminderSlots(habit, time);
      await this.cancelHabitNotification(habitId);
      if (slots.length === 0) return null;

      if (Platform.OS === 'android') {
        const hasPermission = await AlarmPermissionService.requestPermissionForMode(mode);
        if (!hasPermission) {
          console.warn(`⚠️ Permission not granted for ${mode} mode. Notification may not work properly.`);
        }
      }

      const ids: string[] = [];
      for (const slot of slots) {
        const notificationId = await this.scheduleExpoNotification(
          habit,
          slot.hours,
          slot.minutes,
          mode,
          slot.weekday
        );
        if (notificationId) ids.push(notificationId);
      }

      if (ids.length > 0) {
        await this.saveNotificationMapping(habitId, habitName, time, ids, mode, slotKeyFor(slots));
      }
      console.log(`✅ Scheduled ${ids.length} ${mode} reminder(s) for "${habitName}"`);
      return ids[0] ?? null;
    } catch (error) {
      console.error('Failed to schedule notification:', error);
      return null;
    }
  }

  /**
   * One expo notification. Omit weekday for a daily trigger; pass an Expo weekday (1–7) to limit it to that day.
   */
  private static async scheduleExpoNotification(
    habit: Habit,
    hours: number,
    minutes: number,
    mode: 'alarm' | 'notification' | 'silent',
    weekday?: number,
    onceAt?: Date
  ): Promise<string | null> {
    try {
      const isAlarm = mode === 'alarm';
      const { id: habitId, name: habitName } = habit;
      let channelId = NOTIFICATION_CHANNEL_ID;
      if (isAlarm) channelId = 'habit-alarms';
      else if (mode === 'silent') channelId = 'habit-silent';

      const notificationContent: Notifications.NotificationContentInput = {
        title: getHabitNotificationTitle(habit, mode),
        body: getHabitRateMessage(habit),
        data: { habitId, habitName, mode },
        sound: mode === 'silent' ? undefined : mode === 'alarm' ? 'default' : `${NOTIFICATION_SOUND}.mp3`,
        priority: isAlarm
          ? Notifications.AndroidNotificationPriority.MAX
          : Notifications.AndroidNotificationPriority.HIGH,
        categoryIdentifier: isAlarm ? 'HABIT_ALARM' : undefined,
        ...(isAlarm ? { sticky: true, autoDismiss: false } : {}),
      };

      const trigger: Notifications.SchedulableNotificationTriggerInput = onceAt
        ? {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: onceAt,
            ...(Platform.OS === 'android' ? { channelId } : {}),
          }
        : weekday == null
        ? {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: hours,
            minute: minutes,
            ...(Platform.OS === 'android' ? { channelId } : {}),
          }
        : {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday,
            hour: hours,
            minute: minutes,
            ...(Platform.OS === 'android' ? { channelId } : {}),
          };

      const notificationId = await Notifications.scheduleNotificationAsync({
        identifier: habitNotificationId(habitId, hours, minutes, weekday),
        content: notificationContent,
        trigger,
      });
      return notificationId;
    } catch (error) {
      console.error('❌ [NotificationService] Failed to schedule expo notification:', error);
      return null;
    }
  }

  /**
   * Drop every scheduled copy for a habit, including leftovers that were never stored in the mapping.
   */
  static async cancelHabitNotification(habitId: string): Promise<void> {
    try {
      const mappings = await this.getNotificationMappings();
      const mapping = mappings.find((m) => m.habitId === habitId);
      const ids = new Set(mapping ? mappingIds(mapping) : []);
      await Promise.all(
        [...ids].map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {}))
      );
      // Listing every scheduled reminder before one exists crashes Android on a fresh install.
      if (ids.size > 0) {
        const scheduled = await Notifications.getAllScheduledNotificationsAsync();
        await Promise.all(
          scheduled.map(async (request) => {
            const dataId = request.content?.data?.habitId;
            if (dataId === habitId && !ids.has(request.identifier)) {
              await Notifications.cancelScheduledNotificationAsync(request.identifier);
            }
          })
        );
      }
      if (Platform.OS === 'android') {
        await AlarmPermissionService.cancelAlarm(habitId);
      }
      if (mapping) {
        await this.removeNotificationMapping(habitId);
      }
    } catch (error) {
      console.error('Failed to cancel notification:', error);
    }
  }

  /**
   * Update a habit's notification time and mode
   */
  static async updateHabitNotification(habit: Habit): Promise<void> {
    const mode = habit.notificationConfig?.mode ?? 'notification';
    if (!habit.time) {
      await this.cancelHabitNotification(habit.id);
      return;
    }
    await this.scheduleHabitNotification(habit, habit.time, mode);
  }

  /**
   * Re-schedule enabled notifications so title/body reflect current habit progress.
   */
  static async refreshHabitNotificationContent(habit: Habit): Promise<void> {
    const enabled = await this.isNotificationEnabled(habit.id);
    if (!enabled || !habit.time || !habit.notificationConfig) {
      return;
    }
    await this.updateHabitNotification(habit);
  }

  /**
   * Get all habits scheduled for a specific time
   */
  static async getHabitsAtTime(time: string): Promise<ScheduledNotification[]> {
    const mappings = await this.getNotificationMappings();
    return mappings.filter((m) => m.time === time);
  }

  /**
   * Cancel all notifications (useful when clearing all habits)
   */
  static async cancelAllNotifications(): Promise<void> {
    try {
      const mappings = await this.getNotificationMappings();
      // A fresh install has no reminder store yet. Asking Android to list or clear it crashes the app.
      if (mappings.length === 0) return;
      await Notifications.cancelAllScheduledNotificationsAsync();
      await Notifications.dismissAllNotificationsAsync();
      if (Platform.OS === 'android') {
        await Promise.all(mappings.map((mapping) => AlarmPermissionService.cancelAlarm(mapping.habitId)));
      }
      await AsyncStorage.removeItem(NOTIFICATION_STORAGE_KEY);
      scheduleHabitTrayClears([]);
      console.log('✅ Cancelled all notifications');
    } catch (error) {
      console.error('Failed to cancel all notifications:', error);
    }
  }

  /**
   * Get all scheduled notification mappings
   */
  private static async getNotificationMappings(): Promise<ScheduledNotification[]> {
    try {
      const data = await AsyncStorage.getItem(NOTIFICATION_STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('Failed to get notification mappings:', error);
      return [];
    }
  }

  /**
   * Save notification mapping
   */
  private static async saveNotificationMapping(
    habitId: string,
    habitName: string,
    time: string,
    notificationIds: string[],
    mode: 'alarm' | 'notification' | 'silent' = 'notification',
    slotKey?: string
  ): Promise<void> {
    try {
      const mappings = await this.getNotificationMappings();
      const filtered = mappings.filter((m) => m.habitId !== habitId);
      const updated = [...filtered, { habitId, habitName, time, notificationIds, mode, slotKey }];
      await AsyncStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(updated));
      await this.syncTrayClears(updated);
    } catch (error) {
      console.error('Failed to save notification mapping:', error);
    }
  }

  /**
   * Remove notification mapping
   */
  private static async removeNotificationMapping(habitId: string): Promise<void> {
    try {
      const mappings = await this.getNotificationMappings();
      const filtered = mappings.filter((m) => m.habitId !== habitId);
      await AsyncStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(filtered));
      await this.syncTrayClears(filtered);
    } catch (error) {
      console.error('Failed to remove notification mapping:', error);
    }
  }

  /** One habit notification in the shade. The previous one is cleared two minutes before the next. */
  private static async syncTrayClears(mappings: ScheduledNotification[]): Promise<void> {
    const slots = mappings.flatMap(slotsFromMapping);
    scheduleHabitTrayClears(slots);
  }

  /**
   * Check if notifications are enabled for a habit
   */
  static async isNotificationEnabled(habitId: string): Promise<boolean> {
    const mappings = await this.getNotificationMappings();
    return mappings.some((m) => m.habitId === habitId);
  }

  /**
   * Rebuild reminders when the phone still has the old daily copies or a weekday schedule changed
   * while the app was closed. A healthy set is left alone so opening the app does not post again.
   */
  static async restoreNotificationsFromHabits(habits: Habit[]): Promise<void> {
    try {
      const ready = await this.initialize();
      if (!ready) return;
      const mappings = await this.getNotificationMappings();
      if (mappings.length === 0) {
        for (const habit of habits) {
          const mode = habit.notificationConfig?.mode;
          if (reminderIsPending(habit) && mode) {
            await this.scheduleHabitNotification(habit, habit.time || '', mode);
          }
        }
        return;
      }
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      if (this.remindersAreCurrent(habits, mappings, scheduled)) {
        await this.syncTrayClears(mappings);
        return;
      }

      await Notifications.cancelAllScheduledNotificationsAsync();
      await Notifications.dismissAllNotificationsAsync();
      if (Platform.OS === 'android') {
        await Promise.all(habits.map((habit) => AlarmPermissionService.cancelAlarm(habit.id)));
      }
      await AsyncStorage.removeItem(NOTIFICATION_STORAGE_KEY);
      scheduleHabitTrayClears([]);

      for (const habit of habits) {
        const mode = habit.notificationConfig?.mode;
        if (reminderIsPending(habit) && mode) {
          await this.scheduleHabitNotification(habit, habit.time || '', mode);
        }
      }
      console.log('✅ [NotificationService] Notifications restored for scheduled days only');
    } catch (error) {
      console.error('❌ [NotificationService] Failed to restore notifications:', error);
    }
  }

  private static remindersAreCurrent(
    habits: Habit[],
    mappings: ScheduledNotification[],
    scheduled: Notifications.NotificationRequest[]
  ): boolean {
    const scheduledIds = new Set(scheduled.map((request) => request.identifier));
    const timedHabits = habits.filter(reminderIsPending);
    if (timedHabits.length !== mappings.length) return false;

    const knownIds = new Set<string>();
    for (const habit of timedHabits) {
      const mode = habit.notificationConfig?.mode;
      const mapping = mappings.find((item) => item.habitId === habit.id);
      const slots = reminderSlots(habit, habit.time || '');
      const ids = mapping ? mappingIds(mapping) : [];
      const expectedKey = onceSlotKey(habit) ?? slotKeyFor(slots);
      const expectedCount = onceSlotKey(habit) ? 1 : slots.length;
      if (!mapping || !mode || mapping.mode !== mode || mapping.slotKey !== expectedKey) return false;
      if (ids.length !== expectedCount || ids.some((id) => !scheduledIds.has(id))) return false;
      ids.forEach((id) => knownIds.add(id));
    }

    return scheduled.every((request) => {
      const habitId = request.content?.data?.habitId;
      if (!habitId) return true;
      return knownIds.has(request.identifier);
    });
  }

  /**
   * Request alarm permission (Android 12+)
   */
  static async requestAlarmPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return true; // iOS doesn't need special alarm permission
    }

    try {
      return await AlarmPermissionService.requestExactAlarmPermission();
    } catch (error) {
      console.error('Failed to request alarm permission:', error);
      return false;
    }
  }

  /**
   * Check all permission statuses
   */
  static async getPermissionStatuses(): Promise<{
    alarm: boolean;
    notification: boolean;
    silent: boolean;
  }> {
    return await AlarmPermissionService.getPermissionStatuses();
  }
}

export default NotificationService;

