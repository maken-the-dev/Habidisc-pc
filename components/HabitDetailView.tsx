import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Habit, SubTask } from '../types/habit';
import { AudioService } from '../utils/audioService';
import { getDateString, getSubTaskCompletionCount, isHabitCompleted, formatHabitFrequency, formatHabitTimeRange, habitHasSubTasks, habitHasCounter, habitHasTimer, normalizeHabit, getCompletionForDate, getHabitScheduleDays, isSameLocalDay, getHabitDayCalendarStatus, updateHabitScheduleDays, withHabitCompletion } from '../utils/habitHelpers';
import { HabitStatCards } from './HabitStatCards';
import { DeleteHabitDialog, DeleteHabitChoice } from './DeleteHabitDialog';
import { AddScheduleDaysDialog } from './AddScheduleDaysDialog';
import { useAppTheme } from '../contexts/ThemeContext';
import { HabitMonthCalendar } from './HabitMonthCalendar';
import { HabitThirtyDayGrid } from './HabitThirtyDayGrid';
import { HabitYearCalendar } from './HabitYearCalendar';

type CalendarViewMode = 'month' | '30days' | 'year';

interface HabitDetailViewProps {
  habit: Habit;
  viewDate: Date;
  onBack: () => void;
  onDelete: (habitId: string, choice: DeleteHabitChoice) => void;
  onUpdateHabit: (habit: Habit) => void;
}

