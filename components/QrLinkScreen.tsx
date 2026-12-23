import { Ionicons } from '@expo/vector-icons';
import { Fraunces_600SemiBold, Fraunces_600SemiBold_Italic } from '@expo-google-fonts/fraunces';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { Lora_400Regular_Italic } from '@expo-google-fonts/lora';
import { useFonts } from 'expo-font';
import React from 'react';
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
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_ICON } from '../constants/brand';
import { HABIDISC_PLAY_URL, HABIDISC_PRIVACY_URL, HABIDISC_TERMS_URL } from '../constants/links';
import { THEMES } from '../constants/themes';
import { remainingLabel, useDevicePairing } from '../hooks/useDevicePairing';
import { pairPayload } from '../utils/devicePair';
import { QrMark } from './QrMark';

const theme = THEMES.grove;
const PAGE_BG = theme.colors.bg;
const CARD_BG = theme.colors.surface;
const INK = theme.colors.text;
const MUTED = theme.colors.textMuted;
const LINK = theme.colors.primary;
const BORDER = theme.colors.border;

const DISPLAY = 'Fraunces_600SemiBold';
const BRAND_ITALIC = 'Fraunces_600SemiBold_Italic';
const SERIF_ITALIC = 'Lora_400Regular_Italic';
const BODY = 'Inter_400Regular';
const MEDIUM = 'Inter_500Medium';
const SEMI = 'Inter_600SemiBold';
const HEAVY = 'Inter_800ExtraBold';
const BRAND_GREEN = theme.colors.accent;

