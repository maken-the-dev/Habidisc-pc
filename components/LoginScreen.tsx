import { APP_ICON } from '../constants/brand';
import React, { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { supabase, supabaseConfigured } from '../utils/supabase';

export function LoginScreen({ onSkip }: { onSkip?: () => void }) {
  const { theme } = useAppTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  return (
    <View style={[styles.wrap, { backgroundColor: theme.colors.bg }]}>
      <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <View style={styles.brand}>
          <Image source={APP_ICON} style={styles.icon} />
          <Text style={[styles.title, { color: theme.colors.text }]}>Habidisc</Text>
        </View>
        <Text style={[styles.muted, { color: theme.colors.textMuted }]}>
          Sign in to keep habits on phone and PC.
        </Text>
        {!supabaseConfigured ? (
          <Text style={[styles.muted, { color: theme.colors.textMuted }]}>
            Add the Supabase URL and anon key to `.env` to enable accounts.
          </Text>
        ) : null}
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Email"
          placeholderTextColor={theme.colors.textMuted}
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Password"
          placeholderTextColor={theme.colors.textMuted}
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity
          style={[styles.button, { backgroundColor: theme.colors.primary }]}
          disabled={busy || !supabaseConfigured}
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
          disabled={busy || !supabaseConfigured}
          onPress={() => run(async () => {
            if (!supabase) throw new Error('Supabase is not configured yet.');
            const { error: authError } = await supabase.auth.signInWithOAuth({
              provider: 'google',
              options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
            });
            if (authError) throw authError;
          })}
        >
          <Text style={{ color: theme.colors.text, fontWeight: '700' }}>Continue with Google</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setMode(mode === 'in' ? 'up' : 'in')}>
          <Text style={[styles.switch, { color: theme.colors.primary }]}>
            {mode === 'in' ? 'Need an account?' : 'Have an account?'}
          </Text>
        </TouchableOpacity>
        {onSkip ? (
          <TouchableOpacity onPress={onSkip}>
            <Text style={[styles.switch, { color: theme.colors.textMuted }]}>Skip for now</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 420, borderWidth: 1, borderRadius: 24, padding: 24, gap: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  icon: { width: 40, height: 40, borderRadius: 10 },
  title: { fontSize: 28, fontWeight: '700' },
  muted: { fontSize: 14, marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  button: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: '#b42318', fontSize: 13 },
  switch: { textAlign: 'center', fontWeight: '600', marginTop: 4 },
});
