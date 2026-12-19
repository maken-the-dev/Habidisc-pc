import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Purchases from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, Stop, LinearGradient as SvgLinearGradient } from 'react-native-svg';
import { useAppTheme } from '../contexts/ThemeContext';
import { coachFeatureLabel } from '../utils/assistant';

interface SubscriptionModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectPlan: (plan: 'monthly' | 'yearly') => void;
  isPro?: boolean;
}

type PageId = 'free' | 'yearly' | 'monthly';

const PAGES: PageId[] = ['free', 'yearly', 'monthly'];

const FEATURES: { label: string; free: boolean }[] = [
  { label: 'Habit disc, list, and routine', free: true },
  { label: 'Daily reminders', free: true },
  { label: 'Streaks and stats', free: true },
  { label: 'No ads', free: false },
  { label: 'Ember and Alpha themes', free: false },
];

const YEARLY_PRICE = 49.99;
const MONTHLY_PRICE = 4.99;
const YEARLY_PER_MONTH = YEARLY_PRICE / 12;
const SAVE_PERCENT = Math.round((1 - YEARLY_PRICE / (MONTHLY_PRICE * 12)) * 100);

function money(value: number) {
  const digits = Number.isInteger(value) ? 0 : 2;
  return `$${value.toFixed(digits)}`;
}

function lightCardPath(w: number, h: number) {
  const r = 28;
  const left = 1;
  const top = 1;
  const right = w - 1;
  const bottom = h - 1;
  const notchW = 108;
  const notchD = 30;
  const neck = right - notchW;
  return [
    `M ${left + r} ${top}`,
    `H ${neck}`,
    `C ${neck + 24} ${top} ${neck + 14} ${top + notchD} ${neck + 46} ${top + notchD}`,
    `H ${right - r}`,
    `A ${r} ${r} 0 0 1 ${right} ${top + notchD + r}`,
    `V ${bottom - r}`,
    `A ${r} ${r} 0 0 1 ${right - r} ${bottom}`,
    `H ${left + r}`,
    `A ${r} ${r} 0 0 1 ${left} ${bottom - r}`,
    `V ${top + r}`,
    `A ${r} ${r} 0 0 1 ${left + r} ${top}`,
    'Z',
  ].join(' ');
}

function roundCardPath(w: number, h: number) {
  const r = 28;
  const left = 2;
  const top = 2;
  const right = w - 2;
  const bottom = h - 2;
  return [
    `M ${left + r} ${top}`,
    `H ${right - r}`,
    `A ${r} ${r} 0 0 1 ${right} ${top + r}`,
    `V ${bottom - r}`,
    `A ${r} ${r} 0 0 1 ${right - r} ${bottom}`,
    `H ${left + r}`,
    `A ${r} ${r} 0 0 1 ${left} ${bottom - r}`,
    `V ${top + r}`,
    `A ${r} ${r} 0 0 1 ${left + r} ${top}`,
    'Z',
  ].join(' ');
}