function ConnectSteps({ wide }: { wide: boolean }) {
  return (
    <View style={[styles.stepsPanel, wide ? styles.stepsPanelWide : null]}>
      <Text style={styles.panelLabel}>How to connect</Text>
      {STEPS.map((step, index) => (
        <View key={step.title} style={styles.stepRow}>
          <View style={styles.stepIndex}>
            <Text style={styles.stepIndexText}>{index + 1}</Text>
          </View>
          <View style={styles.stepCopy}>
            <Text style={styles.stepTitle}>{step.title}</Text>
            <Text style={styles.stepDetail}>{step.detail}</Text>
          </View>
        </View>
      ))}
      <Text style={styles.afterNote}>
        The link stays until you log this computer out from the phone. Habits stay on this computer
        until you link a phone or sign in.
      </Text>
      <View style={styles.legalRow}>
        <TouchableOpacity onPress={() => Linking.openURL(HABIDISC_TERMS_URL).catch(() => {})}>
          <Text style={styles.legalLink}>Terms</Text>
        </TouchableOpacity>
        <Text style={styles.legalDot}>·</Text>
        <TouchableOpacity onPress={() => Linking.openURL(HABIDISC_PRIVACY_URL).catch(() => {})}>
          <Text style={styles.legalLink}>Privacy</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function BrandUnderline() {
  return (
    <View pointerEvents="none" style={styles.underline}>
      <Svg width="100%" height={10} viewBox="0 0 168 10" preserveAspectRatio="none">
        <Path
          d="M3 6.4 C 38 2.2, 78 8.6, 118 4.8 C 138 3.2, 154 5.6, 165 4.2"
          stroke={BRAND_GREEN}
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

const STEPS = [
  {
    title: 'Open Habidisc on your phone',
    detail: 'Use the Android app that already has your habits.',
  },
  {
    title: 'Go to Settings',
    detail: 'Open Settings in the phone app.',
  },
  {
    title: 'Tap Link a computer',
    detail: 'That opens the phone camera and a code field.',
  },
  {
    title: 'Scan or type the code',
    detail: 'Scan the QR code on this screen, or type the code shown under it.',
  },
];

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
  const wide = width >= 820;
  const qrSize = wide ? 228 : Math.min(220, Math.max(176, width - 112));
  const { ticket, status, error, expired, refresh } = useDevicePairing(onLinked);
  const skipText = skipLabel === 'Close' ? 'Close' : 'Open without linking';
  useFonts({
    Fraunces_600SemiBold,
    Fraunces_600SemiBold_Italic,
    Lora_400Regular_Italic,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_800ExtraBold,
  });

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="dark-content" backgroundColor={PAGE_BG} />
      <View pointerEvents="none" style={styles.glowA} />
      <View pointerEvents="none" style={styles.glowB} />
      <View style={[styles.topBar, { paddingHorizontal: wide ? 32 : 16 }]}>
        <View style={styles.topBrand}>
          <Image source={APP_ICON} style={styles.topLogo} accessibilityLabel="Habidisc" />
          <Text style={styles.topName}>Habidisc web</Text>
        </View>
        <TouchableOpacity
          onPress={() => Linking.openURL(HABIDISC_PLAY_URL).catch(() => {})}
          activeOpacity={0.8}
          accessibilityRole="link"
          accessibilityLabel="Get the app"
          style={styles.getApp}
        >
          <Ionicons name="phone-portrait-outline" size={15} color="#FFFEF8" />
          <Text style={styles.getAppText}>Get the app</Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.scroll, { paddingHorizontal: wide ? 32 : 18 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.heroLine, wide ? styles.heroWide : styles.heroNarrow]}>
            Connect Your Phone
          </Text>
          <View style={styles.heroBrandRow}>
            <Text style={[styles.heroLine, wide ? styles.heroWide : styles.heroNarrow]}>with </Text>
            <View style={styles.heroBrandWrap}>
              <Text style={[styles.heroBrand, wide ? styles.heroWide : styles.heroNarrow]}>Habidisc web</Text>
              <BrandUnderline />
            </View>
          </View>
          <Text style={[styles.lead, wide ? styles.leadWide : styles.leadNarrow]}>
            Keep your habits, routines, and to-dos in sync{'\n'}
            across your phone and computer — effortlessly.
          </Text>
        </View>

        <View style={[styles.layout, wide ? styles.layoutWide : null]}>
          <View style={[styles.qrPanel, wide ? styles.qrPanelWide : null]}>
            <Text style={styles.panelLabel}>Scan this code</Text>
            <View style={[styles.qrFrame, { width: qrSize + 28, height: qrSize + 28 }]}>
              {ticket && !expired ? (
                <QrMark value={pairPayload(ticket.code)} size={qrSize} color={INK} background={PAGE_BG} />
              ) : error ? (
                <View style={styles.qrWait} />
              ) : (
                <View style={styles.qrWait}>
                  <ActivityIndicator color={LINK} />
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
              {error ?? (ticket && !expired ? `${status} · ${remainingLabel(ticket.expiresAt)}` : status)}
            </Text>
            {error ? (
              <TouchableOpacity onPress={() => refresh().catch(() => {})} activeOpacity={0.7}>
                <Text style={styles.retry}>Try again</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.codeHint}>If the camera cannot scan, type this code on the phone.</Text>
            )}
          </View>

          <ConnectSteps wide={wide} />
        </View>

        <TouchableOpacity
          onPress={onSkip}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={skipLabel}
          style={styles.skip}
        >
          <Text style={styles.skipText}>{skipText}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const panelShadow =
  Platform.OS === 'web'
    ? ({ boxShadow: '0 18px 40px rgba(27, 67, 50, 0.07)' } as object)
    : {
        shadowColor: '#1B4332',
        shadowOpacity: 0.07,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 2,
      };

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PAGE_BG,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null),
  },
  glowA: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(64, 145, 108, 0.13)',
    top: -110,
    right: -80,
  },
  glowB: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(27, 67, 50, 0.07)',
    bottom: -80,
    left: -70,
  },
  topBar: {
    width: '100%',
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
    backgroundColor: PAGE_BG,
    zIndex: 2,
  },
  topBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  topLogo: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  topName: {
    color: INK,
    fontSize: 18,
    fontFamily: DISPLAY,
  },
  getApp: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: LINK,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  getAppText: {
    color: '#FFFEF8',
    fontSize: 13,
    fontFamily: SEMI,
  },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 40,
  },
  header: {
    width: '100%',
    maxWidth: 860,
    alignItems: 'flex-start',
    marginBottom: 28,
  },
  heroLine: {
    color: '#1A1A1A',
    fontFamily: HEAVY,
    letterSpacing: -1.4,
  },
  heroBrand: {
    color: BRAND_GREEN,
    fontFamily: BRAND_ITALIC,
    letterSpacing: -0.4,
    alignSelf: 'flex-start',
  },
  heroWide: {
    fontSize: 56,
    lineHeight: 60,
  },
  heroNarrow: {
    fontSize: 34,
    lineHeight: 38,
  },
  heroBrandRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  heroBrandWrap: {
    alignSelf: 'flex-start',
    paddingBottom: 8,
  },
  underline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 10,
  },
  lead: {
    marginTop: 16,
    color: '#6B6B6B',
    fontFamily: BODY,
    textAlign: 'left',
  },
  leadWide: {
    fontSize: 18,
    lineHeight: 26,
  },
  leadNarrow: {
    fontSize: 15,
    lineHeight: 22,
  },
  layout: {
    width: '100%',
    maxWidth: 860,
    gap: 16,
  },
  layoutWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  qrPanel: {
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
    ...panelShadow,
  },
  qrPanelWide: {
    width: 320,
  },
  stepsPanel: {
    backgroundColor: CARD_BG,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 18,
    gap: 14,
    ...panelShadow,
  },
  stepsPanelWide: {
    flex: 1,
  },
  panelLabel: {
    color: LINK,
    fontSize: 11,
    fontFamily: SEMI,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  qrFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PAGE_BG,
    borderRadius: 20,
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
    fontSize: 26,
    fontFamily: DISPLAY,
    letterSpacing: 5,
  },
  codeSpacer: {
    marginTop: 16,
    height: 32,
  },
  status: {
    marginTop: 8,
    color: MUTED,
    fontSize: 13,
    fontFamily: BODY,
    textAlign: 'center',
  },
  codeHint: {
    marginTop: 8,
    color: MUTED,
    fontSize: 12,
    fontFamily: BODY,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 240,
  },
  retry: {
    marginTop: 10,
    color: LINK,
    fontSize: 14,
    fontFamily: SEMI,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepIndex: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepIndexText: {
    color: LINK,
    fontSize: 13,
    fontFamily: SEMI,
  },
  stepCopy: {
    flex: 1,
  },
  stepTitle: {
    color: INK,
    fontSize: 16,
    fontFamily: SEMI,
    lineHeight: 22,
  },
  stepDetail: {
    marginTop: 3,
    color: MUTED,
    fontSize: 13,
    fontFamily: BODY,
    lineHeight: 19,
  },
  afterNote: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER,
    color: MUTED,
    fontSize: 13,
    fontFamily: SERIF_ITALIC,
    lineHeight: 20,
  },
  skip: {
    marginTop: 24,
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: LINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    color: '#FFFEF8',
    fontSize: 14,
    fontFamily: SEMI,
  },
  legalRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legalLink: {
    color: MUTED,
    fontSize: 13,
    fontFamily: MEDIUM,
  },
  legalDot: {
    color: MUTED,
    fontSize: 13,
    fontFamily: BODY,
  },
});
