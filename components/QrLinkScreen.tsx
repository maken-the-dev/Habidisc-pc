import { Fraunces_600SemiBold, useFonts } from '@expo-google-fonts/fraunces';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { THEMES } from '../constants/themes';
import { claimPairing, createPairing, pairPayload, setDeviceToken, type PairingTicket } from '../utils/devicePair';
import { QrMark } from './QrMark';

const theme = THEMES.grove;

function remainingLabel(expiresAt: string) {
  const ms = Math.max(0, Date.parse(expiresAt) - Date.now());
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function QrLinkScreen({
  onSkip,
  onLinked,
  skipLabel = 'Skip',
}: {
  onSkip: () => void;
  onLinked: () => void;
  skipLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  const [fontsLoaded] = useFonts({ Fraunces_600SemiBold });
  const [ticket, setTicket] = useState<PairingTicket | null>(null);
  const [status, setStatus] = useState('Preparing a code');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const linking = useRef(false);
  const claiming = useRef(false);
  const refreshing = useRef(false);

  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    linking.current = false;
    setError(null);
    setStatus('Preparing a code');
    try {
      const next = await createPairing();
      setTicket(next);
      setStatus('Waiting for your phone');
    } catch (err) {
      setTicket(null);
      setError('Could not create a code');
      setStatus('Code unavailable');
    } finally {
      refreshing.current = false;
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!ticket) return;
    if (Date.parse(ticket.expiresAt) <= now) {
      refresh().catch(() => {});
    }
  }, [ticket, now, refresh]);

  useEffect(() => {
    if (!ticket) return;
    let cancelled = false;
    const check = () => {
      if (cancelled || linking.current || claiming.current) return;
      claiming.current = true;
      claimPairing(ticket.code, ticket.secret)
        .then(async (result) => {
          if (cancelled || linking.current) return;
          if (result.status !== 'linked' || !result.token) return;
          linking.current = true;
          setStatus('Linked');
          await setDeviceToken(result.token);
          onLinked();
        })
        .catch((err) => {
          if (cancelled || linking.current) return;
          const message = err instanceof Error ? err.message : '';
          if (/expired/i.test(message)) {
            refresh().catch(() => {});
          }
        })
        .finally(() => {
          claiming.current = false;
        });
    };
    check();
    const poll = setInterval(check, 1500);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [ticket, onLinked, refresh]);

  const expired = ticket ? Date.parse(ticket.expiresAt) <= now : false;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 }]}>
      <StatusBar barStyle="dark-content" backgroundColor={theme.colors.bg} />
      <Text style={styles.brand}>Habidisc</Text>

      <View style={styles.center}>
        <Text style={[styles.title, fontsLoaded ? styles.titleFont : null]}>Link this computer</Text>
        <Text style={styles.lead}>Scan with Habidisc on your phone.</Text>

        <View style={styles.qrWrap}>
          {ticket && !expired ? (
            <QrMark value={pairPayload(ticket.code)} size={228} color={theme.colors.text} background={theme.colors.surface} />
          ) : error ? (
            <View style={styles.qrWait} />
          ) : (
            <View style={styles.qrWait}>
              <ActivityIndicator color={theme.colors.primary} />
            </View>
          )}
        </View>

        {ticket?.code ? <Text style={styles.code}>{ticket.code}</Text> : <View style={styles.codeSpacer} />}
        <Text style={styles.status}>
          {error ?? (ticket && !expired ? `${status}  ·  ${remainingLabel(ticket.expiresAt)}` : status)}
        </Text>
        {error ? (
          <TouchableOpacity onPress={() => refresh().catch(() => {})} activeOpacity={0.7}>
            <Text style={styles.retry}>Try again</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <TouchableOpacity onPress={onSkip} activeOpacity={0.7} accessibilityLabel={skipLabel} style={styles.skip}>
        <Text style={styles.skipText}>{skipLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    paddingHorizontal: 28,
    ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null),
  },
  brand: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: theme.colors.text,
    fontSize: 32,
    fontWeight: '600',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  titleFont: {
    fontFamily: 'Fraunces_600SemiBold',
  },
  lead: {
    marginTop: 10,
    color: theme.colors.textMuted,
    fontSize: 16,
    textAlign: 'center',
  },
  qrWrap: {
    marginTop: 36,
    padding: 18,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  qrWait: {
    width: 228,
    height: 228,
    alignItems: 'center',
    justifyContent: 'center',
  },
  code: {
    marginTop: 22,
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 4,
  },
  codeSpacer: {
    marginTop: 22,
    height: 28,
  },
  status: {
    marginTop: 10,
    color: theme.colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  retry: {
    marginTop: 12,
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  skip: {
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  skipText: {
    color: theme.colors.textMuted,
    fontSize: 15,
    fontWeight: '600',
  },
});
