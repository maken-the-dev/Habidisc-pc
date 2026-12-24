import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { useNowMinutes } from '../hooks/useNowMinutes';
import { Habit } from '../types/habit';
import { getHabitEndMinutes, getHabitStartMinutes, getTodayString, minutesToTimeString, parseLocalDateString } from '../utils/habitHelpers';
import { ExpandableHabitItem } from './ExpandableHabitItem';

const NOW_COLOR = '#E11D48';
const TIME_W = 42;
const AXIS = 14;
const GAP = 6;
const SPINE_W = 1;
const SPINE_LEFT = TIME_W + (AXIS - SPINE_W) / 2;
const CARD_LEFT = SPINE_LEFT + SPINE_W;
const BOX_LEFT = SPINE_LEFT;

interface ListTimelineProps {
  habits: Habit[];
  activeDate: string;
  onSetCompleted: (habitId: string, dateStr: string, completed: boolean) => void;
  onViewDetails: (habit: Habit) => void;
  onEditHabit: (habitId: string) => void;
  onDeleteHabit: (habitId: string) => void;
  onUpdateHabit: (habit: Habit) => void;
  onDragActive?: (active: boolean) => void;
  onCreateInGap?: (startMinutes: number, endMinutes: number) => void;
  nowAnchorRef?: React.Ref<View>;
}

