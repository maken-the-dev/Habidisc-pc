import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeHabit } from './habitHelpers';
import { collectTodos, type HabitLibrary } from './habitTemplates';
import { supabase } from './supabase';
import { packLibraryForCloud, unpackLibraryFromCloud } from './syncTombstones';

export const PAIR_KEYS = {
  SKIPPED: 'habidisc-pair-skipped',
  TOKEN: 'habidisc-device-token',
} as const;

export const PAIR_PREFIX = 'HABIDISC:PAIR:';

export type PairingTicket = {
  code: string;
  secret: string;
  expiresAt: string;
};

export type LinkedDevice = {
  id: string;
  deviceName: string;
  lastSeen: string | null;
  createdAt: string | null;
};

type LinkedDeviceRow = {
  id?: string;
  device_name?: string | null;
  user_agent?: string | null;
  created_at?: string | null;
  last_seen?: string | null;
};

function rpcError(error: { message?: string } | null, fallback: string) {
  return new Error(error?.message || fallback);
}

function isMissingRpc(error: { message?: string; code?: string } | null | undefined) {
  if (!error) return false;
  return error.code === 'PGRST202' || /could not find the function|schema cache/i.test(error.message || '');
}

export function pairPayload(code: string) {
  return `${PAIR_PREFIX}${code.trim().toUpperCase()}`;
}

export function parsePairPayload(value: string): string | null {
  const raw = value.trim().toUpperCase();
  if (raw.startsWith(PAIR_PREFIX)) {
    const code = raw.slice(PAIR_PREFIX.length).replace(/[^A-Z0-9]/g, '');
    return code.length >= 6 ? code : null;
  }
  const code = raw.replace(/[^A-Z0-9]/g, '');
  return code.length >= 6 && code.length <= 12 ? code : null;
}

export async function getDeviceToken(): Promise<string | null> {
  return AsyncStorage.getItem(PAIR_KEYS.TOKEN);
}

export async function setDeviceToken(token: string | null) {
  if (!token) {
    await AsyncStorage.removeItem(PAIR_KEYS.TOKEN);
    return;
  }
  await AsyncStorage.setItem(PAIR_KEYS.TOKEN, token);
}

export async function getPairSkipped(): Promise<boolean> {
  return (await AsyncStorage.getItem(PAIR_KEYS.SKIPPED)) === 'true';
}

export async function setPairSkipped(skipped: boolean) {
  if (skipped) await AsyncStorage.setItem(PAIR_KEYS.SKIPPED, 'true');
  else await AsyncStorage.removeItem(PAIR_KEYS.SKIPPED);
}

export async function createPairing(): Promise<PairingTicket> {
  if (!supabase) throw new Error('Cloud is not configured');
  const { data, error } = await supabase.rpc('create_device_pairing');
  if (error) throw rpcError(error, 'Could not create a link code');
  const row = data as { code?: string; secret?: string; expires_at?: string } | null;
  if (!row?.code || !row.secret) throw new Error('Could not create a link code');
  return { code: row.code, secret: row.secret, expiresAt: row.expires_at || new Date(Date.now() + 180000).toISOString() };
}

export function browserUserAgent() {
  if (typeof navigator === 'undefined') return '';
  return navigator.userAgent || '';
}

export function summarizeUserAgent(userAgent?: string | null) {
  const ua = userAgent || '';
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';
  let system = 'computer';
  if (/Windows/.test(ua)) system = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) system = 'Mac';
  else if (/Android/.test(ua)) system = 'Android';
  else if (/iPhone|iPad|iPod/.test(ua)) system = 'iPhone';
  else if (/Linux/.test(ua)) system = 'Linux';
  if (!ua) return 'Computer';
  return `${browser} on ${system}`;
}

export function browserDeviceName() {
  return summarizeUserAgent(browserUserAgent());
}

export function formatLastActive(iso?: string | null) {
  if (!iso) return 'Unknown';
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return 'Unknown';
  const delta = Math.max(0, Date.now() - then);
  const minutes = Math.floor(delta / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(then).toLocaleDateString();
}

function parseRpcJson(data: unknown) {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return data;
    }
  }
  return data;
}

function deviceFromRow(row: LinkedDeviceRow | null | undefined): LinkedDevice | null {
  if (!row?.id) return null;
  const named = row.device_name?.trim();
  return {
    id: row.id,
    deviceName: named || summarizeUserAgent(row.user_agent),
    lastSeen: row.last_seen ?? row.created_at ?? null,
    createdAt: row.created_at ?? null,
  };
}

