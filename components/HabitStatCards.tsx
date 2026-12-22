import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Habit } from '../types/habit';
import { getHabitStatTrends } from '../utils/habitHelpers';
import { useAppTheme } from '../contexts/ThemeContext';

type TrendBadgeProps = {
  value: number;
  suffix?: string;
  quiet?: boolean;
};

function TrendBadge({ value, suffix = '', quiet = false }: TrendBadgeProps) {
  const { theme } = useAppTheme();
  const up = value > 0;
  const down = value < 0;
  const label = value === 0 ? '0' : `${up ? '+' : ''}${value}${suffix}`;
  const color = up ? theme.colors.trendUp : down ? theme.colors.trendDown : theme.colors.textMuted;

  return (
    <View
      style={[
        styles.badge,
        !quiet && {
          backgroundColor: up
            ? theme.colors.primarySoft
            : down
              ? `${theme.colors.trendDown}22`
              : theme.colors.surfaceAlt,
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 4,
        },
      ]}
    >
      <Ionicons
        name={up ? 'arrow-up' : down ? 'arrow-down' : 'remove'}
        size={10}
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
  const { desktop } = useDeviceLayout();
  const { theme } = useAppTheme();
  const useCards = Platform.OS === 'web' && desktop;
  const flameScale = useSharedValue(1);
  const trophyScale = useSharedValue(1);
  const statsScale = useSharedValue(1);

  const flameStyle = useAnimatedStyle(() => ({
    transform: [{ scale: flameScale.value }],
  }));
  const trophyStyle = useAnimatedStyle(() => ({
    transform: [{ scale: trophyScale.value }],
  }));
  const chartStyle = useAnimatedStyle(() => ({
    transform: [{ scale: statsScale.value }],
  }));

  const animateFlame = () => {
    flameScale.value = withSequence(withTiming(1.08, { duration: 90 }), withSpring(1, { damping: 8 }));
  };
  const animateTrophy = () => {
    trophyScale.value = withSequence(withTiming(1.08, { duration: 90 }), withSpring(1, { damping: 8 }));
  };
  const animateChart = () => {
    statsScale.value = withSequence(withTiming(1.08, { duration: 90 }), withSpring(1, { damping: 8 }));
  };

  const items = [
    {
      key: 'streak',
      icon: 'flame-outline' as const,
      value: String(stats.currentStreak),
      label: 'Current streak',
      trend: stats.streakDelta,
      onPress: animateFlame,
      anim: flameStyle,
    },
    {
      key: 'best',
      icon: 'trophy-outline' as const,
      value: String(stats.longestStreak),
      label: 'Best streak',
      trend: stats.bestDelta,
      onPress: animateTrophy,
      anim: trophyStyle,
    },
    {
      key: 'rate',
      icon: 'stats-chart-outline' as const,
      value: `${stats.completionRate}%`,
      label: 'Completion',
      trend: stats.rateDelta,
      suffix: '%',
      onPress: animateChart,
      anim: chartStyle,
    },
  ];

  if (useCards) {
    return (
      <Animated.View entering={FadeIn.delay(120)} style={styles.cardRow}>
        {items.map(item => (
          <TouchableOpacity
            key={item.key}
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            activeOpacity={0.75}
            onPress={item.onPress}
          >
            <View style={styles.cardHead}>
              <Animated.View style={item.anim}>
                <Ionicons name={item.icon} size={14} color={theme.colors.textMuted} />
              </Animated.View>
              <Text style={[styles.cardLabel, { color: theme.colors.textMuted }]} numberOfLines={1}>
                {item.label}
              </Text>
            </View>
            <Text style={[styles.cardValue, { color: theme.colors.text }]} numberOfLines={1}>
              {item.value}
            </Text>
            <TrendBadge value={item.trend} suffix={item.suffix} />
          </TouchableOpacity>
        ))}
      </Animated.View>
    );
  }

  return (
    <Animated.View
      entering={FadeIn.delay(120)}
      style={[styles.flatRow, { borderColor: theme.colors.border }]}
    >
      {items.map((item, index) => (
        <TouchableOpacity
          key={item.key}
          style={[
            styles.flatItem,
            index > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.border },
          ]}
          activeOpacity={0.7}
          onPress={item.onPress}
        >
          <Animated.View style={item.anim}>
            <Ionicons name={item.icon} size={14} color={theme.colors.textMuted} />
          </Animated.View>
          <Text style={[styles.flatValue, { color: theme.colors.text }]} numberOfLines={1}>
            {item.value}
          </Text>
          <Text style={[styles.flatLabel, { color: theme.colors.textMuted }]} numberOfLines={1}>
            {item.label}
          </Text>
          <TrendBadge value={item.trend} suffix={item.suffix} quiet />
        </TouchableOpacity>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
    width: '100%',
    alignSelf: 'stretch',
  },
  card: {
    flex: 1,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 88,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  cardValue: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  flatRow: {
    flexDirection: 'row',
    width: '100%',
    alignSelf: 'stretch',
    marginBottom: 18,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  flatItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2,
  },
  flatValue: {
    marginTop: 4,
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  flatLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
    marginTop: 2,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