export function ListTimeline({
  habits,
  activeDate,
  onSetCompleted,
  onViewDetails,
  onEditHabit,
  onDeleteHabit,
  onUpdateHabit,
  onDragActive,
  onCreateInGap,
  nowAnchorRef,
}: ListTimelineProps) {
  const { theme } = useAppTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [dragEdge, setDragEdge] = useState<{ id: string; edge: 'start' | 'end' } | null>(null);
  const isToday = activeDate === getTodayString();
  const dayOfWeek = parseLocalDateString(activeDate).getDay();

  const { timed, anytime } = useMemo(() => {
    const withTime: Habit[] = [];
    const withoutTime: Habit[] = [];
    habits.forEach(habit => {
      if (habit.time) withTime.push(habit);
      else withoutTime.push(habit);
    });
    withTime.sort((a, b) => getHabitStartMinutes(a, dayOfWeek) - getHabitStartMinutes(b, dayOfWeek));
    return { timed: withTime, anytime: withoutTime };
  }, [habits, dayOfWeek]);

  const bounds = useMemo(() => {
    const map = new Map<string, { minStart: number; maxEnd: number }>();
    timed.forEach((habit, index) => {
      const start = getHabitStartMinutes(habit, dayOfWeek);
      const end = getHabitEndMinutes(habit, dayOfWeek);
      const prev = timed[index - 1];
      const next = timed[index + 1];
      const prevEnd = prev ? getHabitEndMinutes(prev, dayOfWeek) : 0;
      const nextStart = next ? getHabitStartMinutes(next, dayOfWeek) : 23 * 60 + 59;
      map.set(habit.id, {
        minStart: prev && prevEnd <= start ? prevEnd : 0,
        maxEnd: next && nextStart >= end ? nextStart : 23 * 60 + 59,
      });
    });
    return map;
  }, [timed, dayOfWeek]);

  const nowMinutes = useNowMinutes();
  const dayEnd = 23 * 60 + 59;
  const nowLabel = minutesToTimeString(nowMinutes);
  const firstStart = timed.length > 0 ? getHabitStartMinutes(timed[0], dayOfWeek) : dayEnd;
  const lastEnd = timed.reduce((latest, habit) => Math.max(latest, getHabitEndMinutes(habit, dayOfWeek)), 0);

  const freeGap = (key: string, showNow: boolean, startMin: number, endMin: number, grow = false) => (
    <Pressable
      key={key}
      onPress={() => {
        if (endMin - startMin >= 5) onCreateInGap?.(startMin, endMin);
      }}
      style={[styles.freeSlot, grow && styles.freeSlotGrow]}
    >
      <View style={[styles.freeBox, grow ? styles.freeBoxGrow : styles.freeBoxFixed]} />
      {showNow && (
        <View ref={nowAnchorRef} collapsable={false} pointerEvents="none" style={styles.nowOverlay}>
          <View style={styles.nowFlag}>
            <Text style={styles.nowFlagText} numberOfLines={1}>{nowLabel}</Text>
          </View>
          <View style={styles.nowDot} />
          <View style={styles.nowLine} />
        </View>
      )}
    </Pressable>
  );

  const heldAnytime = anytime.some((habit) => habit.id === editId);

  return (
    <View style={styles.timeline}>
      <View
        pointerEvents="none"
        style={[
          styles.spine,
          { backgroundColor: theme.colors.border, left: SPINE_LEFT },
        ]}
      />

      <View style={styles.hourHeader}>
        <Text numberOfLines={1} style={[styles.hourLabel, { color: theme.colors.textMuted }]}>
          00:00
        </Text>
        <View style={[styles.hourTick, { backgroundColor: theme.colors.border }]} />
      </View>

      {timed.length === 0
        ? freeGap('span', isToday, 0, dayEnd, true)
        : firstStart > 0 && freeGap('lead', isToday && nowMinutes < firstStart, 0, firstStart)}

      {timed.map((habit, index) => {
        const start = getHabitStartMinutes(habit, dayOfWeek);
        const end = getHabitEndMinutes(habit, dayOfWeek);
        const prev = index > 0 ? timed[index - 1] : undefined;
        const next = index < timed.length - 1 ? timed[index + 1] : undefined;
        const prevEnd = prev ? getHabitEndMinutes(prev, dayOfWeek) : 0;
        const nextStart = next ? getHabitStartMinutes(next, dayOfWeek) : dayEnd;
        const overlapsAbove = !!prev && start < prevEnd;
        const joinedAbove = !!prev && prevEnd === start;
        const joinedBelow = !!next && end === nextStart;
        const nowInGap = isToday && !!prev && !joinedAbove && !overlapsAbove && nowMinutes >= prevEnd && nowMinutes < start;
        const nowInCard = isToday && nowMinutes >= start && nowMinutes < end;
        const nowCardTop = end > start ? ((nowMinutes - start) / (end - start)) * 76 : 0;
        const hideStart = !!dragEdge && (
          (dragEdge.id === habit.id && dragEdge.edge === 'start')
          || (dragEdge.id === prev?.id && dragEdge.edge === 'end' && joinedAbove)
        );
        const hideEnd = !!dragEdge && (
          (dragEdge.id === habit.id && dragEdge.edge === 'end')
          || (dragEdge.id === next?.id && dragEdge.edge === 'start' && joinedBelow)
        );
        const selected = selectedId === habit.id;
        return (
          <React.Fragment key={habit.id}>
            {prev && !joinedAbove && !overlapsAbove && freeGap(`gap-${habit.id}`, nowInGap, prevEnd, start)}
            <View style={[selected ? styles.selectedHabit : undefined, editId === habit.id && styles.heldItem]}>
            <View style={[styles.itemWrap, !joinedBelow && !(index === timed.length - 1 && anytime.length === 0) && styles.itemGap]}>
              {nowInCard && (
                <View ref={nowAnchorRef} collapsable={false} pointerEvents="none" style={[styles.nowOnCard, { top: nowCardTop - 11 }]}>
                  <View style={styles.nowFlag}>
                    <Text style={styles.nowFlagText} numberOfLines={1}>{nowLabel}</Text>
                  </View>
                  <View style={styles.nowDot} />
                  <View style={styles.nowLine} />
                </View>
              )}
              {start > 0 && !hideStart && (
                <View pointerEvents="none" style={[styles.joinStamp, styles.stampTop]}>
                  <Text numberOfLines={1} style={[styles.hourLabel, { color: theme.colors.text }]}>
                    {minutesToTimeString(start)}
                  </Text>
                  <View style={[styles.hourTick, { backgroundColor: theme.colors.border }]} />
                </View>
              )}
              {!joinedBelow && end < dayEnd && !hideEnd && (
                <View pointerEvents="none" style={[styles.joinStamp, styles.stampBottom]}>
                  <Text numberOfLines={1} style={[styles.hourLabel, { color: theme.colors.text }]}>
                    {minutesToTimeString(end)}
                  </Text>
                  <View style={[styles.hourTick, { backgroundColor: theme.colors.border }]} />
                </View>
              )}
              <ExpandableHabitItem
                habit={habit}
                activeDate={activeDate}
                selected={selectedId === habit.id}
                onSelect={() => {
                  setEditId(null);
                  setSelectedId(current => current === habit.id ? null : habit.id);
                }}
                minStart={bounds.get(habit.id)?.minStart ?? 0}
                maxEnd={bounds.get(habit.id)?.maxEnd ?? dayEnd}
                joinedAbove={joinedAbove}
                joinedBelow={joinedBelow}
                isLast={index === timed.length - 1 && anytime.length === 0}
                onSetCompleted={onSetCompleted}
                onViewDetails={() => onViewDetails(habit)}
                onEdit={() => onEditHabit(habit.id)}
                onDelete={() => onDeleteHabit(habit.id)}
                revealed={editId === habit.id}
                onReveal={() => setEditId(habit.id)}
                onDismiss={() => setEditId(null)}
                onUpdateHabit={onUpdateHabit}
                onDragActive={(active, edge) => {
                  onDragActive?.(active);
                  setDragEdge(active && edge ? { id: habit.id, edge } : null);
                }}
              />
            </View>
            </View>
          </React.Fragment>
        );
      })}

      {anytime.length > 0 && (
        <View style={[styles.hourBlock, heldAnytime && styles.heldItem]}>
          <View style={styles.hourHeader} onTouchEnd={heldAnytime ? () => setEditId(null) : undefined}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[styles.hourLabel, { color: theme.colors.textMuted }]}
            >
              Anytime
            </Text>
            <View style={[styles.hourTick, { backgroundColor: theme.colors.border }]} />
            <View style={[styles.hourRule, { backgroundColor: theme.colors.border }]} />
          </View>
          {anytime.map((habit, index) => (
            <View key={habit.id} style={[styles.itemWrap, index !== anytime.length - 1 && styles.itemGap, editId === habit.id && styles.heldItem]}>
              <ExpandableHabitItem
                habit={habit}
                activeDate={activeDate}
                selected={selectedId === habit.id}
                onSelect={() => {
                  setEditId(null);
                  setSelectedId(current => current === habit.id ? null : habit.id);
                }}
                isLast={index === anytime.length - 1}
                onSetCompleted={onSetCompleted}
                onViewDetails={() => onViewDetails(habit)}
                onEdit={() => onEditHabit(habit.id)}
                onDelete={() => onDeleteHabit(habit.id)}
                revealed={editId === habit.id}
                onReveal={() => setEditId(habit.id)}
                onDismiss={() => setEditId(null)}
                onUpdateHabit={onUpdateHabit}
              />
            </View>
          ))}
        </View>
      )}

      {timed.length > 0 && lastEnd < dayEnd && freeGap('trail', isToday && nowMinutes >= lastEnd, lastEnd, dayEnd, true)}

      <View style={styles.dayEnd}>
        <Text numberOfLines={1} style={[styles.hourLabel, { color: theme.colors.textMuted }]}>
          {minutesToTimeString(dayEnd)}
        </Text>
        <View style={[styles.hourTick, { backgroundColor: theme.colors.border }]} />
      </View>
      {editId ? (
        <Pressable
          style={styles.menuDismiss}
          onPress={() => setEditId(null)}
          accessibilityLabel="Close habit menu"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  timeline: {
    position: 'relative',
    flexGrow: 1,
  },
  dayEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 28,
    paddingTop: 12,
  },
  spine: {
    position: 'absolute',
    top: 16,
    bottom: 20,
    width: StyleSheet.hairlineWidth,
    zIndex: 0,
  },
  hourBlock: {
    marginBottom: 0,
  },
  hourHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 28,
  },
  hourLabel: {
    width: TIME_W,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  hourTick: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginLeft: 4,
    zIndex: 1,
  },
  freeSlot: {
    marginLeft: BOX_LEFT,
    position: 'relative',
    zIndex: 2,
    overflow: 'visible',
  },
  freeSlotGrow: {
    flexGrow: 1,
  },
  freeBox: {
    backgroundColor: 'transparent',
    position: 'relative',
  },
  freeBoxFixed: {
    height: 36,
  },
  freeBoxGrow: {
    flexGrow: 1,
    minHeight: 36,
  },
  nowOverlay: {
    position: 'absolute',
    left: -BOX_LEFT,
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 6,
  },
  hourRule: {
    flex: 1,
    height: 2,
    marginLeft: -(AXIS / 2),
    borderRadius: 1,
    opacity: 0.55,
  },
  nowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 22,
    zIndex: 3,
  },
  nowOnCard: {
    position: 'absolute',
    left: -CARD_LEFT,
    right: 0,
    height: 22,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 6,
  },
  nowFlag: {
    width: TIME_W,
    alignItems: 'flex-end',
    justifyContent: 'center',
    overflow: 'visible',
  },
  nowFlagText: {
    color: NOW_COLOR,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  nowDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: NOW_COLOR,
    marginLeft: 4,
    zIndex: 4,
  },
  nowLine: {
    flex: 1,
    height: 3,
    marginLeft: 4,
    borderRadius: 1.5,
    backgroundColor: NOW_COLOR,
  },
  itemWrap: {
    marginLeft: CARD_LEFT,
    position: 'relative',
    zIndex: 2,
    overflow: 'visible',
  },
  itemGap: {
    marginBottom: 8,
  },
  heldItem: {
    zIndex: 50,
    elevation: 50,
  },
  menuDismiss: {
    position: 'absolute',
    left: -48,
    right: -48,
    top: -180,
    bottom: -320,
    zIndex: 35,
    elevation: 35,
  },
  selectedHabit: {
    zIndex: 30,
    elevation: 30,
    paddingTop: 18,
    paddingBottom: 18,
    marginTop: -18,
    marginBottom: -18,
  },
  joinStamp: {
    position: 'absolute',
    left: -CARD_LEFT,
    width: TIME_W + AXIS,
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 5,
  },
  stampTop: {
    top: -14,
  },
  stampBottom: {
    bottom: -14,
  },
});