export async function claimPairing(
  code: string,
  secret: string,
  meta?: { deviceName?: string; userAgent?: string }
): Promise<{ status: 'pending' | 'linked'; token?: string }> {
  if (!supabase) throw new Error('Cloud is not configured');
  let { data, error } = await supabase.rpc('claim_device_pairing', {
    p_code: code,
    p_secret: secret,
    p_device_name: meta?.deviceName ?? browserDeviceName(),
    p_user_agent: meta?.userAgent ?? browserUserAgent(),
  });
  if (error && /could not find|schema cache|p_device_name/i.test(error.message || '')) {
    ({ data, error } = await supabase.rpc('claim_device_pairing', { p_code: code, p_secret: secret }));
  }
  if (error) throw rpcError(error, 'Could not check the link');
  const row = parseRpcJson(data) as { status?: string; token?: string } | null;
  if (row?.status === 'linked' && row.token) return { status: 'linked', token: row.token };
  return { status: 'pending' };
}

export async function ensurePhoneSession() {
  if (!supabase) throw new Error('Cloud is not configured');
  const current = await supabase.auth.getSession();
  if (current.data.session) return current.data.session;
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw rpcError(error, 'Could not start a phone session');
  if (!data.session) throw new Error('Could not start a phone session');
  return data.session;
}

export async function approvePairing(code: string) {
  if (!supabase) throw new Error('Cloud is not configured');
  await ensurePhoneSession();
  const { error } = await supabase.rpc('approve_device_pairing', { p_code: code });
  if (error) throw rpcError(error, 'Could not link that code');
}

function libraryFromRemote(payload: {
  active_id?: string;
  color_scheme?: string | null;
  templates?: HabitLibrary['templates'];
  todos?: HabitLibrary['todos'];
} | null): HabitLibrary | null {
  if (!payload) return null;
  const templates = Array.isArray(payload.templates) ? payload.templates : [];
  if (!templates.length && !(payload.todos?.length)) return null;
  return unpackLibraryFromCloud({
    activeId: payload.active_id || templates[0]?.id || 'main',
    colorScheme: payload.color_scheme ?? undefined,
    templates: (templates.length ? templates : [{ id: payload.active_id || 'main', name: 'My habits', habits: [] }]).map((template) => ({
      ...template,
      habits: (template.habits ?? []).map(normalizeHabit),
    })),
    todos: Array.isArray(payload.todos) ? payload.todos.map(normalizeHabit) : [],
  });
}

export async function pullDeviceLibrary(token: string): Promise<HabitLibrary | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('device_pull_library', { p_token: token });
  if (error) throw rpcError(error, 'Could not load the linked library');
  const payload = typeof data === 'string' ? JSON.parse(data) : data;
  return libraryFromRemote(payload as Parameters<typeof libraryFromRemote>[0]);
}

export async function pushDeviceLibrary(token: string, library: HabitLibrary): Promise<void> {
  if (!supabase) return;
  const packed = packLibraryForCloud(library);
  const { error } = await supabase.rpc('device_push_library', {
    p_token: token,
    p_library: {
      activeId: packed.activeId,
      colorScheme: packed.colorScheme ?? null,
      templates: packed.templates,
      todos: collectTodos(packed),
    },
  });
  if (error) throw rpcError(error, 'Could not save the linked library');
}

export async function listLinkedDevices(): Promise<LinkedDevice[]> {
  if (!supabase) return [];
  await ensurePhoneSession();
  const { data, error } = await supabase.rpc('list_linked_devices');
  if (error && isMissingRpc(error)) return [];
  if (error) throw rpcError(error, 'Could not load linked devices');
  const rows = parseRpcJson(data);
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => deviceFromRow(row as LinkedDeviceRow)).filter((row): row is LinkedDevice => Boolean(row));
}

export async function revokeLinkedDevice(id: string): Promise<void> {
  if (!supabase) throw new Error('Cloud is not configured');
  await ensurePhoneSession();
  const { error } = await supabase.rpc('revoke_linked_device', { p_id: id });
  if (error) throw rpcError(error, 'Could not log out that device');
}

export async function getDeviceSessionInfo(token: string): Promise<LinkedDevice | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('device_session_info', { p_token: token });
  if (error && isMissingRpc(error)) return null;
  if (error) throw rpcError(error, 'Could not load this computer');
  return deviceFromRow(parseRpcJson(data) as LinkedDeviceRow);
}

export async function touchLinkedDevice(token: string): Promise<LinkedDevice | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('touch_linked_device', {
    p_token: token,
    p_device_name: browserDeviceName(),
    p_user_agent: browserUserAgent(),
  });
  if (error && isMissingRpc(error)) return null;
  if (error) throw rpcError(error, 'Could not update this computer');
  return deviceFromRow(parseRpcJson(data) as LinkedDeviceRow);
}

export async function logoutThisDevice(): Promise<void> {
  const token = await getDeviceToken();
  if (token && supabase) {
    const { error } = await supabase.rpc('revoke_device_session', { p_token: token });
    if (error && !/unknown device|could not find|schema cache/i.test(error.message || '')) {
      throw rpcError(error, 'Could not log out this computer');
    }
  }
  await setDeviceToken(null);
  await setPairSkipped(true);
}
