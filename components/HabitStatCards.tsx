import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Habit } from '../types/habit';
import { getHabitStatTrends } from '../utils/habitHelpers';
import { useAppTheme } from '../contexts/ThemeContext';

type TrendBadgeProps = {
  value: number;
  suffix?: string;
};

function TrendBadge({ value, suffix = '' }: TrendBadgeProps) {
  const { theme } = useAppTheme();
  const up = value > 0;
  const down = value < 0;
  const label = value === 0 ? '0' : `${up ? '+' : ''}${value}${suffix}`;
  const color = up ? theme.colors.trendUp : down ? theme.colors.trendDown : theme.colors.textMuted;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: up
            ? theme.colors.primarySoft
            : down
              ? `${theme.colors.trendDown}22`
              : theme.colors.surfaceAlt,
        },
      ]}
    >
      <Ionicons
        name={up ? 'arrow-up' : down ? 'arrow-down' : 'remove'}
        size={11}
        color={color}
      />
      <Text style={[styles.badgeText, { color }]}>
        {label}
      </Text>
    </View>
  );
}

type HabitStatCardsProps = {
  habit: Habit;
};

export function HabitStatCards({ habit }: HabitStatCardsProps) {
  const stats = getHabitStatTrends(habit);
  const { compact } = useDeviceLayout();
  const { theme } = useAppTheme();
  const cards = theme.colors.statCards;
  const flameScale = useSharedValue(1);
  const flameRotate = useSharedValue(0);
  const trophyScale = useSharedValue(1);
  const trophyBounce = useSharedValue(0);
  const statsScale = useSharedValue(1);
  const statsRotate = useSharedValue(0);

  const flameStyle = useAnimatedStyle(() => ({
    transform: [{ scale: flameScale.value }, { rotate: `${flameRotate.value}deg` }],
  }));
  const trophyStyle = useAnimatedStyle(() => ({
    transform: [{ scale: trophyScale.value }, { translateY: trophyBounce.value }],
  }));
  const chartStyle = useAnimatedStyle(() => ({
    transform: [{ scale: statsScale.value }, { rotate: `${statsRotate.value}deg` }],
  }));

  const animateFlame = () => {
    flameScale.value = withSequence(withTiming(1.2, { duration: 100 }), withSpring(1, { damping: 5 }));
    flameRotate.value = withSequence(
      withTiming(-15, { duration: 100 }),
      withTiming(15, { duration: 100 }),
      withTiming(-10, { duration: 100 }),
      withTiming(10, { duration: 100 }),
      withTiming(0, { duration: 100 })
    );
  };

  const animateTrophy = () => {
    trophyScale.value = withSequence(withTiming(1.3, { duration: 150 }), withSpring(1, { damping: 3 }));
    trophyBounce.value = withSequence(
      withTiming(-10, { duration: 100 }),
      withTiming(-20, { duration: 100 }),
      withTiming(-10, { duration: 100 }),
      withSpring(0, { damping: 5 })
    );
  };

  const animateChart = () => {
    statsScale.value = withSequence(withTiming(1.2, { duration: 100 }), withSpring(1, { damping: 5 }));
    statsRotate.value = withSequence(withTiming(360, { duration: 400 }), withTiming(0, { duration: 0 }));
  };

  return (
    <Animated.View entering={FadeIn.delay(200)} style={[styles.row, compact && { gap: 6 }]}>
      <TouchableOpacity style={[styles.card, compact && { minHeight: 128, paddingVertical: 12 }, { backgroundColor: cards[0].bg }]} activeOpacity={0.8} onPress={animateFlame}>
        <Animated.View style={flameStyle}>
          <Ionicons name="flame" size={compact ? 22 : 28} color={cards[0].color} />
        </Animated.View>
        <Text style={[styles.value, compact && { fontSize: 22 }, { color: theme.colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{stats.currentStreak}</Text>
        <Text style={[styles.label, { color: theme.colors.textMuted }]} numberOfLines={1}>Current Streak</Text>
        <TrendBadge value={stats.streakDelta} />
      </TouchableOpacity>

      <TouchableOpacity style={[styles.card, compact && { minHeight: 128, paddingVertical: 12 }, { backgroundColor: cards[1].bg }]} activeOpacity={0.8} onPress={animateTrophy}>
        <Animated.View style={trophyStyle}>
          <Ionicons name="trophy" size={compact ? 22 : 28} color={cards[1].color} />
        </Animated.View>
        <Text style={[styles.value, compact && { fontSize: 22 }, { color: theme.colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{stats.longestStreak}</Text>
        <Text style={[styles.label, { color: theme.colors.textMuted }]} numberOfLines={1}>Best Streak</Text>
        <TrendBadge value={stats.bestDelta} />
      </TouchableOpacity>

      <TouchableOpacity style={[styles.card, compact && { minHeight: 128, paddingVertical: 12 }, { backgroundColor: cards[2].bg }]} activeOpacity={0.8} onPress={animateChart}>
        <Animated.View style={chartStyle}>
          <Ionicons name="stats-chart" size={compact ? 22 : 28} color={cards[2].color} />
        </Animated.View>
        <Text style={[styles.value, compact && { fontSize: 22 }, { color: theme.colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{stats.completionRate}%</Text>
        <Text style={[styles.label, { color: theme.colors.textMuted }]} numberOfLines={1}>Completion Rate</Text>
        <TrendBadge value={stats.rateDelta} suffix="%" />
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
    width: '100%',
    alignSelf: 'stretch',
  },
  card: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: 'center',
    minHeight: 148,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  value: {
    marginTop: 10,
    fontSize: 28,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.4,
  },
  label: {
    marginTop: 4,
    marginBottom: 10,
    fontSize: 11,
    fontWeight: '500',
    color: '#6B7280',
    textAlign: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeUp: {
    backgroundColor: '#E7F6EC',
  },
  badgeDown: {
    backgroundColor: '#FEE2E2',
  },
  badgeFlat: {
    backgroundColor: '#F3F4F6',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
