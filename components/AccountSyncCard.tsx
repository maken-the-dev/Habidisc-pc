import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useAppTheme } from '../contexts/ThemeContext';
import { supabase, supabaseConfigured } from '../utils/supabase';
import { SettingsGroup } from './SettingsChrome';

WebBrowser.maybeCompleteAuthSession();

export function AccountSyncCard({
  onSessionChange,
}: {
  onSessionChange?: (email: string | null) => void;
}) {
  const { theme } = useAppTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      const next = data.session?.user.email ?? null;
      setSessionEmail(next);
      onSessionChange?.(next);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.email ?? null;
      setSessionEmail(next);
      onSessionChange?.(next);
    });
    return () => data.subscription.unsubscribe();
  }, [onSessionChange]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      Alert.alert('Account', error instanceof Error ? error.message : 'Could not update account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <SettingsGroup title="Account">
        {!supabaseConfigured ? (
          <Text style={[styles.muted, { color: theme.colors.textMuted }]}>
            Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to sync with the phone app.
          </Text>
        ) : sessionEmail ? (
          <View style={styles.signedInRow}>
            <Ionicons name="mail-outline" size={16} color={theme.colors.textMuted} />
            <Text style={[styles.signedInEmail, { color: theme.colors.text }]} numberOfLines={1}>
              {sessionEmail}
            </Text>
          </View>
        ) : (
          <View style={styles.block}>
            <View style={[styles.field, { borderBottomColor: theme.colors.border }]}>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="Email"
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.input, { color: theme.colors.text }]}
              />
            </View>
            <View style={[styles.field, { borderBottomColor: theme.colors.border }]}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="Password"
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.input, { color: theme.colors.text }]}
              />
            </View>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: theme.colors.primary }]}
              onPress={() => run(async () => {
                const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
                if (error) throw error;
              })}
            >
              <Text style={styles.buttonText}>Sign in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => run(async () => {
                const { error } = await supabase!.auth.signUp({ email: email.trim(), password });
                if (error) throw error;
              })}
            >
              <Text style={{ color: theme.colors.text, fontWeight: '500', fontSize: 14 }}>Create account</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.googleButton, { borderColor: theme.colors.border }]}
              onPress={() => run(async () => {
                if (Platform.OS === 'web') {
                  const { error } = await supabase!.auth.signInWithOAuth({
                    provider: 'google',
                    options: { redirectTo: window.location.origin },
                  });
                  if (error) throw error;
                  return;
                }
                const redirectTo = Linking.createURL('login-callback');
                const { data, error } = await supabase!.auth.signInWithOAuth({
                  provider: 'google',
                  options: { redirectTo, skipBrowserRedirect: true },
                });
                if (error) throw error;
                if (!data.url) throw new Error('Google sign-in did not start.');
                const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
                if (result.type !== 'success' || !result.url) return;
                const parsed = Linking.parse(result.url);
                const code = typeof parsed.queryParams?.code === 'string' ? parsed.queryParams.code : null;
                if (code) {
                  const exchanged = await supabase!.auth.exchangeCodeForSession(code);
                  if (exchanged.error) throw exchanged.error;
                }
              })}
            >
              <Ionicons name="logo-google" size={16} color={theme.colors.text} />
              <Text style={{ color: theme.colors.text, fontWeight: '500', fontSize: 14 }}>Continue with Google</Text>
            </TouchableOpacity>
          </View>
        )}
        {busy ? <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 8 }} /> : null}
      </SettingsGroup>

      {sessionEmail ? (
        <TouchableOpacity
          style={styles.signOut}
          onPress={() => run(async () => { await supabase?.auth.signOut(); })}
        >
          <Text style={[styles.signOutText, { color: theme.colors.trendDown ?? '#9F1239' }]}>Sign out</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    paddingTop: 8,
    gap: 8,
  },
  muted: {
    fontSize: 13,
    lineHeight: 18,
    paddingTop: 10,
  },
  field: {
    minHeight: 40,
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  input: {
    fontSize: 14,
    paddingVertical: 8,
  },
  primaryButton: {
    minHeight: 36,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  secondaryButton: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleButton: {
    minHeight: 36,
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signedInRow: {
    minHeight: 40,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  signedInEmail: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  signOut: {
    minHeight: 36,
    justifyContent: 'center',
    marginBottom: 12,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
