import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export const supabaseConfigured = Boolean(url && anon);

function shouldDetectSessionInUrl() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (!/Android/i.test(window.navigator.userAgent || '')) return true;
  const haystack = `${window.location.search}${window.location.hash}`;
  return !/(?:^|[?#&])(code|access_token)=/.test(haystack);
}

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url, anon, {
      auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: shouldDetectSessionInUrl(),
      },
    })
  : null;
