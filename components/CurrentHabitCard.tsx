import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import { AudioService } from '../utils/audioService';
import {
  formatHabitTimeRange,
  getCompletionForDate,
  getHabitDayClock,
  getHabitEndMinutes,
  getHabitStartMinutes,
  getSubTaskCompletionCount,
  getTodayString,
  habitHasCounter,
  habitHasSubTasks,
  habitHasTimer,
  isHabitCompleted,
  minutesToTimeString,
  parseLocalDateString,
  pickFlowHabit,
} from '../utils/habitHelpers';

function secondsFromMidnight(date = new Date()) {
  return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
}

function formatClock(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatTimer(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function CurrentHabitCard({
  habits,
  onUpdateHabit,
}: {
  habits: Habit[];
  onUpdateHabit: (habit: Habit) => void;
}) {
  const { theme } = useAppTheme();
  const today = getTodayString();
  const weekday = parseLocalDateString(today).getDay();
  const [nowSeconds, setNowSeconds] = useState(secondsFromMidnight);
  const pick = useMemo(
    () => pickFlowHabit(habits, today, Math.floor(nowSeconds / 60)),
    [habits, today, nowSeconds],
  );
  const habit = pick?.habit ?? null;
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const habitRef = useRef(habit);
  habitRef.current = habit;

  useEffect(() => {
    const tick = () => setNowSeconds(secondsFromMidnight());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setTimerRunning(false);
    setTimerSeconds(0);
  }, [habit?.id, today]);

  const dayCompletion = habit ? getCompletionForDate(habit, today) : null;

  useEffect(() => {
    if (timerRunning && timerSeconds > 0) {
      timerRef.current = setTimeout(() => {
        setTimerSeconds((value) => value - 1);
      }, 1000);
    } else if (timerRunning && timerSeconds === 0 && habitRef.current) {
      const active = habitRef.current;
      setTimerRunning(false);
      if (active.timerConfig?.soundEnabled) {
        AudioService.playHabitCompletion();
      }
      const completion = getCompletionForDate(active, today);
      onUpdateHabit({
        ...active,
        completions: {
          ...active.completions,
          [today]: {
            ...completion,
            timerCompleted: true,
            completed: true,
            completedAt: new Date().toISOString(),
          },
        },
      });
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [timerRunning, timerSeconds, onUpdateHabit, today]);

  const shell = [
    styles.card,
    {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.border,
    },
  ];

  if (!habit || !pick) {
    return (
      <View style={shell}>
        <View style={[styles.accent, { backgroundColor: theme.colors.primary }]} />
        <View style={styles.emptyWrap}>
          <Text style={[styles.kicker, { color: theme.colors.textMuted }]}>Now</Text>
          <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No habit right now</Text>
          <Text style={[styles.emptyCopy, { color: theme.colors.textMuted }]}>
            The next scheduled habit will appear here.
          </Text>
        </View>
      </View>
    );
  }

  const clock = getHabitDayClock(habit, weekday);
  const startMinutes = clock.time ? getHabitStartMinutes(habit, weekday) : null;
  const endMinutes = clock.time ? getHabitEndMinutes(habit, weekday) : null;
  const remainingHabitSeconds =
    pick.phase === 'now' && endMinutes != null
      ? endMinutes * 60 - nowSeconds
      : pick.phase === 'next' && startMinutes != null
        ? startMinutes * 60 - nowSeconds
        : null;
  const remainingLabel =
    remainingHabitSeconds == null
      ? null
      : pick.phase === 'next'
        ? 'Starts in'
        : 'Left';
  const remainingValue = remainingHabitSeconds == null ? null : formatClock(remainingHabitSeconds);
  const timeLabel = clock.time
    ? `${clock.time} – ${clock.endTime || minutesToTimeString(endMinutes ?? getHabitEndMinutes(habit, weekday))}`
    : formatHabitTimeRange(habit);
  const completed = isHabitCompleted(habit, today);
  const subTaskProgress = getSubTaskCompletionCount(habit, today);
  const showTimer = habitHasTimer(habit);
  const showTasks = habitHasSubTasks(habit);
  const showCounter = habitHasCounter(habit);
  const accent = habit.color || theme.colors.primary;

  const writeCompletion = (next: typeof dayCompletion) => {
    if (!next) return;
    onUpdateHabit({
      ...habit,
      completions: {
        ...habit.completions,
        [today]: next,
      },
    });
  };

  const toggleSubTask = (subTaskId: string) => {
    if (!dayCompletion) return;
    const wasCompleted = dayCompletion.completed;
    const updated = {
      ...dayCompletion,
      subTasks: {
        ...dayCompletion.subTasks,
        [subTaskId]: !dayCompletion.subTasks?.[subTaskId],
      },
    };
    if (habit.requireAllSubTasks && habit.subTasks) {
      const done = habit.subTasks.filter((task) => updated.subTasks[task.id]);
      if (done.length === habit.subTasks.length) {
        updated.completed = true;
        updated.completedAt = new Date().toISOString();
        if (!wasCompleted) AudioService.playHabitCompletion();
      }
    }
    writeCompletion(updated);
  };

  const changeCounter = (increment: number) => {
    if (!dayCompletion) return;
    const wasCompleted = dayCompletion.completed;
    const value = Math.max(0, (dayCompletion.counterValue || 0) + increment);
    const updated = { ...dayCompletion, counterValue: value };
    if (habit.counterConfig?.enabled && value >= habit.counterConfig.target) {
      updated.completed = true;
      updated.completedAt = new Date().toISOString();
      if (!wasCompleted) AudioService.playHabitCompletion();
    }
    writeCompletion(updated);
  };

  const startTimer = () => {
    if (!habit.timerConfig?.enabled) return;
    setTimerSeconds(habit.timerConfig.duration * 60);
    setTimerRunning(true);
  };

  return (
    <View style={shell}>
      <View style={[styles.accent, { backgroundColor: accent }]} />
      <View style={styles.body}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={[styles.kicker, { color: theme.colors.textMuted }]}>
              {pick.phase === 'now' ? 'Now' : 'Next'}
              {completed ? '  ·  Done' : ''}
            </Text>
            <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={2}>
              {habit.name}
            </Text>
            {timeLabel ? (
              <Text style={[styles.meta, { color: theme.colors.textMuted }]}>{timeLabel}</Text>
            ) : null}
          </View>
          {remainingValue ? (
            <View style={[styles.remain, { backgroundColor: theme.colors.primarySoft }]}>
              <Text style={[styles.remainKicker, { color: theme.colors.primary }]}>{remainingLabel}</Text>
              <Text style={[styles.remainValue, { color: theme.colors.primary }]}>{remainingValue}</Text>
            </View>
          ) : null}
        </View>

        {showTimer ? (
          <View style={[styles.timerBlock, { backgroundColor: theme.colors.surfaceAlt }]}>
            <View>
              <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>Timer</Text>
              <Text style={[styles.timerValue, { color: theme.colors.text }]}>
                {timerRunning || timerSeconds > 0
                  ? formatTimer(timerSeconds)
                  : formatTimer((habit.timerConfig?.duration ?? 0) * 60)}
              </Text>
            </View>
            {timerRunning ? (
              <Pressable
                style={[styles.timerBtn, { backgroundColor: '#B42318' }]}
                onPress={() => {
                  setTimerRunning(false);
                  setTimerSeconds(0);
                }}
                accessibilityLabel="Stop timer"
              >
                <Text style={styles.timerBtnText}>Stop</Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.timerBtn, { backgroundColor: accent }]}
                onPress={startTimer}
                accessibilityLabel="Start timer"
              >
                <Text style={styles.timerBtnText}>Start</Text>
              </Pressable>
            )}
          </View>
        ) : null}

        {showTasks ? (
          <ScrollView
            style={styles.extras}
            contentContainerStyle={styles.extrasContent}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.block}>
              <View style={styles.blockHead}>
                <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>Tasks</Text>
                <Text style={[styles.progress, { color: theme.colors.textMuted }]}>
                  {subTaskProgress.completed}/{subTaskProgress.total}
                </Text>
              </View>
              {habit.subTasks!.map((task) => {
                const done = !!dayCompletion?.subTasks?.[task.id];
                return (
                  <Pressable
                    key={task.id}
                    style={[styles.taskRow, { backgroundColor: theme.colors.bg }]}
                    onPress={() => toggleSubTask(task.id)}
                    accessibilityLabel={task.title}
                  >
                    <Ionicons
                      name={done ? 'checkmark-circle' : 'ellipse-outline'}
                      size={20}
                      color={done ? accent : theme.colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.taskText,
                        { color: done ? theme.colors.textMuted : theme.colors.text },
                        done && styles.taskDone,
                      ]}
                      numberOfLines={1}
                    >
                      {task.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : (
          <View style={styles.spacer} />
        )}

        {showCounter ? (
          <View style={[styles.counterBlock, { backgroundColor: theme.colors.bg }]}>
            <View>
              <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>
                {habit.counterConfig!.unit}
              </Text>
              <Text style={[styles.counterMeta, { color: theme.colors.text }]}>
                {dayCompletion?.counterValue || 0} / {habit.counterConfig!.target}
              </Text>
            </View>
            <View style={styles.counterControls}>
              <Pressable
                style={[styles.counterBtn, { borderColor: accent }]}
                onPress={() => changeCounter(-1)}
                accessibilityLabel="Decrease counter"
              >
                <Ionicons name="remove" size={18} color={accent} />
              </Pressable>
              <Text style={[styles.counterValue, { color: theme.colors.text }]}>
                {dayCompletion?.counterValue || 0}
              </Text>
              <Pressable
                style={[styles.counterBtn, { borderColor: accent }]}
                onPress={() => changeCounter(1)}
                accessibilityLabel="Increase counter"
              >
                <Ionicons name="add" size={18} color={accent} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    borderWidth: 1,
    borderRadius: 18,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  accent: {
    width: 5,
  },
  body: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 18,
    justifyContent: 'space-between',
    gap: 16,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 26,
    fontWeight: '700',
    fontFamily: 'Fraunces_600SemiBold',
  },
  emptyCopy: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
  },
  headText: {
    flex: 1,
    minWidth: 0,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  name: {
    marginTop: 6,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    fontFamily: 'Fraunces_600SemiBold',
  },
  meta: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '600',
  },
  remain: {
    minWidth: 108,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'flex-end',
  },
  remainKicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  remainValue: {
    marginTop: 2,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  timerBlock: {
    marginTop: 0,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  timerValue: {
    marginTop: 4,
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  timerBtn: {
    minWidth: 84,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  timerBtnText: {
    color: '#FFFEF8',
    fontSize: 14,
    fontWeight: '700',
  },
  extras: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 0,
    marginTop: 0,
  },
  extrasContent: {
    gap: 10,
    paddingBottom: 4,
  },
  block: {
    gap: 8,
  },
  blockHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progress: {
    fontSize: 12,
    fontWeight: '700',
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  taskText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  taskDone: {
    textDecorationLine: 'line-through',
  },
  counterBlock: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  counterMeta: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: '700',
  },
  counterControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  counterBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterValue: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
  },
  spacer: {
    flex: 1,
  },
});
