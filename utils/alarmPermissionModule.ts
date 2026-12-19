import * as Notifications from 'expo-notifications';
import { NativeModules, Platform, Alert } from 'react-native';

interface AlarmPermissionModuleInterface {
  canScheduleExactAlarms(): Promise<boolean>;
  requestExactAlarmPermission(): Promise<boolean>;
  hasNotificationPermission(): Promise<boolean>;
  requestNotificationPermission(): Promise<boolean>;
  getPermissionStatuses(): Promise<{
    alarm: boolean;
    notification: boolean;
    silent: boolean;
  }>;
  scheduleAlarm(
    alarmId: string,
    hour: number,
    minute: number,
    label: string | null,
    category: string | null
  ): Promise<boolean>;
  cancelAlarm(alarmId: string): Promise<boolean>;
  stopAlarm(): Promise<boolean>;
}

// Get the native module
const { AlarmPermissionModule } = NativeModules;

/**
 * Wrapper for native alarm and reminder permission module
 * Handles permission requests for:
 * - Alarm mode: Requires SCHEDULE_EXACT_ALARM permission
 * - Notification mode: Requires POST_NOTIFICATIONS permission (reminder)
 * - Silent mode: No special permission needed
 */
class AlarmPermissionService {
  /**
   * Check if exact alarm permission is granted
   */
  static async canScheduleExactAlarms(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return true; // iOS doesn't need this
    }

    if (!AlarmPermissionModule) {
      return false;
    }

    try {
      return await AlarmPermissionModule.canScheduleExactAlarms();
    } catch (error) {
      console.error('Error checking alarm permission:', error);
      return false;
    }
  }

  /**
   * Request exact alarm permission
   * Opens system settings on Android 12+
   */
  static async requestExactAlarmPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return true; // iOS doesn't need this
    }

    if (!AlarmPermissionModule) {
      return false;
    }

    try {
      const granted = await AlarmPermissionModule.requestExactAlarmPermission();
      
      if (!granted) {
        // Show alert to user explaining they need to enable it in settings
        Alert.alert(
          'Alarm Permission Required',
          'To set alarms for your habits:\n\n1. Find "Alarms & reminders" in the settings page\n2. Toggle it ON to allow this app to set alarms\n\nThis ensures your habit alarms ring at the exact time, even when the device is in power-saving mode.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open Settings',
              onPress: () => AlarmPermissionModule.requestExactAlarmPermission(),
            },
          ]
        );
      }
      
      return granted;
      } catch (error) {
      console.error('Error requesting alarm permission:', error);
      return false;
    }
  }

  /**
   * Schedule an alarm
   */
  static async scheduleAlarm(
    alarmId: string,
    hour: number,
    minute: number,
    label: string,
    category?: string
  ): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return false; // iOS not implemented yet
    }

    if (!AlarmPermissionModule) {
      return false;
    }

    try {
      // Check permission first
      const hasPermission = await this.canScheduleExactAlarms();
      if (!hasPermission) {
        await this.requestExactAlarmPermission();
        return false;
      }

      return await AlarmPermissionModule.scheduleAlarm(
        alarmId,
        hour,
        minute,
        label || null,
        category || null
      );
    } catch (error) {
      console.error('Error scheduling alarm:', error);
      return false;
    }
  }

  /**
   * Cancel an alarm
   */
  static async cancelAlarm(alarmId: string): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return false;
    }

    if (!AlarmPermissionModule) {
      return false;
    }

    try {
      return await AlarmPermissionModule.cancelAlarm(alarmId);
    } catch (error) {
      console.error('Error canceling alarm:', error);
      return false;
    }
  }

  /**
   * Stop currently ringing alarm
   */
  static async stopAlarm(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return false;
    }

    if (!AlarmPermissionModule) {
      return false;
    }

    try {
      return await AlarmPermissionModule.stopAlarm();
    } catch (error) {
      console.error('Error stopping alarm:', error);
      return false;
    }
  }

  /**
   * Check if notification permission is granted (for reminders)
   */
  static async hasNotificationPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return true; // iOS handled by expo-notifications
    }

    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status === 'granted') return true;
    } catch {
      // Fall through to the native check.
    }

    if (!AlarmPermissionModule) return false;

    try {
      return await AlarmPermissionModule.hasNotificationPermission();
    } catch (error) {
      console.error('Error checking notification permission:', error);
      return false;
    }
  }

  /**
   * Request notification permission (for reminders)
   */
  static async requestNotificationPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return true; // iOS handled by expo-notifications
    }

    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status === 'granted') return true;
      const next = await Notifications.requestPermissionsAsync();
      if (next.status === 'granted') return true;
    } catch {
      // Fall through to the native request.
    }

    if (!AlarmPermissionModule) return false;

    try {
      return await AlarmPermissionModule.requestNotificationPermission();
    } catch (error) {
      console.error('Error requesting notification permission:', error);
      return false;
    }
  }

  /**
   * Get all permission statuses
   */
  static async getPermissionStatuses(): Promise<{
    alarm: boolean;
    notification: boolean;
    silent: boolean;
  }> {
    if (Platform.OS !== 'android') {
      return {
        alarm: true,
        notification: true,
        silent: true,
      };
    }

    if (!AlarmPermissionModule) {
      const notification = await this.hasNotificationPermission();
      return {
        alarm: false,
        notification,
        silent: true,
      };
    }

    try {
      return await AlarmPermissionModule.getPermissionStatuses();
    } catch (error) {
      console.error('Error getting permission statuses:', error);
      return {
        alarm: false,
        notification: false,
        silent: true,
      };
    }
  }

  /**
   * Open Android alarm settings
   */
  private static openAlarmSettings() {
    if (Platform.OS !== 'android') return;
    // Intentionally no-op: we never want to force-open App Info.
  }

  /**
   * Request permission based on notification mode
   * @param mode - 'alarm' | 'notification' | 'silent' | 'none'
   */
  static async requestPermissionForMode(
    mode: 'alarm' | 'notification' | 'silent' | 'none'
  ): Promise<boolean> {
    if (mode === 'none') {
      return true; // No permission needed
    }

    if (mode === 'silent') {
      return true; // Silent reminders don't need special permission
    }

    if (mode === 'alarm') {
      const hasPermission = await this.canScheduleExactAlarms();
      if (!hasPermission) {
        return await this.requestExactAlarmPermission();
      }
      return true;
    }

    if (mode === 'notification') {
      const hasPermission = await this.hasNotificationPermission();
      if (!hasPermission) {
        return await this.requestNotificationPermission();
      }
      return true;
    }

    return false;
  }
}

export default AlarmPermissionService;

