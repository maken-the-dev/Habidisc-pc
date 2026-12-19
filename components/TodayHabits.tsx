import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';
import { compareTodosByUpcoming, filterTodosForFlow, getDayOfWeek, getTodayString, isHabitCompleted, isHabitScheduledForDay, isTodo, parseLocalDateString } from '../utils/habitHelpers';
import { TodoComposer, TodoDraft } from './TodoComposer';


interface TodayHabitsProps {
  habits: Habit[];
  onToggle: (habitId: string, date?: string) => void;
  onUpdateHabit: (habit: Habit) => void;
  onCreateTodo: (draft: TodoDraft) => void;
  onDelete: (habitId: string) => void;
  onOpenList: () => void;
  composeRequest?: number;
  listRequest?: number;
}


function parseHex(input: string): { r: number; g: number; b: number } | null {
  const raw = input.trim().replace('#', '');
  const hex = raw.length === 3 ? raw.split('').map((char) => char + char).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  const value = parseInt(hex, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((channel) => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, '0')).join('')}`;
}

function mix(hex: string, toward: { r: number; g: number; b: number }, amount: number, fallback: string) {
  const rgb = parseHex(hex);
  if (!rgb) return fallback;
  return toHex(
    Math.round(rgb.r + (toward.r - rgb.r) * amount),
    Math.round(rgb.g + (toward.g - rgb.g) * amount),
    Math.round(rgb.b + (toward.b - rgb.b) * amount),
  );
}

function habitColor(hex: string) {
  const rgb = parseHex(hex);
  return rgb ? toHex(rgb.r, rgb.g, rgb.b) : '#6E9468';
}

function paleColor(hex: string) {
  return mix(habitColor(hex), { r: 246, g: 241, b: 230 }, 0.72, '#F3EEE6');
}

function clockMinutes(time?: string): number | null {
  if (!time || !time.includes(':')) return null;
  const [hours, minutes] = time.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

function markDate(habit: Habit, today: string) {
  return habit.dueDate && habit.frequency !== 'weekly' ? habit.dueDate : today;
}

function isTodayItem(habit: Habit, today: string, weekday: number) {
  if (habit.dueDate && habit.frequency !== 'weekly') return habit.dueDate === today;
  if (habit.dueDate && habit.frequency === 'weekly') return isHabitScheduledForDay(habit, weekday);
  return true;
}

function isOverdue(habit: Habit, today: string, now: number, weekday: number) {
  if (isHabitCompleted(habit, markDate(habit, today))) return false;
  if (habit.dueDate && habit.frequency !== 'weekly' && habit.dueDate < today) return true;
  if (!isTodayItem(habit, today, weekday)) return false;
  const minutes = clockMinutes(habit.time);
  return minutes != null && now > minutes;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDueDate(dateStr: string) {
  const date = parseLocalDateString(dateStr);
  const month = MONTH_SHORT[date.getMonth()];
  const day = date.getDate();
  const year = date.getFullYear();
  const thisYear = new Date().getFullYear();
  return year === thisYear ? `${month} ${day}` : `${month} ${day} '${String(year).slice(-2)}`;
}

function formatShortDueTime(time?: string) {
  const minutes = clockMinutes(time);
  if (minutes == null) return '';
  const hour24 = Math.floor(minutes / 60);
  const min = minutes % 60;
  const mer = hour24 >= 12 ? 'p' : 'a';
  const hour12 = hour24 % 12 || 12;
  if (min === 0) return `${hour12}${mer}`;
  return `${hour12}:${String(min).padStart(2, '0')}${mer}`;
}

function dueMoment(habit: Habit) {
  const date = parseLocalDateString(habit.dueDate || getTodayString());
  const minutes = clockMinutes(habit.time);
  if (minutes == null) date.setHours(23, 59, 0, 0);
  else date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return date;
}

function relativeDueLeft(habit: Habit, overdue: boolean) {
  if (overdue) return 'late';
  const left = dueMoment(habit).getTime() - Date.now();
  if (left < 0) return 'late';
  const totalHours = Math.floor(left / 3600000);
  if (totalHours < 1) return '<1h';
  if (totalHours < 24) return `${totalHours}h`;
  const days = Math.floor(totalHours / 24);
  return `${days}d`;
}