export function HabitDetailView({ habit, viewDate, onBack, onDelete, onUpdateHabit }: HabitDetailViewProps) {
  const { theme } = useAppTheme();
  const { compact, gutter, desktop } = useDeviceLayout();
  const useCards = Platform.OS === 'web' && desktop;
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showAddDaysDialog, setShowAddDaysDialog] = useState(false);
  const [calendarMode, setCalendarMode] = useState<CalendarViewMode>('30days');
  const now = new Date();
  const currentMonthLabel = now.toLocaleString('en-US', { month: 'long' });
  const currentMonthTitle = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [showTimerOptions, setShowTimerOptions] = useState(false);
  const [isEditingTools, setIsEditingTools] = useState(false);
  const [editSubTasks, setEditSubTasks] = useState<SubTask[]>([]);
  const [editNewSubTask, setEditNewSubTask] = useState('');
  const [editCounterTarget, setEditCounterTarget] = useState(1);
  const [editCounterUnit, setEditCounterUnit] = useState('');
  const [editTimerDuration, setEditTimerDuration] = useState(30);
  const [editHasCounter, setEditHasCounter] = useState(false);
  const [editHasTimer, setEditHasTimer] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDate = getDateString(viewDate);
  const dayCompletion = useMemo(
    () => getCompletionForDate(habit, activeDate),
    [habit.completions, activeDate]
  );
  const subTaskProgress = getSubTaskCompletionCount(habit, activeDate);
  const isCompleted = isHabitCompleted(habit, activeDate);
  const isViewingToday = isSameLocalDay(viewDate, new Date());

  useEffect(() => {
    const backAction = () => {
      onBack();
      return true;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);

    return () => backHandler.remove();
  }, [onBack]);

  const resetEditState = () => {
    setEditSubTasks(habit.subTasks?.map(st => ({ ...st })) ?? []);
    setEditCounterTarget(habit.counterConfig?.target ?? 1);
    setEditCounterUnit(habit.counterConfig?.unit ?? '');
    setEditTimerDuration(habit.timerConfig?.duration ?? 30);
    setEditHasCounter(habitHasCounter(habit));
    setEditHasTimer(habitHasTimer(habit));
    setEditNewSubTask('');
  };

  useEffect(() => {
    resetEditState();
    setIsEditingTools(false);
    setTimerRunning(false);
    setTimerSeconds(0);
    setShowTimerOptions(false);
  }, [habit.id, activeDate]);

  useEffect(() => {
    if (timerRunning && timerSeconds > 0) {
      timerRef.current = setTimeout(() => {
        setTimerSeconds(prev => prev - 1);
      }, 1000);
    } else if (timerRunning && timerSeconds === 0) {
      setTimerRunning(false);
      setShowTimerOptions(true);

      if (habit.timerConfig?.soundEnabled) {
        AudioService.playHabitCompletion();
      }

      const updatedCompletion = {
        ...dayCompletion,
        timerCompleted: true,
        completed: true,
        completedAt: new Date().toISOString(),
      };

      onUpdateHabit({
        ...habit,
        completions: {
          ...habit.completions,
          [activeDate]: updatedCompletion,
        },
      });
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [timerRunning, timerSeconds, habit, onUpdateHabit, activeDate, dayCompletion]);

  const getLast30Days = () => {
    const days = [];
    const referenceDate = new Date();

    for (let i = 29; i >= 0; i--) {
      const date = new Date(referenceDate);
      date.setDate(referenceDate.getDate() - i);
      const dateStr = getDateString(date);
      days.push({
        date: dateStr,
        ...getHabitDayCalendarStatus(habit, dateStr),
      });
    }

    return days;
  };

  const last30Days = getLast30Days();

  const handleDelete = () => {
    setShowAddDaysDialog(false);
    setShowDeleteDialog(true);
  };

  const handleSaveScheduleDays = (days: number[]) => {
    onUpdateHabit(normalizeHabit(updateHabitScheduleDays(habit, days)));
    setShowAddDaysDialog(false);
  };

  const handleConfirmDelete = (choice: DeleteHabitChoice) => {
    setShowDeleteDialog(false);
    onDelete(habit.id, choice);
  };

  const handleSubTaskToggle = (subTaskId: string) => {
    const updatedCompletion = {
      ...dayCompletion,
      subTasks: {
        ...dayCompletion.subTasks,
        [subTaskId]: !dayCompletion.subTasks?.[subTaskId],
      },
    };

    if (habit.requireAllSubTasks && habitHasSubTasks(habit)) {
      const completedSubTasks = habit.subTasks!.filter(st => updatedCompletion.subTasks[st.id]);
      if (completedSubTasks.length === habit.subTasks!.length) {
        updatedCompletion.completed = true;
        updatedCompletion.completedAt = new Date().toISOString();
      }
    }

    onUpdateHabit({
      ...habit,
      completions: {
        ...habit.completions,
        [activeDate]: updatedCompletion,
      },
    });
  };

  const handleCounterChange = (increment: number) => {
    const newValue = Math.max(0, (dayCompletion.counterValue || 0) + increment);
    const updatedCompletion = {
      ...dayCompletion,
      counterValue: newValue,
    };

    if (habit.counterConfig?.enabled && newValue >= habit.counterConfig.target) {
      updatedCompletion.completed = true;
      updatedCompletion.completedAt = new Date().toISOString();
    }

    onUpdateHabit({
      ...habit,
      completions: {
        ...habit.completions,
        [activeDate]: updatedCompletion,
      },
    });
  };

  const startTimer = () => {
    if (habit.timerConfig?.enabled) {
      setTimerSeconds(habit.timerConfig.duration * 60);
      setTimerRunning(true);
      setShowTimerOptions(false);
    }
  };

  const addTimerTime = (minutes: number) => {
    setTimerSeconds(prev => prev + minutes * 60);
    setShowTimerOptions(false);
  };

  const restartTimer = () => {
    if (habit.timerConfig?.enabled) {
      setTimerSeconds(habit.timerConfig.duration * 60);
      setTimerRunning(true);
      setShowTimerOptions(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleMarkComplete = () => {
    const newCompleted = !isCompleted;
    setTimerRunning(false);
    setTimerSeconds(0);
    setShowTimerOptions(false);
    if (newCompleted) AudioService.playHabitCompletion();
    onUpdateHabit(withHabitCompletion(habit, activeDate, newCompleted));
  };

  const saveToolsEdit = () => {
    const finalSubTasks = [...editSubTasks];
    if (editNewSubTask.trim()) {
        finalSubTasks.push({
        id: Date.now().toString(),
        title: editNewSubTask.trim(),
      });
    }

    onUpdateHabit(normalizeHabit({
      ...habit,
      hasSubTasks: finalSubTasks.length > 0,
      subTasks: finalSubTasks.length > 0 ? finalSubTasks : undefined,
      counterConfig: editHasCounter
        ? { enabled: true, target: editCounterTarget, unit: editCounterUnit.trim() || 'count' }
        : undefined,
      timerConfig: editHasTimer
        ? {
            enabled: true,
            duration: editTimerDuration,
            soundEnabled: habit.timerConfig?.soundEnabled ?? true,
          }
        : undefined,
    }));
    setEditNewSubTask('');
    setIsEditingTools(false);
  };

  const hasTools = habitHasSubTasks(habit) || habitHasCounter(habit) || habitHasTimer(habit);
  const showSubTasks = habitHasSubTasks(habit);
  const showCounter = habitHasCounter(habit);
  const showTimer = habitHasTimer(habit);
  const cardChrome = useCards
    ? [styles.sectionCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]
    : null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.bg, padding: gutter }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <Animated.View entering={FadeIn.duration(180)} style={styles.pageContent}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <Ionicons name="chevron-back" size={18} color={theme.colors.textMuted} />
            <Text style={[styles.backButtonText, { color: theme.colors.textMuted }]}>Back</Text>
          </TouchableOpacity>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.headerAction, { borderColor: theme.colors.border }]}
              onPress={() => {
                setShowDeleteDialog(false);
                setShowAddDaysDialog(true);
              }}
            >
              <Ionicons name="add" size={15} color={theme.colors.primary} />
              {!compact && <Text style={[styles.headerActionText, { color: theme.colors.primary }]}>Add</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.headerAction, { borderColor: theme.colors.border }]}
              onPress={handleDelete}
            >
              <Ionicons name="trash-outline" size={15} color={theme.colors.trendDown} />
              {!compact && <Text style={[styles.headerActionText, { color: theme.colors.trendDown }]}>Delete</Text>}
            </TouchableOpacity>
          </View>
        </View>

        <Animated.View
          entering={FadeIn.delay(40)}
          style={[styles.habitHeader, cardChrome, useCards && styles.habitHeaderCard]}
        >
          <View style={[styles.habitIconWrap, { backgroundColor: habit.color }]}>
            <Ionicons name={habit.icon as any} size={18} color="#ffffff" />
          </View>
          <View style={styles.habitDetails}>
            <Text style={[styles.habitName, { color: theme.colors.text }]} numberOfLines={2}>{habit.name}</Text>
            <Text style={[styles.habitDate, { color: theme.colors.textMuted }]}>
              Started {new Date(habit.createdAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
              })}
              {'  ·  '}
              {formatHabitFrequency(habit)}
            </Text>
            {(habit.time || habit.location) && (
              <View style={styles.habitMeta}>
                {habit.time && (
                  <View style={styles.metaItem}>
                    <Ionicons name="time-outline" size={13} color={theme.colors.textMuted} />
                    <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{formatHabitTimeRange(habit)}</Text>
                  </View>
                )}
                {habit.location && (
                  <View style={styles.metaItem}>
                    <Ionicons name="location-outline" size={13} color={theme.colors.textMuted} />
                    <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{habit.location}</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        </Animated.View>

        <HabitStatCards habit={habit} />

        <Animated.View
          entering={FadeIn.delay(80)}
          style={[styles.sectionFlat, cardChrome, useCards && styles.sectionCardPad]}
        >
          <View style={[styles.calendarHeader, useCards && styles.calendarHeaderWeb]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              {calendarMode === 'month' && currentMonthTitle}
              {calendarMode === '30days' && 'Last 30 days'}
              {calendarMode === 'year' && `${now.getFullYear()}`}
            </Text>
            <View style={[styles.calendarModeRow, useCards && styles.calendarModeRowWeb, { backgroundColor: theme.colors.surfaceAlt }]}>
              {([
                ['month', currentMonthLabel],
                ['30days', '30 days'],
                ['year', 'Year'],
              ] as const).map(([mode, label]) => (
                <TouchableOpacity
                  key={mode}
                  style={[
                    styles.calendarModeBtn,
                    useCards && styles.calendarModeBtnWeb,
                    calendarMode === mode && { backgroundColor: theme.colors.surface },
                  ]}
                  onPress={() => setCalendarMode(mode)}
                  activeOpacity={0.7}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.calendarModeText,
                      { color: calendarMode === mode ? theme.colors.text : theme.colors.textMuted },
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {calendarMode === 'month' && (
            <View style={styles.calendarBody}>
              <HabitMonthCalendar habit={habit} referenceDate={now} />
            </View>
          )}

          {calendarMode === '30days' && (
            <View style={styles.calendarBody}>
              <HabitThirtyDayGrid days={last30Days} completeColor={habit.color} />
            </View>
          )}

          {calendarMode === 'year' && (
            <View style={styles.calendarBody}>
              <HabitYearCalendar habit={habit} />
              <View style={[styles.yearLegend, { borderTopColor: theme.colors.border }]}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: habit.color }]} />
                  <Text style={[styles.legendText, { color: theme.colors.textMuted }]}>Done</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#ca8a04' }]} />
                  <Text style={[styles.legendText, { color: theme.colors.textMuted }]}>Partial</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.colors.border }]} />
                  <Text style={[styles.legendText, { color: theme.colors.textMuted }]}>Missed</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.colors.surfaceAlt }]} />
                  <Text style={[styles.legendText, { color: theme.colors.textMuted }]}>N/A</Text>
                </View>
              </View>
            </View>
          )}
        </Animated.View>

        <Animated.View
          entering={FadeIn.delay(100)}
          style={[
            styles.toolsSectionWrap,
            { borderTopColor: theme.colors.border },
            cardChrome,
            useCards && styles.toolsCardPad,
          ]}
        >
          <View style={[styles.toolsCardHeader, { borderBottomColor: theme.colors.border }]}>
            <TouchableOpacity
              style={styles.completeRow}
              onPress={handleMarkComplete}
              activeOpacity={0.7}
            >
              <View style={[
                styles.completeCheckbox,
                { borderColor: habit.color },
                isCompleted && { backgroundColor: habit.color },
              ]}>
                {isCompleted && <Ionicons name="checkmark" size={13} color="#ffffff" />}
              </View>
              <Text style={[styles.completeLabel, { color: theme.colors.text }]}>
                {isCompleted
                  ? (isViewingToday ? 'Completed today' : 'Completed this day')
                  : (isViewingToday ? 'Mark complete today' : 'Mark complete for this day')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.editToolsBtn}
              onPress={() => {
                if (isEditingTools) {
                  resetEditState();
                  setIsEditingTools(false);
                } else {
                  resetEditState();
                  setIsEditingTools(true);
                }
              }}
            >
              <Ionicons name={isEditingTools ? 'close' : 'pencil'} size={14} color={theme.colors.textMuted} />
              <Text style={[styles.editToolsText, { color: theme.colors.textMuted }]}>{isEditingTools ? 'Cancel' : 'Edit'}</Text>
            </TouchableOpacity>
          </View>

          {isEditingTools ? (
            <View style={styles.editPanel}>
              <Text style={[styles.toolsSectionTitle, { color: theme.colors.text }]}>Sub-tasks</Text>
              {editSubTasks.map((st, index) => (
                <View key={st.id} style={styles.editSubTaskRow}>
                  <TextInput
                    style={[styles.editInput, { borderColor: theme.colors.border, color: theme.colors.text, backgroundColor: theme.colors.surface }]}
                    value={st.title}
                    onChangeText={(text) => {
                      const next = [...editSubTasks];
                      next[index] = { ...st, title: text };
                      setEditSubTasks(next);
                    }}
                  />
                  <TouchableOpacity onPress={() => setEditSubTasks(editSubTasks.filter(t => t.id !== st.id))}>
                    <Ionicons name="trash-outline" size={16} color={theme.colors.trendDown} />
                  </TouchableOpacity>
                </View>
              ))}
              <View style={styles.editSubTaskRow}>
                <TextInput
                  style={[styles.editInput, { flex: 1, borderColor: theme.colors.border, color: theme.colors.text, backgroundColor: theme.colors.surface }]}
                  value={editNewSubTask}
                  onChangeText={setEditNewSubTask}
                  placeholder="Add sub-task..."
                  placeholderTextColor={theme.colors.textMuted}
                />
                <TouchableOpacity
                  onPress={() => {
                    if (editNewSubTask.trim()) {
                      setEditSubTasks([
                        ...editSubTasks,
                        { id: Date.now().toString(), title: editNewSubTask.trim() },
                      ]);
                      setEditNewSubTask('');
                    }
                  }}
                >
                  <Ionicons name="add-circle-outline" size={20} color={habit.color} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.editToggleRow}
                onPress={() => setEditHasCounter(!editHasCounter)}
              >
                <Ionicons name={editHasCounter ? 'checkbox' : 'square-outline'} size={16} color={habit.color} />
                <Text style={[styles.editToggleText, { color: theme.colors.text }]}>Counter</Text>
              </TouchableOpacity>
              {editHasCounter && (
                <View style={styles.editCounterFields}>
                  <TextInput
                    style={[styles.editInputSmall, { borderColor: theme.colors.border, color: theme.colors.text, backgroundColor: theme.colors.surface }]}
                    value={String(editCounterTarget)}
                    onChangeText={(t) => setEditCounterTarget(Math.max(1, parseInt(t, 10) || 1))}
                    keyboardType="number-pad"
                    placeholder="Target"
                    placeholderTextColor={theme.colors.textMuted}
                  />
                  <TextInput
                    style={[styles.editInput, { flex: 1, borderColor: theme.colors.border, color: theme.colors.text, backgroundColor: theme.colors.surface }]}
                    value={editCounterUnit}
                    onChangeText={setEditCounterUnit}
                    placeholder="Unit (e.g. glasses)"
                    placeholderTextColor={theme.colors.textMuted}
                  />
                </View>
              )}

              <TouchableOpacity
                style={styles.editToggleRow}
                onPress={() => setEditHasTimer(!editHasTimer)}
              >
                <Ionicons name={editHasTimer ? 'checkbox' : 'square-outline'} size={16} color={habit.color} />
                <Text style={[styles.editToggleText, { color: theme.colors.text }]}>Timer</Text>
              </TouchableOpacity>
              {editHasTimer && (
                <TextInput
                  style={[styles.editInput, { borderColor: theme.colors.border, color: theme.colors.text, backgroundColor: theme.colors.surface }]}
                  value={String(editTimerDuration)}
                  onChangeText={(t) => setEditTimerDuration(Math.max(1, parseInt(t, 10) || 1))}
                  keyboardType="number-pad"
                  placeholder="Duration (minutes)"
                  placeholderTextColor={theme.colors.textMuted}
                />
              )}

              <TouchableOpacity
                style={[styles.saveEditBtn, { backgroundColor: habit.color }]}
                onPress={saveToolsEdit}
              >
                <Text style={styles.saveEditText}>Save changes</Text>
              </TouchableOpacity>
            </View>
          ) : hasTools ? (
            <>
            {showSubTasks && (
              <View style={[styles.toolsSection, !showCounter && !showTimer && styles.toolsSectionLast]}>
                <Text style={[styles.toolsSectionTitle, { color: theme.colors.textMuted }]}>
                  Tasks ({subTaskProgress.completed}/{subTaskProgress.total})
                </Text>
                {habit.subTasks!.map((subTask, index) => {
                  const isSubCompleted = dayCompletion.subTasks?.[subTask.id] || false;
                  return (
                    <TouchableOpacity
                      key={subTask.id}
                      style={styles.toolsSubTaskRow}
                      onPress={() => handleSubTaskToggle(subTask.id)}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={isSubCompleted ? 'checkmark-circle' : 'ellipse-outline'}
                        size={16}
                        color={isSubCompleted ? habit.color : theme.colors.border}
                      />
                      <Text
                        style={[
                          styles.toolsSubTaskText,
                          { color: theme.colors.text },
                          isSubCompleted && { textDecorationLine: 'line-through', color: theme.colors.textMuted },
                        ]}
                      >
                        {index + 1}. {subTask.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {showCounter && (
              <View style={[styles.toolsSection, !showTimer && styles.toolsSectionLast]}>
                <Text style={[styles.toolsSectionTitle, { color: theme.colors.textMuted }]}>
                  {habit.counterConfig!.unit} ({dayCompletion.counterValue || 0}/{habit.counterConfig!.target})
                </Text>
                <View style={styles.toolsCounterRow}>
                  <TouchableOpacity
                    style={[styles.toolsCounterBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
                    onPress={() => handleCounterChange(-1)}
                  >
                    <Ionicons name="remove" size={16} color={theme.colors.text} />
                  </TouchableOpacity>
                  <Text style={[styles.toolsCounterValue, { color: theme.colors.text }]}>{dayCompletion.counterValue || 0}</Text>
                  <TouchableOpacity
                    style={[styles.toolsCounterBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
                    onPress={() => handleCounterChange(1)}
                  >
                    <Ionicons name="add" size={16} color={theme.colors.text} />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {showTimer && (
              <View style={[styles.toolsSection, styles.toolsSectionLast]}>
                <Text style={[styles.toolsSectionTitle, { color: theme.colors.textMuted }]}>
                  Timer ({habit.timerConfig!.duration} min)
                </Text>
                {!timerRunning && !showTimerOptions ? (
                  <TouchableOpacity
                    style={[styles.toolsTimerBtn, { backgroundColor: habit.color }]}
                    onPress={startTimer}
                  >
                    <Ionicons name="play" size={14} color="#ffffff" />
                    <Text style={styles.toolsTimerBtnText}>Start timer</Text>
                  </TouchableOpacity>
                ) : timerRunning ? (
                  <View style={styles.toolsTimerRunning}>
                    <Text style={[styles.toolsTimerDisplay, { color: habit.color }]}>
                      {formatTime(timerSeconds)}
                    </Text>
                    <TouchableOpacity
                      style={[styles.toolsTimerBtn, { backgroundColor: theme.colors.trendDown }]}
                      onPress={() => {
                        setTimerRunning(false);
                        setTimerSeconds(0);
                      }}
                    >
                      <Ionicons name="stop" size={13} color="#ffffff" />
                      <Text style={styles.toolsTimerBtnText}>Stop</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.toolsTimerDone}>
                    <Text style={[styles.toolsTimerCompleteText, { color: theme.colors.trendUp }]}>Timer complete</Text>
                    <View style={styles.toolsTimerAddRow}>
                      {[1, 5, 10].map(min => (
                        <TouchableOpacity
                          key={min}
                          style={[styles.toolsTimerOptionBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}
                          onPress={() => addTimerTime(min)}
                        >
                          <Text style={[styles.toolsTimerOptionText, { color: theme.colors.text }]}>+{min}m</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TouchableOpacity
                      style={[styles.toolsTimerBtn, { backgroundColor: habit.color }]}
                      onPress={restartTimer}
                    >
                      <Ionicons name="refresh" size={14} color="#ffffff" />
                      <Text style={styles.toolsTimerBtnText}>Restart</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
              </>
            ) : (
              <Text style={[styles.toolsEmptyHint, { color: theme.colors.textMuted }]}>Tap Edit to add sub-tasks, counter, or timer</Text>
            )}
        </Animated.View>
      </Animated.View>

      <AddScheduleDaysDialog
        visible={showAddDaysDialog}
        habitName={habit.name}
        scheduleDays={getHabitScheduleDays(habit)}
        onSave={handleSaveScheduleDays}
        onCancel={() => setShowAddDaysDialog(false)}
      />

      <DeleteHabitDialog
        visible={showDeleteDialog}
        habitName={habit.name}
        scheduleDays={getHabitScheduleDays(habit)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setShowDeleteDialog(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    width: '100%',
  },
  scrollContent: {
    paddingBottom: 40,
    width: '100%',
  },
  pageContent: {
    width: '100%',
    alignSelf: 'stretch',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
    paddingRight: 8,
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerActionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  habitHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  habitHeaderCard: {
    marginBottom: 12,
    padding: 14,
  },
  habitIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  habitDetails: {
    flex: 1,
    minWidth: 0,
  },
  habitName: {
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  habitDate: {
    fontSize: 12,
    marginTop: 3,
  },
  habitMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '500',
  },
  sectionFlat: {
    width: '100%',
    alignSelf: 'stretch',
    marginBottom: 8,
  },
  sectionCard: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionCardPad: {
    padding: 14,
    marginBottom: 12,
  },
  calendarHeader: {
    marginBottom: 10,
    gap: 8,
  },
  calendarHeaderWeb: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  calendarModeRow: {
    flexDirection: 'row',
    gap: 2,
    borderRadius: 6,
    padding: 2,
  },
  calendarModeRowWeb: {
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: 'center',
  },
  calendarModeBtn: {
    flex: 1,
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderRadius: 4,
    alignItems: 'center',
  },
  calendarModeBtnWeb: {
    flex: 0,
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    paddingHorizontal: 10,
  },
  calendarModeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  calendarBody: {
    width: '100%',
    alignSelf: 'stretch',
  },
  yearLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
  },
  toolsSectionWrap: {
    width: '100%',
    alignSelf: 'stretch',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toolsCardPad: {
    marginTop: 0,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toolsCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  completeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  completeCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  editToolsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  editToolsText: {
    fontSize: 12,
    fontWeight: '500',
  },
  editPanel: {
    gap: 8,
  },
  editSubTaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
  editInputSmall: {
    width: 64,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    textAlign: 'center',
  },
  editToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  editToggleText: {
    fontSize: 13,
    fontWeight: '500',
  },
  editCounterFields: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  saveEditBtn: {
    marginTop: 8,
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  saveEditText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  toolsEmptyHint: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 8,
  },
  toolsSection: {
    marginBottom: 10,
  },
  toolsSectionLast: {
    marginBottom: 0,
  },
  toolsSectionTitle: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 6,
  },
  toolsSubTaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
  },
  toolsSubTaskText: {
    fontSize: 13,
    flex: 1,
  },
  toolsCounterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toolsCounterBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolsCounterValue: {
    fontSize: 15,
    fontWeight: '600',
    minWidth: 24,
    textAlign: 'center',
  },
  toolsTimerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  toolsTimerBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
  },
  toolsTimerRunning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toolsTimerDisplay: {
    fontSize: 18,
    fontWeight: '600',
  },
  toolsTimerDone: {
    gap: 8,
  },
  toolsTimerCompleteText: {
    fontSize: 12,
    fontWeight: '600',
  },
  toolsTimerAddRow: {
    flexDirection: 'row',
    gap: 6,
  },
  toolsTimerOptionBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toolsTimerOptionText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
