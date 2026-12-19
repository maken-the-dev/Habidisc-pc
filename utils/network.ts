import { Platform } from 'react-native';

export async function hasInternet(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return typeof navigator === 'undefined' ? true : navigator.onLine;
  }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  if (!url) return true;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 5000);
  try {
    const response = await fetch(`${url}/auth/v1/health`, {
      method: 'GET',
      signal: controller?.signal,
    });
    return response.status > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function isNetworkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /network|fetch|offline|internet|Failed to fetch|Network request failed/i.test(message);
}