function rowNote(habit: Habit, _today: string, overdue: boolean, done: boolean) {
  if (!habit.dueDate) return null;
  const date = formatShortDueDate(habit.dueDate);
  const clock = formatShortDueTime(habit.time);
  const when = clock ? `${date} · ${clock}` : date;
  if (done) return when;
  return `${when} · ${relativeDueLeft(habit, overdue)}`;
}

function draftFromHabit(habit: Habit): TodoDraft {
  return {
    name: habit.name,
    color: habit.color,
    flagged: !!habit.flagged,
    dueDate: habit.dueDate,
    time: habit.time,
    scheduleDays: habit.scheduleDays?.length ? habit.scheduleDays : [getDayOfWeek()],
    repeat: habit.frequency === 'weekly' ? 'weekly' : 'once',
    reminder: !!habit.time && habit.notificationConfig?.mode !== 'silent',
    soundAlert: !!habit.soundAlert || habit.notificationConfig?.mode === 'alarm',
  };
}

function pulse(kind: 'hold' | 'press' | 'delete') {
  if (Platform.OS === 'android') {
    const effect = kind === 'hold'
      ? Haptics.AndroidHaptics.Long_Press
      : kind === 'delete'
        ? Haptics.AndroidHaptics.Reject
        : Haptics.AndroidHaptics.Context_Click;
    Haptics.performAndroidHapticsAsync(effect).catch(() => {});
    return;
  }
  const style = kind === 'delete'
    ? Haptics.ImpactFeedbackStyle.Heavy
    : kind === 'hold'
      ? Haptics.ImpactFeedbackStyle.Medium
      : Haptics.ImpactFeedbackStyle.Light;
  Haptics.impactAsync(style).catch(() => {});
}