export function SubscriptionModal({ visible, onClose, onSelectPlan, isPro = false }: SubscriptionModalProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const compact = height < 740;
  const scrollRef = useRef<ScrollView>(null);
  const [page, setPage] = useState(1);
  const [pagerHeight, setPagerHeight] = useState(0);
  const [restoring, setRestoring] = useState(false);
  const c = theme.colors;

  useEffect(() => {
    if (!visible) return;
    setPage(1);
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ x: width, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, width]);

  const goTo = (index: number) => {
    setPage(index);
    scrollRef.current?.scrollTo({ x: index * width, animated: true });
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1));
    setPage(Math.max(0, Math.min(PAGES.length - 1, next)));
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const info = await Purchases.restorePurchases();
      if (typeof info.entitlements.active.Pro !== 'undefined') {
        Alert.alert('Welcome back', 'Your Habidisc Pro access has been restored.', [
          { text: 'OK', onPress: onClose },
        ]);
      } else {
        Alert.alert('No purchase found', 'We could not find an active Pro subscription on this account.');
      }
    } catch {
      Alert.alert('Restore failed', 'Please try again in a moment.');
    } finally {
      setRestoring(false);
    }
  };

  const billing = page === 2 ? 'monthly' : 'yearly';

  if (isPro) {
    return (
      <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
        <ProActive onClose={onClose} />
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <StatusBar barStyle="dark-content" backgroundColor={c.bg} />
      <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + 8 }]}>
        <View style={styles.header}>
          <Pressable
            onPress={onClose}
            style={[styles.back, { backgroundColor: c.surface, borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel="Close pricing"
          >
            <Ionicons name="chevron-back" size={20} color={c.text} />
          </Pressable>
          <View style={[styles.toggle, { backgroundColor: c.surfaceAlt }]}>
            <Pressable
              onPress={() => goTo(1)}
              style={[styles.toggleItem, billing === 'yearly' && styles.toggleItemOn]}
            >
              <Text style={[styles.toggleText, billing === 'yearly' && styles.toggleTextOn]}>Annual</Text>
            </Pressable>
            <Pressable
              onPress={() => goTo(2)}
              style={[styles.toggleItem, billing === 'monthly' && styles.toggleItemOn]}
            >
              <Text style={[styles.toggleText, billing === 'monthly' && styles.toggleTextOn]}>Monthly</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.titleRow}>
          <Text style={[styles.title, compact && styles.titleCompact, { color: c.text }]}>Pricing</Text>
          <View style={styles.dashes}>
            {PAGES.map((id, index) => (
              <View
                key={id}
                style={[
                  styles.dash,
                  { backgroundColor: index === page ? (page === 1 ? '#C6A15B' : c.text) : c.border },
                  index === page && styles.dashOn,
                ]}
              />
            ))}
          </View>
        </View>

        <View style={styles.pager} onLayout={(event) => setPagerHeight(event.nativeEvent.layout.height)}>
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScrollEnd}
            scrollEventThrottle={16}
          >
            {PAGES.map((id) => (
              <View key={id} style={{ width, height: pagerHeight }}>
                <PlanCard
                  id={id}
                  compact={compact}
                  isPro={isPro}
                  onClose={onClose}
                  onSelectPlan={onSelectPlan}
                />
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable onPress={handleRestore} disabled={restoring} hitSlop={8}>
            <Text style={[styles.restore, { color: c.textMuted }]}>
              {restoring ? 'Restoring…' : 'Restore purchase'}
            </Text>
          </Pressable>
          <Text style={[styles.fine, { color: c.textMuted }]}>
            Auto-renews unless cancelled 24 hours before the period ends.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

function PlanCard({
  id,
  compact,
  isPro,
  onClose,
  onSelectPlan,
}: {
  id: PageId;
  compact: boolean;
  isPro: boolean;
  onClose: () => void;
  onSelectPlan: (plan: 'monthly' | 'yearly') => void;
}) {
  const dark = id === 'yearly';
  const ink = dark ? '#F6F3EA' : '#1A1A1A';
  const muted = dark ? 'rgba(246,243,234,0.62)' : '#8E887C';
  const name = id === 'free' ? 'Habidisc' : 'Habidisc Pro';
  const description = id === 'free'
    ? 'The disc, list, and routine, with reminders that keep the day moving.'
    : id === 'yearly'
      ? 'Every theme and no ads. The full habit disc, billed once a year.'
      : 'The same Pro access, billed each month if you want to start smaller.';
  const price = id === 'monthly' ? MONTHLY_PRICE : id === 'yearly' ? YEARLY_PER_MONTH : 0;
  const compare = id === 'yearly' ? MONTHLY_PRICE : null;
  const billed = id === 'free'
    ? 'Free'
    : id === 'yearly'
      ? `${money(YEARLY_PRICE)} billed yearly`
      : `${money(MONTHLY_PRICE)} billed monthly`;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const showNotch = !dark && (id === 'monthly' || !isPro);
  const showSave = dark && !isPro;
  const showOwned = dark && isPro;

  const onPress = () => {
    if (id === 'free' || isPro) onClose();
    else onSelectPlan(id);
  };

  const path = box.w > 0 && box.h > 0
    ? (dark ? roundCardPath(box.w, box.h) : lightCardPath(box.w, box.h))
    : '';

  return (
    <View style={styles.cardWrap}>
      <View
        style={styles.card}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setBox((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
        }}
      >
        {path !== '' && (
          <Svg
            width={box.w}
            height={box.h}
            viewBox={`0 0 ${box.w} ${box.h}`}
            style={styles.cardShape}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id={`planWash-${id}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={dark ? '#1C1C1C' : '#FFFEF9'} />
                <Stop offset="0.58" stopColor={dark ? '#171717' : '#FFF6E4'} />
                <Stop offset="1" stopColor={dark ? '#121212' : '#F3E2AE'} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d={path}
              fill={`url(#planWash-${id})`}
              stroke={dark ? '#E2C36A' : 'transparent'}
              strokeWidth={dark ? 2 : 0}
            />
          </Svg>
        )}

        <Text style={[styles.planName, compact && styles.planNameCompact, { color: ink }]}>{name}</Text>

        <View style={styles.priceRow}>
          {compare != null && (
            <Text style={[styles.priceWas, { color: muted }]}>{money(compare)}</Text>
          )}
          <Text style={[styles.price, compact && styles.priceCompact, { color: ink }]}>
            {id === 'free' ? 'Free' : money(price)}
          </Text>
          {id !== 'free' && (
            <View style={styles.priceMeta}>
              <Text style={[styles.per, { color: muted }]}>/ month (USD)</Text>
              <Text style={[styles.billed, { color: muted }]}>{billed}</Text>
            </View>
          )}
        </View>
        {id === 'free' && <Text style={[styles.billed, styles.billedFree, { color: muted }]}>{billed}</Text>}

        <Text style={[styles.description, compact && styles.descriptionCompact, { color: muted }]} numberOfLines={compact ? 2 : 3}>
          {description}
        </Text>

        <ScrollView style={styles.features} contentContainerStyle={styles.featureList} showsVerticalScrollIndicator={false}>
          <View style={styles.featureRow}>
            <View style={styles.markOn}>
              <Ionicons name="checkmark" size={13} color="#FFFFFF" />
            </View>
            <Text style={[styles.featureText, { color: ink }]} numberOfLines={2}>
              {coachFeatureLabel(id)}
            </Text>
          </View>
          {FEATURES.map((feature) => {
            const included = id === 'free' ? feature.free : true;
            return (
              <View key={feature.label} style={styles.featureRow}>
                {included ? (
                  <View style={styles.markOn}>
                    <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  </View>
                ) : (
                  <View style={styles.markOff}>
                    <Ionicons name="close" size={16} color={dark ? 'rgba(246,243,234,0.45)' : '#B7B1A6'} />
                  </View>
                )}
                <Text style={[styles.featureText, { color: included ? ink : muted }]} numberOfLines={1}>
                  {feature.label}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        <Pressable
          onPress={onPress}
          style={[styles.action, dark ? styles.actionSolid : styles.actionOutline]}
        >
          <Text style={[styles.actionText, { color: dark ? '#1A1A1A' : ink }]}>
            {id === 'free' || isPro ? 'Cancel' : 'Continue'}
          </Text>
        </Pressable>
      </View>

      {showNotch && (
        <View style={styles.notchLabel} pointerEvents="none">
          <Text style={styles.notchText}>{id === 'monthly' ? 'Popular' : 'Active'}</Text>
          <View style={styles.activeDot} />
        </View>
      )}
      {showOwned && (
        <View style={styles.notchLabel} pointerEvents="none">
          <Text style={[styles.notchText, styles.notchTextLight]}>Active</Text>
          <View style={styles.activeDot} />
        </View>
      )}
      {showSave && (
        <View style={styles.saveBadge} pointerEvents="none">
          <Text style={styles.saveText}>Save {SAVE_PERCENT}%</Text>
        </View>
      )}
    </View>
  );
}

function ProActive({ onClose }: { onClose: () => void }) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 740;
  const c = theme.colors;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [planLabel, setPlanLabel] = useState('Pro');
  const [renewal, setRenewal] = useState('Your plan is active.');

  useEffect(() => {
    let alive = true;
    Purchases.getCustomerInfo()
      .then((info) => {
        if (!alive) return;
        const pro = info.entitlements.active.Pro;
        if (!pro) return;
        const product = (pro.productIdentifier || '').toLowerCase();
        const yearly = product.includes('year') || product.includes('annual');
        setPlanLabel(yearly ? `Yearly · ${money(YEARLY_PRICE)}` : product.includes('month') ? `Monthly · ${money(MONTHLY_PRICE)}` : 'Pro');
        const when = pro.expirationDate ? new Date(pro.expirationDate) : null;
        const date = when && !Number.isNaN(when.getTime())
          ? when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
          : null;
        if (!date) setRenewal('Your plan is active.');
        else setRenewal(pro.willRenew ? `Renews ${date}` : `Active until ${date}`);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const path = box.w > 0 && box.h > 0 ? roundCardPath(box.w, box.h) : '';
  const ink = '#F6F3EA';
  const muted = 'rgba(246,243,234,0.66)';

  const manage = () => {
    const url = Platform.OS === 'ios'
      ? 'https://apps.apple.com/account/subscriptions'
      : 'https://play.google.com/store/account/subscriptions';
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + 8 }]}>
      <StatusBar barStyle="dark-content" backgroundColor={c.bg} />
      <View style={styles.header}>
        <Pressable
          onPress={onClose}
          style={[styles.back, { backgroundColor: c.surface, borderColor: c.border }]}
          accessibilityRole="button"
          accessibilityLabel="Close membership"
        >
          <Ionicons name="chevron-back" size={20} color={c.text} />
        </Pressable>
        <View style={styles.activePill}>
          <Text style={styles.activePillText}>Active</Text>
          <View style={styles.activeDot} />
        </View>
      </View>

      <View style={styles.titleRow}>
        <Text style={[styles.title, compact && styles.titleCompact, { color: c.text }]}>Membership</Text>
      </View>

      <View style={styles.memberPager}>
        <View style={styles.cardWrap}>
          <View
            style={styles.card}
            onLayout={(event) => {
              const { width, height: nextHeight } = event.nativeEvent.layout;
              setBox((prev) => (prev.w === width && prev.h === nextHeight ? prev : { w: width, h: nextHeight }));
            }}
          >
            {path !== '' && (
              <Svg width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`} style={styles.cardShape} pointerEvents="none">
                <Defs>
                  <SvgLinearGradient id="proActiveWash" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#1C1C1C" />
                    <Stop offset="0.58" stopColor="#171717" />
                    <Stop offset="1" stopColor="#121212" />
                  </SvgLinearGradient>
                </Defs>
                <Path d={path} fill="url(#proActiveWash)" stroke="#E2C36A" strokeWidth={2} />
              </Svg>
            )}

            <Text style={[styles.planName, { color: ink }]}>Habidisc Pro</Text>
            <Text style={[styles.memberPlan, { color: ink }]}>{planLabel}</Text>
            <Text style={[styles.memberRenewal, { color: muted }]}>{renewal}</Text>
            <Text style={[styles.description, { color: muted }]}>
              Ads stay off, and Ember and Alpha are unlocked on this account.
            </Text>

            <ScrollView style={styles.features} contentContainerStyle={styles.featureList} showsVerticalScrollIndicator={false}>
              <View style={styles.featureRow}>
                <View style={styles.markOn}>
                  <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                </View>
                <Text style={[styles.featureText, { color: ink }]} numberOfLines={2}>
                  {planLabel.toLowerCase().includes('year')
                    ? coachFeatureLabel('yearly')
                    : coachFeatureLabel('monthly')}
                </Text>
              </View>
              {FEATURES.map((feature) => (
                <View key={feature.label} style={styles.featureRow}>
                  <View style={styles.markOn}>
                    <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  </View>
                  <Text style={[styles.featureText, { color: ink }]} numberOfLines={1}>
                    {feature.label}
                  </Text>
                </View>
              ))}
            </ScrollView>

            <Pressable onPress={onClose} style={[styles.action, styles.actionSolid]}>
              <Text style={[styles.actionText, { color: '#1A1A1A' }]}>Done</Text>
            </Pressable>
          </View>
          <View style={styles.saveBadge} pointerEvents="none">
            <Text style={styles.saveText}>Active</Text>
          </View>
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable onPress={manage} hitSlop={8}>
          <Text style={[styles.restore, { color: c.textMuted }]}>Manage subscription</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  back: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggle: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 3,
  },
  toggleItem: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  toggleItemOn: {
    backgroundColor: '#1C1C1C',
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1C1C',
  },
  toggleTextOn: {
    color: '#FFFcf8',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 12,
  },
  title: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  titleCompact: {
    fontSize: 28,
  },
  dashes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 10,
  },
  dash: {
    width: 14,
    height: 4,
    borderRadius: 2,
  },
  dashOn: {
    width: 26,
  },
  pager: {
    flex: 1,
    minHeight: 0,
  },
  memberPager: {
    flex: 1,
    minHeight: 0,
  },
  memberPlan: {
    marginTop: 18,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  memberRenewal: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '500',
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1C1C1C',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  activePillText: {
    color: '#FFFcf8',
    fontSize: 13,
    fontWeight: '700',
  },
  cardWrap: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 10,
  },
  card: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 20,
  },
  cardShape: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  planName: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginRight: 96,
  },
  planNameCompact: {
    fontSize: 20,
  },
  notchLabel: {
    position: 'absolute',
    top: 8,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  notchText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8A8478',
  },
  notchTextLight: {
    color: 'rgba(246,243,234,0.8)',
  },
  saveBadge: {
    position: 'absolute',
    top: 12,
    right: 14,
    backgroundColor: '#E7C56A',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  saveText: {
    color: '#3A2E12',
    fontSize: 12,
    fontWeight: '800',
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3DAB6E',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 18,
    gap: 8,
  },
  priceWas: {
    fontSize: 26,
    fontWeight: '600',
    letterSpacing: -0.6,
    textDecorationLine: 'line-through',
    marginBottom: 1,
  },
  price: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1.1,
  },
  priceCompact: {
    fontSize: 32,
  },
  priceMeta: {
    marginBottom: 3,
    flexShrink: 1,
  },
  per: {
    fontSize: 13,
    fontWeight: '500',
  },
  billed: {
    marginTop: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  billedFree: {
    marginTop: 4,
  },
  description: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },
  descriptionCompact: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
  },
  features: {
    flex: 1,
    minHeight: 0,
    marginTop: 14,
  },
  featureList: {
    gap: 11,
    paddingBottom: 8,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  markOn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3DAB6E',
  },
  markOff: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '500',
  },
  action: {
    alignSelf: 'center',
    minWidth: 168,
    height: 48,
    paddingHorizontal: 28,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  actionSolid: {
    backgroundColor: '#FFFcf8',
  },
  actionOutline: {
    backgroundColor: 'rgba(255,252,248,0.72)',
    borderWidth: 1,
    borderColor: '#E4DCC8',
  },
  actionText: {
    fontSize: 15,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 24,
    paddingTop: 4,
  },
  restore: {
    fontSize: 12,
    fontWeight: '700',
  },
  fine: {
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
  },
});
