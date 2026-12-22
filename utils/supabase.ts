import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const FALLBACK_SUPABASE_URL = 'https://yyjoxyiyvpyfrghrcvag.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY = 'sb_publishable_QNDTMdw8g7EYPH4QoYe7Mg_MbE2i-mP';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || FALLBACK_SUPABASE_URL;
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || FALLBACK_SUPABASE_ANON_KEY;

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