function SwipeTodoRow({
  revealed,
  onReveal,
  onDismiss,
  onEdit,
  onDelete,
  children,
}: {
  revealed: boolean;
  onReveal: () => void;
  onDismiss: () => void;
  onEdit: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  const edit = useSharedValue(0);
  const leaving = useSharedValue(0);
  const rowHeight = useSharedValue(0);
  const revealedRef = useRef(revealed);
  const onRevealRef = useRef(onReveal);
  const onDismissRef = useRef(onDismiss);
  const onEditRef = useRef(onEdit);
  const onDeleteRef = useRef(onDelete);
  revealedRef.current = revealed;
  onRevealRef.current = onReveal;
  onDismissRef.current = onDismiss;
  onEditRef.current = onEdit;
  onDeleteRef.current = onDelete;

  useEffect(() => {
    edit.value = withTiming(revealed ? 1 : 0, { duration: 220 });
  }, [edit, revealed]);

  const gesture = useMemo(() => {
    const hold = Gesture.LongPress()
      .minDuration(600)
      .maxDistance(28)
      .onStart(() => {
        runOnJS(commitHold)();
      });
    const tap = Gesture.Tap()
      .maxDuration(250)
      .onEnd(() => {
        runOnJS(dismissHold)();
      });
    return Gesture.Exclusive(hold, tap);

    function commitHold() {
      pulse('hold');
      onRevealRef.current();
    }
    function dismissHold() {
      if (revealedRef.current) onDismissRef.current();
    }
  }, []);

  const shrink = useAnimatedStyle(() => ({ marginRight: edit.value * 76 }));
  const editFade = useAnimatedStyle(() => ({ opacity: edit.value }));
  const leaveStyle = useAnimatedStyle(() => ({
    opacity: 1 - leaving.value,
    transform: [{ translateX: -leaving.value * 140 }],
    height: rowHeight.value > 0 ? Math.max(0, rowHeight.value * (1 - leaving.value)) : undefined,
    marginBottom: 4 * (1 - leaving.value),
  }));

  return (
    <Animated.View
      onLayout={(event) => {
        if (leaving.value === 0) rowHeight.value = event.nativeEvent.layout.height;
      }}
      style={[styles.swipeRoot, revealed && styles.swipeRaised, leaveStyle]}
    >
      <View>
        <View style={styles.actionSlot} pointerEvents={revealed ? 'auto' : 'none'}>
          <Animated.View style={[styles.actionEdit, editFade]}>
            <Pressable style={styles.actionHit} onPress={() => { pulse('press'); onEditRef.current(); }} accessibilityRole="button" accessibilityLabel="Edit to-do">
              <Ionicons name="pencil" size={16} color="#1A1A1A" />
            </Pressable>
          </Animated.View>
          <Animated.View style={[styles.actionDelete, editFade]}>
            <Pressable
              style={styles.actionHit}
              onPress={() => {
                if (leaving.value > 0) return;
                pulse('delete');
                leaving.value = withTiming(1, { duration: 240 }, (finished) => {
                  if (finished) runOnJS(onDeleteRef.current)();
                });
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete to-do"
            >
              <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
            </Pressable>
          </Animated.View>
        </View>
        <GestureDetector gesture={gesture}>
          <Animated.View style={shrink}>{children}</Animated.View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
}

function Header({
  large,
  title = "Today's Habits",
  icon = 'calendar-outline',
  count,
  onOpenList,
  onExpand,
  onClose,
  onAdd,
}: {
  large?: boolean;
  title?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  count?: string;
  onOpenList?: () => void;
  onExpand?: () => void;
  onClose?: () => void;
  onAdd?: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.head}>
      <View style={styles.titleRow}>
        <Ionicons name={icon} size={large ? 16 : 15} color={theme.colors.text} />
        <Text
          numberOfLines={1}
          style={[styles.title, { color: theme.colors.text, fontSize: large ? 16 : 14 }]}
        >
          {title}
        </Text>
      </View>
      <View style={styles.countRow}>
        {count && onOpenList ? (
          <Pressable onPress={onOpenList} hitSlop={6} accessibilityRole="button">
            <Text
              numberOfLines={1}
              style={[styles.count, { color: theme.colors.textMuted, fontSize: large ? 12 : 11 }]}
            >
              {count}
            </Text>
          </Pressable>
        ) : null}
        {onExpand ? (
          <Pressable
            onPress={onExpand}
            hitSlop={8}
            style={styles.pinHit}
            accessibilityRole="button"
            accessibilityLabel="Open full to-do list"
          >
            <Ionicons name="expand-outline" size={19} color={theme.colors.text} />
          </Pressable>
        ) : null}
        {onClose ? (
          <Pressable
            onPress={onClose}
            hitSlop={8}
            style={styles.pinHit}
            accessibilityRole="button"
            accessibilityLabel="Close full to-do list"
          >
            <Ionicons name="close" size={22} color={theme.colors.text} />
          </Pressable>
        ) : null}
        {onAdd ? (
          <Pressable onPress={onAdd} hitSlop={8} style={styles.pinHit} accessibilityRole="button" accessibilityLabel="New to-do">
            <Ionicons name="add" size={20} color={theme.colors.text} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

type TodoListBodyProps = {
  expanded?: boolean;
  todos: Habit[];
  openHabits: Habit[];
  doneHabits: Habit[];
  doneOpen: boolean;
  setDoneOpen: React.Dispatch<React.SetStateAction<boolean>>;
  editId: string | null;
  setEditId: React.Dispatch<React.SetStateAction<string | null>>;
  today: string;
  weekday: number;
  nowMinutes: number;
  theme: ReturnType<typeof useAppTheme>['theme'];
  onToggle: (habit: Habit) => void;
  onFlag: (habit: Habit) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (habitId: string) => void;
};

function TodoListBody({
  expanded,
  todos,
  openHabits,
  doneHabits,
  doneOpen,
  setDoneOpen,
  editId,
  setEditId,
  today,
  weekday,
  nowMinutes,
  theme,
  onToggle,
  onFlag,
  onEdit,
  onDelete,
}: TodoListBodyProps) {
  const nameLines = expanded ? 3 : 1;

  return (
    <>
      {editId ? <Pressable style={styles.menuDismiss} onPress={() => setEditId(null)} accessibilityLabel="Close to-do menu" /> : null}
      {todos.length === 0 ? (
        <Text style={[styles.empty, { color: theme.colors.textMuted }]}>No to-do for today</Text>
      ) : openHabits.map((habit) => {
        const overdue = isOverdue(habit, today, nowMinutes, weekday);
        const wash = overdue
          ? mix(habit.color, { r: 251, g: 236, b: 196 }, 0.78, '#FBF3D8')
          : paleColor(habit.color);
        const bar = overdue
          ? mix(habit.color, { r: 176, g: 112, b: 48 }, 0.35, '#C6863A')
          : habitColor(habit.color);
        const note = rowNote(habit, today, overdue, false);
        return (
          <SwipeTodoRow
            key={habit.id}
            revealed={editId === habit.id}
            onReveal={() => setEditId(habit.id)}
            onDismiss={() => setEditId((current) => (current === habit.id ? null : current))}
            onEdit={() => {
              setEditId(null);
              onEdit(habit);
            }}
            onDelete={() => {
              setEditId(null);
              onDelete(habit.id);
            }}
          >
            <Animated.View entering={FadeIn.duration(180)} style={[styles.todo, expanded && styles.todoExpanded, { backgroundColor: wash }]}>
              <View style={[styles.accent, { backgroundColor: bar }]} />
              <View style={styles.todoCopy}>
                <Text style={[styles.todoName, { color: theme.colors.text }]} numberOfLines={nameLines}>{habit.name}</Text>
                {note ? <Text style={styles.todoSub} numberOfLines={expanded ? 2 : 1}>{note}</Text> : null}
              </View>
              {habit.flagged ? (
                <Pressable onPress={() => onFlag(habit)} hitSlop={8} accessibilityLabel="Remove priority">
                  <Ionicons name="flag" size={15} color="#D4534E" />
                </Pressable>
              ) : null}
              <Pressable onPress={() => onToggle(habit)} hitSlop={8} accessibilityLabel={`Complete ${habit.name}`}>
                <View style={[styles.ring, { borderColor: bar }]} />
              </Pressable>
            </Animated.View>
          </SwipeTodoRow>
        );
      })}
      {doneHabits.length > 0 ? (
        <Pressable key="done-head" style={styles.doneHead} onPress={() => setDoneOpen((open) => !open)}>
          <Text style={[styles.doneLabel, { color: theme.colors.textMuted }]}>Done</Text>
          <Text style={[styles.doneCount, { color: theme.colors.text }]}>{doneHabits.length}</Text>
          <Ionicons name={doneOpen ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textMuted} />
        </Pressable>
      ) : null}
      {doneOpen ? doneHabits.map((habit) => (
        <SwipeTodoRow
          key={habit.id}
          revealed={editId === habit.id}
          onReveal={() => setEditId(habit.id)}
          onDismiss={() => setEditId((current) => (current === habit.id ? null : current))}
          onEdit={() => {
            setEditId(null);
            onEdit(habit);
          }}
          onDelete={() => {
            setEditId(null);
            onDelete(habit.id);
          }}
        >
          <Animated.View entering={FadeIn.duration(180)} style={[styles.todo, styles.todoDone, expanded && styles.todoExpanded]}>
            <View style={[styles.accent, styles.accentDone]} />
            <View style={styles.todoCopy}>
              <Text style={[styles.todoName, styles.todoNameDone]} numberOfLines={nameLines}>{habit.name}</Text>
              {rowNote(habit, today, false, true) ? (
                <Text style={styles.todoSub} numberOfLines={expanded ? 2 : 1}>{rowNote(habit, today, false, true)}</Text>
              ) : null}
            </View>
            <Pressable onPress={() => onToggle(habit)} hitSlop={8} accessibilityLabel={`Mark ${habit.name} not done`}>
              <View style={styles.ringFilled}>
                <Ionicons name="checkmark" size={13} color="#FFFcf8" />
              </View>
            </Pressable>
          </Animated.View>
        </SwipeTodoRow>
      )) : null}
    </>
  );
}

export function TodayHabits({ habits, onToggle, onUpdateHabit, onCreateTodo, onDelete, onOpenList, composeRequest = 0, listRequest = 0 }: TodayHabitsProps) {
  const { theme } = useAppTheme();
  const { height, short, insets, navBaseHeight } = useDeviceLayout();
  const cardHeight = useMemo(() => {
    const level = short ? 104 : 116;
    const room = height - insets.top - insets.bottom - level - navBaseHeight - 96;
    return Math.round(Math.min(Math.max(room * 0.4, 148), short ? 164 : 188));
  }, [height, insets.bottom, insets.top, navBaseHeight, short]);
  const today = getTodayString();
  const weekday = getDayOfWeek();
  const [nowMinutes, setNowMinutes] = useState(() => {
    const clock = new Date();
    return clock.getHours() * 60 + clock.getMinutes();
  });
  const [doneOpen, setDoneOpen] = useState(false);
  const [fullPageOpen, setFullPageOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const todos = useMemo(
    () => filterTodosForFlow(habits, today, weekday),
    [habits, today, weekday],
  );
  const openHabits = todos
    .filter((habit) => !isHabitCompleted(habit, markDate(habit, today)))
    .sort(compareTodosByUpcoming);
  const doneHabits = todos
    .filter((habit) => isHabitCompleted(habit, markDate(habit, today)))
    .sort(compareTodosByUpcoming);

  useEffect(() => {
    const id = setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const seenCompose = useRef(0);
  useEffect(() => {
    if (!composeRequest || composeRequest === seenCompose.current) return;
    seenCompose.current = composeRequest;
    setEditingHabit(null);
    setEditId(null);
    setComposerOpen(true);
  }, [composeRequest]);

  const seenList = useRef(0);
  useEffect(() => {
    if (!listRequest || listRequest === seenList.current) return;
    seenList.current = listRequest;
    setComposerOpen(false);
    setEditingHabit(null);
    setEditId(null);
  }, [listRequest]);

  const toggle = (habit: Habit) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
    const date = markDate(habit, today);
    if (!isHabitCompleted(habit, date)) setDoneOpen(true);
    onToggle(habit.id, date);
  };

  const flag = (habit: Habit) => {
    Haptics.selectionAsync().catch(() => {});
    onUpdateHabit({ ...habit, flagged: !habit.flagged });
  };

  const openComposer = (habit?: Habit | null) => {
    setEditingHabit(habit ?? null);
    setEditId(null);
    setComposerOpen(true);
    setFullPageOpen(false);
  };

  const openFullPage = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setEditId(null);
    setFullPageOpen(true);
  };

  const listBodyProps: TodoListBodyProps = {
    todos,
    openHabits,
    doneHabits,
    doneOpen,
    setDoneOpen,
    editId,
    setEditId,
    today,
    weekday,
    nowMinutes,
    theme,
    onToggle: toggle,
    onFlag: flag,
    onEdit: (habit) => openComposer(habit),
    onDelete,
  };

  return (
    <View>
      <View style={[styles.shadow, { backgroundColor: theme.colors.surface }]}>
      <View style={[styles.frame, { height: cardHeight }]}>
              <View style={[styles.listCard, composerOpen && styles.listCardCompose, { backgroundColor: composerOpen ? '#FBF6E8' : theme.colors.surface }]}>
                {composerOpen ? (
                  <TodoComposer
                    seed={editingHabit ? draftFromHabit(editingHabit) : null}
                    onClose={() => {
                      setComposerOpen(false);
                      setEditingHabit(null);
                    }}
                    onDone={(draft) => {
                      if (editingHabit) {
                        onUpdateHabit({
                          ...editingHabit,
                          name: draft.name,
                          color: draft.color,
                          flagged: draft.flagged,
                          dueDate: draft.dueDate,
                          time: draft.time || '',
                          frequency: draft.repeat === 'once' ? 'once' : 'weekly',
                          scheduleDays: draft.scheduleDays,
                          soundAlert: draft.soundAlert,
                          kind: 'todo',
                          notificationConfig: !draft.reminder
                            ? { mode: 'silent' }
                            : { mode: draft.soundAlert ? 'alarm' : 'notification' },
                        });
                      } else {
                        onCreateTodo(draft);
                      }
                      setComposerOpen(false);
                      setEditingHabit(null);
                    }}
                  />
                ) : (
                <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} style={styles.listBody}>
                <Header
                  large
                  title="To-do"
                  icon="checkbox-outline"
                  onExpand={openFullPage}
                  onAdd={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
                    openComposer(null);
                  }}
                />
                <ScrollView
                  style={styles.listScroll}
                  contentContainerStyle={[styles.listContent, styles.listFill]}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                  onScrollBeginDrag={() => setEditId(null)}
                >
                  <TodoListBody {...listBodyProps} />
                </ScrollView>
                </Animated.View>
                )}
              </View>
      </View>
      </View>

      <Modal
        visible={fullPageOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setFullPageOpen(false)}
      >
        <View style={styles.fullBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFullPageOpen(false)} accessibilityLabel="Close to-do list" />
          <View
            style={[
              styles.fullSheet,
              { backgroundColor: theme.colors.surface, paddingBottom: Math.max(insets.bottom, 10) },
            ]}
          >
            <Header
              large
              title="To-do"
              icon="checkbox-outline"
              onClose={() => setFullPageOpen(false)}
              onAdd={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
                openComposer(null);
              }}
            />
            <ScrollView
              style={styles.fullScroll}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator
              onScrollBeginDrag={() => setEditId(null)}
            >
              <TodoListBody {...listBodyProps} expanded />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    width: '100%',
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#1B3A2F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 2,
  },
  frame: {
    width: '100%',
    borderRadius: 18,
    overflow: 'hidden',
  },
  listCard: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  listCardCompose: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  listBody: {
    flex: 1,
    paddingHorizontal: 6,
    paddingTop: 4,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 4,
  },
  listFill: {
    flexGrow: 1,
  },
  fullBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(27, 58, 47, 0.32)',
  },
  fullSheet: {
    width: '100%',
    height: '85%',
    maxHeight: '92%',
    minHeight: 320,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    overflow: 'hidden',
  },
  fullScroll: {
    flex: 1,
  },
  todoExpanded: {
    minHeight: 48,
    paddingVertical: 8,
  },
  menuDismiss: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  title: {
    fontWeight: '700',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  count: {
    fontWeight: '600',
  },
  pinHit: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '25%',
    alignItems: 'center',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  bubbleWrap: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFcf8',
  },
  badgeEmpty: {
    backgroundColor: '#FFFcf8',
  },
  label: {
    marginTop: 3,
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    gap: 12,
    paddingHorizontal: 2,
  },
  dot: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },
  rowName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    opacity: 0.7,
  },
  empty: {
    fontSize: 13,
    fontWeight: '500',
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  todo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    minHeight: 40,
    paddingVertical: 5,
    paddingRight: 8,
    paddingLeft: 10,
    overflow: 'hidden',
  },
  swipeRoot: {
    overflow: 'hidden',
  },
  swipeRaised: {
    zIndex: 2,
    elevation: 2,
  },
  actionSlot: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 68,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 4,
  },
  actionHit: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionEdit: {
    flex: 1,
    borderRadius: 8,
    backgroundColor: '#E7E2D6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDelete: {
    flex: 1,
    borderRadius: 8,
    backgroundColor: '#C94B45',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todoDone: {
    backgroundColor: '#E7E4DE',
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 6,
    bottom: 6,
    width: 3,
    borderRadius: 2,
  },
  accentDone: {
    backgroundColor: '#C8C4BC',
  },
  todoCopy: {
    flex: 1,
    gap: 1,
  },
  todoName: {
    fontSize: 14,
    fontWeight: '600',
  },
  todoNameDone: {
    color: '#6F6A62',
  },
  todoSub: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '500',
    color: '#9A9488',
    letterSpacing: 0.15,
  },
  ring: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  ringFilled: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#9A958C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: 2,
  },
  doneLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  doneCount: {
    fontSize: 13,
    fontWeight: '700',
    marginRight: 'auto',
  },
});
