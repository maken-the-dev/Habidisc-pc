import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useAppTheme } from '../contexts/ThemeContext';
import { supabase, supabaseConfigured } from '../utils/supabase';

WebBrowser.maybeCompleteAuthSession();

export function AccountSyncCard() {
  const { theme } = useAppTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSessionEmail(data.session?.user.email ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionEmail(session?.user.email ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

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
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>Account sync</Text>
      {!supabaseConfigured ? (
        <Text style={[styles.muted, { color: theme.colors.textMuted }]}>
          Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to sync with the web app.
        </Text>
      ) : sessionEmail ? (
        <>
          <Text style={[styles.muted, { color: theme.colors.textMuted }]}>Signed in as {sessionEmail}</Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.colors.primarySoft }]}
            onPress={() => run(async () => { await supabase?.auth.signOut(); })}
          >
            <Text style={{ color: theme.colors.text, fontWeight: '600' }}>Sign out</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={[styles.muted, { color: theme.colors.textMuted }]}>
            Sign in to keep habits on this phone and habidisc.tool.maken.dev.
          </Text>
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
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.colors.primary, flex: 1 }]}
              onPress={() => run(async () => {
                const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
                if (error) throw error;
              })}
            >
              <Text style={styles.buttonText}>Sign in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.colors.primarySoft, flex: 1 }]}
              onPress={() => run(async () => {
                const { error } = await supabase!.auth.signUp({ email: email.trim(), password });
                if (error) throw error;
              })}
            >
              <Text style={{ color: theme.colors.text, fontWeight: '600' }}>Create</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.colors.surfaceAlt }]}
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
            <Text style={{ color: theme.colors.text, fontWeight: '600' }}>Continue with Google</Text>
          </TouchableOpacity>
        </>
      )}
      {busy && <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 8 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 16 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  muted: { fontSize: 14, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  button: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
});
