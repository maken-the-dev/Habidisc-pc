import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_ICON } from '../constants/brand';
import { THEMES } from '../constants/themes';
import { claimPairing, createPairing, pairPayload, setDeviceToken, type PairingTicket } from '../utils/devicePair';
import { QrMark } from './QrMark';

const theme = THEMES.grove;
const HELP_URL = 'https://maken.dev/projects/habidisc';
const PAGE_BG = '#F0F2F0';
const CARD_BG = '#FFFFFF';
const CARD_BORDER = '#E4E7E4';
const INK = '#1F2A24';
const MUTED = '#66756C';
const LINK = '#2D6A4F';

const STEPS = [
  'Open Habidisc on your phone',
  'Open Settings',
  'Tap Link a computer',
  'Point your phone at this screen to scan the QR code',
];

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
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const qrSize = wide ? 248 : Math.min(228, Math.max(180, width - 96));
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
    } catch {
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
  const skipText = skipLabel === 'Close' ? 'Close' : 'Continue without linking';

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="dark-content" backgroundColor={PAGE_BG} />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingHorizontal: wide ? 32 : 16, paddingVertical: wide ? 48 : 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.card, wide ? styles.cardWide : styles.cardNarrow]}>
          <View style={[styles.copy, wide ? styles.copyWide : null]}>
            <View style={styles.brandRow}>
              <View style={styles.logoWrap}>
                <Image source={APP_ICON} style={styles.logo} accessibilityLabel="Habidisc" />
              </View>
              <Text style={styles.brandName}>Habidisc</Text>
            </View>
            <Text style={styles.title}>Use Habidisc on this computer</Text>
            <Text style={styles.lead}>
              Keep the same habits and to-dos as Habidisc on your phone.
            </Text>

            <View style={styles.steps}>
              {STEPS.map((step, index) => (
                <View key={step} style={styles.stepRow}>
                  <Text style={styles.stepNum}>{index + 1}.</Text>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              onPress={() => Linking.openURL(HELP_URL).catch(() => {})}
              activeOpacity={0.7}
              accessibilityRole="link"
              accessibilityLabel="Need help getting started?"
              style={styles.helpRow}
            >
              <Text style={styles.helpText}>Need help getting started?</Text>
              <Ionicons name="open-outline" size={14} color={LINK} />
            </TouchableOpacity>

            <View style={styles.skipWrap}>
              <TouchableOpacity
                onPress={onSkip}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={skipLabel}
                style={styles.skip}
              >
                <Text style={styles.skipText}>{skipText}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.qrCol, wide ? styles.qrColWide : styles.qrColNarrow]}>
            <View style={[styles.qrBox, { width: qrSize, height: qrSize }]}>
              {ticket && !expired ? (
                <QrMark value={pairPayload(ticket.code)} size={qrSize} color={INK} background={CARD_BG} />
              ) : error ? (
                <View style={styles.qrWait} />
              ) : (
                <View style={styles.qrWait}>
                  <ActivityIndicator color={theme.colors.primary} />
                </View>
              )}
            </View>
            {ticket?.code ? (
              <Text style={styles.code} accessibilityLabel={`Link code ${ticket.code}`}>
                {ticket.code}
              </Text>
            ) : (
              <View style={styles.codeSpacer} />
            )}
            <Text style={styles.status}>
              {error ?? (ticket && !expired ? `${status}  ·  ${remainingLabel(ticket.expiresAt)}` : status)}
            </Text>
            {error ? (
              <TouchableOpacity onPress={() => refresh().catch(() => {})} activeOpacity={0.7}>
                <Text style={styles.retry}>Try again</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.codeHint}>Or type this code on your phone</Text>
            )}
          </View>
        </View>

        <View style={styles.footer}>
          <Ionicons name="lock-closed-outline" size={13} color={MUTED} />
          <Text style={styles.footerText}>Habits stay on this computer until you link a phone or sign in.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PAGE_BG,
    ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null),
  },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 920,
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 12,
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 1px 3px rgba(31, 42, 36, 0.06)' } as object)
      : {
          shadowColor: '#1F2A24',
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 1 },
          elevation: 1,
        }),
  },
  cardWide: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 52,
    gap: 36,
  },
  cardNarrow: {
    paddingVertical: 28,
    paddingHorizontal: 22,
  },
  copy: {
    flex: 1,
  },
  copyWide: {
    paddingRight: 8,
    minWidth: 280,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  logoWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  logo: {
    width: 62,
    height: 62,
    marginLeft: -11,
    marginTop: -11,
  },
  brandName: {
    color: INK,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  title: {
    color: INK,
    fontSize: 28,
    fontWeight: '500',
    letterSpacing: -0.4,
    lineHeight: 34,
  },
  lead: {
    marginTop: 10,
    color: MUTED,
    fontSize: 14,
    lineHeight: 20,
  },
  steps: {
    marginTop: 28,
    gap: 14,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  stepNum: {
    width: 18,
    color: INK,
    fontSize: 15,
    lineHeight: 22,
  },
  stepText: {
    flex: 1,
    color: INK,
    fontSize: 15,
    lineHeight: 22,
  },
  helpRow: {
    marginTop: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  helpText: {
    color: LINK,
    fontSize: 14,
    fontWeight: '500',
  },
  skipWrap: {
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: CARD_BORDER,
    alignSelf: 'stretch',
  },
  skip: {
    alignSelf: 'flex-start',
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C9D4CC',
    backgroundColor: '#F7F8F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    color: INK,
    fontSize: 14,
    fontWeight: '600',
  },
  qrCol: {
    alignItems: 'center',
  },
  qrColWide: {
    width: 280,
  },
  qrColNarrow: {
    marginTop: 28,
  },
  qrBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CARD_BG,
  },
  qrWait: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  code: {
    marginTop: 16,
    color: INK,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 3,
  },
  codeSpacer: {
    marginTop: 16,
    height: 24,
  },
  status: {
    marginTop: 8,
    color: MUTED,
    fontSize: 13,
    textAlign: 'center',
  },
  codeHint: {
    marginTop: 6,
    color: MUTED,
    fontSize: 12,
    textAlign: 'center',
  },
  retry: {
    marginTop: 10,
    color: LINK,
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  footerText: {
    color: MUTED,
    fontSize: 13,
    textAlign: 'center',
  },
});
