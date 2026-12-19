import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useAppTheme } from '../contexts/ThemeContext';
import { supabase, supabaseConfigured } from '../utils/supabase';

WebBrowser.maybeCompleteAuthSession();

export function AccountLoginForm({
  onSignedIn,
  onSkip,
  compact = false,
}: {
  onSignedIn?: () => void;
  onSkip?: () => void;
  compact?: boolean;
}) {
  const { theme } = useAppTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSessionEmail(data.session?.user.email ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionEmail(session?.user.email ?? null);
      if (session) onSignedIn?.();
    });
    return () => data.subscription.unsubscribe();
  }, [onSignedIn]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  if (sessionEmail) {
    return (
      <View style={styles.wrap}>
        <Text style={[styles.muted, { color: theme.colors.textMuted }]}>Signed in as {sessionEmail}</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {!supabaseConfigured ? (
        <Text style={[styles.muted, { color: theme.colors.textMuted }]}>
          Account sync is not configured yet. You can skip and sign in later from Settings.
        </Text>
      ) : (
        <>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Email"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Password"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.colors.primary }]}
            disabled={busy}
            onPress={() => run(async () => {
              if (!supabase) throw new Error('Supabase is not configured yet.');
              const action = mode === 'in'
                ? supabase.auth.signInWithPassword({ email: email.trim(), password })
                : supabase.auth.signUp({ email: email.trim(), password });
              const { error: authError } = await action;
              if (authError) throw authError;
            })}
          >
            {busy ? <ActivityIndicator color="#fff" /> : (
              <Text style={styles.buttonText}>{mode === 'in' ? 'Sign in' : 'Create account'}</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.colors.primarySoft }]}
            disabled={busy}
            onPress={() => run(async () => {
              if (!supabase) throw new Error('Supabase is not configured yet.');
              if (Platform.OS === 'web') {
                const { error: authError } = await supabase.auth.signInWithOAuth({
                  provider: 'google',
                  options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
                });
                if (authError) throw authError;
                return;
              }
              const redirectTo = Linking.createURL('login-callback');
              const { data, error: authError } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo, skipBrowserRedirect: true },
              });
              if (authError) throw authError;
              if (!data.url) throw new Error('Google sign-in did not start.');
              const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
              if (result.type !== 'success' || !result.url) return;
              const parsed = Linking.parse(result.url);
              const code = typeof parsed.queryParams?.code === 'string' ? parsed.queryParams.code : null;
              if (code) {
                const exchanged = await supabase.auth.exchangeCodeForSession(code);
                if (exchanged.error) throw exchanged.error;
              }
            })}
          >
            <Text style={{ color: theme.colors.text, fontWeight: '700' }}>Continue with Google</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMode(mode === 'in' ? 'up' : 'in')}>
            <Text style={[styles.switch, { color: theme.colors.primary }]}>
              {mode === 'in' ? 'Need an account?' : 'Have an account?'}
            </Text>
          </TouchableOpacity>
        </>
      )}
      {onSkip ? (
        <TouchableOpacity onPress={onSkip} style={compact ? undefined : { marginTop: 4 }}>
          <Text style={[styles.switch, { color: theme.colors.textMuted }]}>Skip for now</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', gap: 8, maxWidth: 400, alignSelf: 'center' },
  muted: { fontSize: 14, textAlign: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  button: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: '#b42318', fontSize: 13, textAlign: 'center' },
  switch: { textAlign: 'center', fontWeight: '600', marginTop: 4 },
});
