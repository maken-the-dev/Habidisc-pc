import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';
import { UserProgress } from '../types/level';
import { getOverallStatTrends } from '../utils/habitHelpers';
import { TrophiesSection } from './TrophiesSection';
import { WeekHoursPie } from './WeekHoursPie';

type StatCardProps = {
  backgroundColor: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor: string;
  label: string;
  value: string;
  valueColor?: string;
  footer: string;
  trend?: number;
  trendSuffix?: string;
};

function StatTrend({ value, suffix = '' }: { value: number; suffix?: string }) {
  const { theme } = useAppTheme();
  const up = value > 0;
  const down = value < 0;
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
        size={10}
        color={color}
      />
      <Text style={[styles.badgeText, { color }]}>
        {value === 0 ? '0' : `${up ? '+' : ''}${value}${suffix}`}
      </Text>
    </View>
  );
}

function StatCard({ backgroundColor, icon, iconColor, label, value, valueColor, footer, trend, trendSuffix }: StatCardProps) {
  const { compact, desktop } = useDeviceLayout();
  const { theme } = useAppTheme();
  const web = Platform.OS === 'web';
  return (
    <View style={[
      styles.statCard,
      compact && { minHeight: 108, padding: 12 },
      web && styles.statCardWeb,
      web && !desktop && styles.statCardWebNarrow,
      { backgroundColor },
    ]}>
      <View style={styles.statHeader}>
        <Ionicons name={icon} size={18} color={iconColor} />
        <Text style={[styles.statLabel, { color: iconColor }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={styles.statValueRow}>
        <Text style={[styles.statValue, web && styles.statValueWeb, { color: valueColor ?? theme.colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {value}
        </Text>
        {trend != null ? <StatTrend value={trend} suffix={trendSuffix} /> : null}
      </View>
      <Text style={[styles.statFooter, { color: theme.colors.textMuted }]}>{footer}</Text>
    </View>
  );
}

interface StatsViewProps {
  habits: Habit[];
  userProgress: UserProgress;
  onViewAllTrophies: () => void;
  /** When true, renders as a plain View for use inside a parent ScrollView. */
  scrollEmbedded?: boolean;
}

export function StatsView({
  habits,
  userProgress,
  onViewAllTrophies,
  scrollEmbedded = false,
}: StatsViewProps) {
  const { theme } = useAppTheme();
  const { compact, desktop } = useDeviceLayout();
  const overall = getOverallStatTrends(habits);
  const web = Platform.OS === 'web';

  const streakFooter = overall.streakDelta > 0 ? 'Keep going!' : overall.streakDelta < 0 ? 'Get back on it' : 'Stay consistent';
  const rateFooter = overall.rateDelta > 0 ? 'Getting better' : overall.rateDelta < 0 ? 'Time to refocus' : 'Hold the line';
  const cards = theme.colors.statCards;

  const kpiCards = (
    <>
      <StatCard
        backgroundColor={cards[0].bg}
        icon="flame"
        iconColor={cards[0].color}
        label="Active Streaks"
        value={String(overall.totalStreaks)}
        valueColor={theme.colors.text}
        trend={overall.streakDelta}
        footer={streakFooter}
      />
      <StatCard
        backgroundColor={cards[1].bg}
        icon="checkmark-circle"
        iconColor={cards[1].color}
        label="Avg Completion"
        value={`${overall.avgCompletion}%`}
        valueColor={theme.colors.text}
        trend={overall.rateDelta}
        trendSuffix="%"
        footer={rateFooter}
      />
      <StatCard
        backgroundColor={cards[2].bg}
        icon="trending-up"
        iconColor={cards[2].color}
        label="Best Streak"
        value={String(overall.bestStreak)}
        valueColor={theme.colors.text}
        footer="Beat your record"
      />
      <StatCard
        backgroundColor={cards[3].bg}
        icon="calendar"
        iconColor={cards[3].color}
        label="Total Habits"
        value={String(habits.length)}
        valueColor={theme.colors.text}
        footer="Build consistency"
      />
    </>
  );

  if (web) {
    const page = (
      <View style={[styles.webPage, !desktop && styles.webPageNarrow]}>
        <View style={styles.webHeader}>
          <Text style={[styles.title, { color: theme.colors.text, fontSize: compact ? 18 : 22 }]}>Your Progress</Text>
        </View>

        <View style={[styles.webKpis, !desktop && styles.webKpisNarrow]}>
          {kpiCards}
        </View>

        {habits.length === 0 && (
          <View style={[styles.emptyState, styles.emptyStateWeb, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text
              style={[styles.emptyStateText, { color: theme.colors.textMuted }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              Add your first habit to see stats!
            </Text>
          </View>
        )}

        <View style={[styles.webLower, !desktop && styles.webLowerNarrow]}>
          <View style={[styles.webPanel, !desktop && styles.webPanelNarrow]}>
            <WeekHoursPie habits={habits} compact />
          </View>
          <View style={[styles.webPanel, !desktop && styles.webPanelNarrow]}>
            <TrophiesSection trophies={userProgress.trophies} onViewAll={onViewAllTrophies} compact />
          </View>
        </View>
      </View>
    );
    if (!desktop) {
      return (
        <ScrollView style={styles.webScroll} contentContainerStyle={styles.webScrollContent} showsVerticalScrollIndicator={false}>
          {page}
        </ScrollView>
      );
    }
    return page;
  }

  const body = (
    <>
      <View style={styles.sectionHeader}>
        <Text style={[styles.title, { color: theme.colors.text, fontSize: compact ? 18 : 22 }]}>Your Progress</Text>
      </View>
      
      <View style={styles.statsContainer}>
        <View style={styles.statsRow}>
          <StatCard
            backgroundColor={cards[0].bg}
            icon="flame"
            iconColor={cards[0].color}
            label="Active Streaks"
            value={String(overall.totalStreaks)}
            valueColor={theme.colors.text}
            trend={overall.streakDelta}
            footer={streakFooter}
          />
          <StatCard
            backgroundColor={cards[1].bg}
            icon="checkmark-circle"
            iconColor={cards[1].color}
            label="Avg Completion"
            value={`${overall.avgCompletion}%`}
            valueColor={theme.colors.text}
            trend={overall.rateDelta}
            trendSuffix="%"
            footer={rateFooter}
          />
        </View>

        <View style={styles.statsRow}>
          <StatCard
            backgroundColor={cards[2].bg}
            icon="trending-up"
            iconColor={cards[2].color}
            label="Best Streak"
            value={String(overall.bestStreak)}
            valueColor={theme.colors.text}
            footer="Beat your record"
          />
          <StatCard
            backgroundColor={cards[3].bg}
            icon="calendar"
            iconColor={cards[3].color}
            label="Total Habits"
            value={String(habits.length)}
            valueColor={theme.colors.text}
            footer="Build consistency"
          />
        </View>
      </View>

      {habits.length === 0 && (
        <View style={[styles.emptyState, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.emptyIconContainer}>
            <Ionicons name="stats-chart" size={64} color={theme.colors.border} />
          </View>
          <Text 
            style={[styles.emptyStateText, { color: theme.colors.textMuted }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            Add your first habit to see stats!
          </Text>
        </View>
      )}

      <WeekHoursPie habits={habits} />

      {/* Trophies Section */}
      <TrophiesSection trophies={userProgress.trophies} onViewAll={onViewAllTrophies} />
    </>
  );

  if (scrollEmbedded) {
    return <View style={[styles.container, styles.containerEmbedded]}>{body}</View>;
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 40,
    paddingHorizontal: 16,
  },
  containerEmbedded: {
    flex: 0,
    flexGrow: 0,
    paddingTop: 8,
    paddingHorizontal: 0,
  },
  webPage: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    overflow: 'hidden',
  },
  webPageNarrow: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    overflow: 'visible',
  },
  webScroll: {
    flex: 1,
  },
  webScrollContent: {
    paddingBottom: 120,
  },
  webHeader: {
    marginBottom: 12,
  },
  webKpis: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  webKpisNarrow: {
    flexWrap: 'wrap',
  },
  webLower: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'row',
    gap: 14,
  },
  webLowerNarrow: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    flexDirection: 'column',
  },
  webPanel: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
  },
  webPanelNarrow: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    minHeight: 'auto',
    overflow: 'visible',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
  },
  sectionHeader: {
    marginBottom: 14,
  },
  statsContainer: {
    gap: 12,
    marginBottom: 20,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  statCard: {
    flex: 1,
    padding: 16,
    borderRadius: 20,
    minHeight: 124,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  statCardWeb: {
    minHeight: 96,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  statCardWebNarrow: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: '46%',
    minWidth: 140,
  },
  statValueWeb: {
    fontSize: 28,
  },
  emptyStateWeb: {
    padding: 16,
    marginBottom: 12,
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  statValue: {
    fontSize: 32,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.6,
  },
  statFooter: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 7,
    paddingVertical: 3,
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
  emptyState: {
    backgroundColor: '#ffffff',
    padding: 32,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.05)',
  },
  emptyIconContainer: {
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
});
