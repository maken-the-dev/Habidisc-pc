import { Directory, File } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';
import { Habit } from '../types/habit';
import { normalizeHabit } from './habitHelpers';

const EXPORT_KIND = 'habits';

function isHabitRecord(value: unknown): value is Habit {
  if (!value || typeof value !== 'object') return false;
  const habit = value as Habit;
  return typeof habit.id === 'string'
    && habit.id.trim().length > 0
    && typeof habit.name === 'string'
    && habit.name.trim().length > 0
    && typeof habit.icon === 'string'
    && typeof habit.color === 'string';
}

export function parseHabitExport(raw: string): Habit[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('That file is not a habit backup.');
  }
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { habits?: unknown }).habits)
      ? (data as { habits: unknown[] }).habits
      : null;
  if (!list) throw new Error('That file does not contain habits.');
  const habits = list.filter(isHabitRecord).map(habit => normalizeHabit({
    ...habit,
    completions: habit.completions && typeof habit.completions === 'object' ? habit.completions : {},
    createdAt: habit.createdAt || new Date().toISOString(),
    hasSubTasks: !!habit.hasSubTasks,
    requireAllSubTasks: habit.requireAllSubTasks ?? true,
  }));
  if (habits.length === 0) throw new Error('No habits found in that file.');
  return habits;
}

function exportBody(habits: Habit[]): string {
  return JSON.stringify({
    app: 'forge',
    kind: EXPORT_KIND,
    version: 1,
    exportedAt: new Date().toISOString(),
    habits,
  }, null, 2);
}

function safeFileStem(label: string): string {
  const cleaned = label.trim().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.replace(/\.json$/i, '') || 'habits';
}

export async function exportHabitsFile(habits: Habit[], templateName?: string): Promise<string> {
  const stem = safeFileStem(templateName || 'habits');
  const name = `${stem}.json`;
  const body = exportBody(habits);

  if (Platform.OS === 'web') {
    const blob = new Blob([body], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    return name;
  }

  if (Platform.OS === 'android') {
    const permission = await StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted) throw new Error('canceled');
    const uri = await StorageAccessFramework.createFileAsync(
      permission.directoryUri,
      name.replace(/\.json$/, ''),
      'application/json'
    );
    await StorageAccessFramework.writeAsStringAsync(uri, body);
    return name;
  }

  const directory = await Directory.pickDirectoryAsync();
  const file = new File(directory, name);
  if (file.exists) file.delete();
  file.create();
  file.write(body);
  return name;
}

export type HabitBackupFile = {
  name: string;
  read: () => Promise<string>;
};

function backupName(uri: string): string {
  const decoded = decodeURIComponent(uri);
  const cut = Math.max(decoded.lastIndexOf('/'), decoded.lastIndexOf(':'));
  return decoded.slice(cut + 1) || 'habits.json';
}

function androidApi(): number {
  const version = Platform.Version;
  return typeof version === 'number' ? version : parseInt(String(version), 10) || 0;
}

function isCancel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return /cancel/i.test(message);
}

/**
 * Old Android still uses a runtime storage permission. Android 13+ ignores that
 * permission and will not show a dialog for it; the system folder picker is the grant.
 * A normal denial stays askable, so the next Import tap shows the dialog again.
 * "Don't ask again" sends the user to Settings.
 */
async function ensureImportPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const api = androidApi();
  if (api >= 33 || api < 23) return true;

  const permission = PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
  if (await PermissionsAndroid.check(permission)) return true;

  const result = await PermissionsAndroid.request(permission, {
    title: 'Allow file access',
    message: 'Habidisc needs permission to read the habit file you import.',
    buttonPositive: 'Allow',
    buttonNegative: 'Don’t allow',
  });

  if (result === PermissionsAndroid.RESULTS.GRANTED) return true;

  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    Alert.alert(
      'File access is off',
      'Import needs file access. Turn it on in Settings, then tap Import again.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => { Linking.openSettings(); } },
      ],
    );
  }
  return false;
}

async function pickImportDirectory(): Promise<string> {
  try {
    const permission = await StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted) throw new Error('canceled');
    return permission.directoryUri;
  } catch (error) {
    if (isCancel(error)) throw error;
    const directory = await Directory.pickDirectoryAsync();
    return directory.uri;
  }
}

export async function chooseHabitExportFile(): Promise<HabitBackupFile | HabitBackupFile[]> {
  if (Platform.OS === 'web') {
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.click();
    });
    if (!file) throw new Error('canceled');
    return { name: file.name || 'habits.json', read: () => file.text() };
  }

  if (Platform.OS === 'android') {
    const allowed = await ensureImportPermission();
    if (!allowed) throw new Error('canceled');
    // Android 13+ has no storage permission dialog. This folder picker is the
    // system prompt, and it opens again on every Import tap, including after a denial.
    const directoryUri = await pickImportDirectory();
    const uris = await StorageAccessFramework.readDirectoryAsync(directoryUri);
    const files = uris
      .filter(uri => /\.json$/i.test(backupName(uri)))
      .map(uri => ({
        name: backupName(uri),
        read: () => StorageAccessFramework.readAsStringAsync(uri),
      }));
    if (files.length === 0) throw new Error('No habit file in that folder.');
    return files.length === 1 ? files[0] : files;
  }

  const picked = await File.pickFileAsync(undefined, 'application/json');
  const file = Array.isArray(picked) ? picked[0] : picked;
  if (!file) throw new Error('No file selected.');
  return { name: file.name || 'habits.json', read: () => file.text() };
}
