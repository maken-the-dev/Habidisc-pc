import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import Animated, { FadeIn, SlideInRight } from 'react-native-reanimated';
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
  const { compact, gutter } = useDeviceLayout();
  const isWeb = Platform.OS === 'web';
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

  // Handle Android back button
  useEffect(() => {
    const backAction = () => {
      onBack();
      return true; // Prevent default behavior (closing app)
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

  const getHabitColor = () => {
    const colorMap: Record<string, string> = {
      'bg-blue-100': '#dbeafe',
      'bg-purple-100': '#f3e8ff',
      'bg-pink-100': '#fce7f3',
      'bg-orange-100': '#fed7aa',
      'bg-teal-100': '#ccfbf1',
      'bg-indigo-100': '#e0e7ff',
      'bg-rose-100': '#ffe4e6',
      'bg-cyan-100': '#cffafe',
    };
    return colorMap[habit.color] || '#f3f4f6';
  };

  const hasTools = habitHasSubTasks(habit) || habitHasCounter(habit) || habitHasTimer(habit);
  const showSubTasks = habitHasSubTasks(habit);
  const showCounter = habitHasCounter(habit);
  const showTimer = habitHasTimer(habit);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.bg, padding: gutter }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <Animated.View entering={SlideInRight.springify()} style={styles.pageContent}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <Ionicons name="arrow-back" size={20} color={theme.colors.textMuted} />
            <Text style={[styles.backButtonText, { color: theme.colors.textMuted }]}>Back</Text>
          </TouchableOpacity>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.addButton, { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border }]}
              onPress={() => {
                setShowDeleteDialog(false);
                setShowAddDaysDialog(true);
              }}
            >
              <Ionicons name="add" size={16} color={theme.colors.primary} />
              {!compact && <Text style={[styles.addButtonText, { color: theme.colors.primary }]}>Add</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteButton} onPress={handleDelete}>
              <Ionicons name="trash-outline" size={16} color="#dc2626" />
              {!compact && <Text style={styles.deleteButtonText}>Delete</Text>}
            </TouchableOpacity>
          </View>
        </View>

        {/* Habit Info Card */}
        <Animated.View 
          entering={FadeIn.delay(100)}
          style={[styles.habitCard, { backgroundColor: getHabitColor() }]}
        >
          <View style={styles.habitInfo}>
            <Ionicons name={habit.icon as any} size={compact ? 36 : 48} color={theme.colors.text} />
            <View style={styles.habitDetails}>
              <Text style={[styles.habitName, compact && { fontSize: 20 }, { color: theme.colors.text }]} numberOfLines={2}>{habit.name}</Text>
              <Text style={[styles.habitDate, { color: theme.colors.textMuted }]}>
                Started {new Date(habit.createdAt).toLocaleDateString('en-US', { 
                  month: 'long', 
                  day: 'numeric', 
                  year: 'numeric' 
                })}
              </Text>
              {(habit.time || habit.location) && (
                <View style={styles.habitMeta}>
                  {habit.time && (
                    <View style={styles.metaItem}>
                      <Ionicons name="time-outline" size={16} color={theme.colors.textMuted} />
                      <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{formatHabitTimeRange(habit)}</Text>
                    </View>
                  )}
                  {habit.location && (
                    <View style={styles.metaItem}>
                      <Ionicons name="location-outline" size={16} color={theme.colors.textMuted} />
                      <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{habit.location}</Text>
                    </View>
                  )}
                </View>
              )}
              <Text style={[styles.habitFrequency, { color: theme.colors.textMuted }]}>{formatHabitFrequency(habit)}</Text>
            </View>
          </View>
        </Animated.View>

        <HabitStatCards habit={habit} />



        {/* Calendar — this month / 30 days / full year */}
        <Animated.View entering={FadeIn.delay(300)} style={[styles.calendarCard, { backgroundColor: theme.colors.surface }]}>
          <View style={isWeb ? styles.calendarHeaderWeb : undefined}>
            <Text style={[styles.calendarTitle, isWeb && styles.calendarTitleWeb, { color: theme.colors.text }]}>
              {calendarMode === 'month' && currentMonthTitle}
              {calendarMode === '30days' && 'Last 30 Days'}
              {calendarMode === 'year' && `${now.getFullYear()} Overview`}
            </Text>

            <View
              style={[
                styles.calendarModeRow,
                isWeb && styles.calendarModeRowWeb,
                { backgroundColor: theme.colors.surfaceAlt },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.calendarModeBtn,
                  isWeb && styles.calendarModeBtnWeb,
                  calendarMode === 'month' && [styles.calendarModeBtnActive, { backgroundColor: theme.colors.surface }],
                ]}
                onPress={() => setCalendarMode('month')}
                activeOpacity={0.7}
              >
                <Text numberOfLines={1} style={[styles.calendarModeText, isWeb && styles.calendarModeTextWeb, { color: theme.colors.textMuted }, calendarMode === 'month' && { color: theme.colors.text }]}>
                  {currentMonthLabel}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.calendarModeBtn,
                  isWeb && styles.calendarModeBtnWeb,
                  calendarMode === '30days' && [styles.calendarModeBtnActive, { backgroundColor: theme.colors.surface }],
                ]}
                onPress={() => setCalendarMode('30days')}
                activeOpacity={0.7}
              >
                <Text numberOfLines={1} style={[styles.calendarModeText, isWeb && styles.calendarModeTextWeb, { color: theme.colors.textMuted }, calendarMode === '30days' && { color: theme.colors.text }]}>
                  30 days
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.calendarModeBtn,
                  isWeb && styles.calendarModeBtnWeb,
                  calendarMode === 'year' && [styles.calendarModeBtnActive, { backgroundColor: theme.colors.surface }],
                ]}
                onPress={() => setCalendarMode('year')}
                activeOpacity={0.7}
              >
                <Text numberOfLines={1} style={[styles.calendarModeText, isWeb && styles.calendarModeTextWeb, { color: theme.colors.textMuted }, calendarMode === 'year' && { color: theme.colors.text }]}>
                  Year
                </Text>
              </TouchableOpacity>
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
              <View style={styles.calendarLabels}>
                <Text style={[styles.calendarLabel, { color: theme.colors.textMuted }]}>30 days ago</Text>
                <Text style={[styles.calendarLabel, { color: theme.colors.textMuted }]}>Today</Text>
              </View>
            </View>
          )}

          {calendarMode === 'year' && (
            <View style={styles.calendarBody}>
              <HabitYearCalendar habit={habit} />
              <View style={styles.yearLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.miniDayComplete]} />
                  <Text style={styles.legendText}>Done</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#ca8a04' }]} />
                  <Text style={styles.legendText}>Partial</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.miniDayUndone]} />
                  <Text style={styles.legendText}>Missed</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.miniDayInactive]} />
                  <Text style={styles.legendText}>N/A</Text>
                </View>
              </View>
            </View>
          )}
        </Animated.View>

        {/* Today's tools — always shown so user can complete or edit */}
          <Animated.View
            entering={FadeIn.delay(350)}
            style={[styles.toolsCard, { backgroundColor: habit.color + '08' }]}
          >
            <View style={styles.toolsCardHeader}>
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
                  {isCompleted && <Ionicons name="checkmark" size={16} color="#ffffff" />}
                </View>
                <Text style={styles.completeLabel}>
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
                <Ionicons name={isEditingTools ? 'close' : 'pencil'} size={16} color="#6b7280" />
                <Text style={styles.editToolsText}>{isEditingTools ? 'Cancel' : 'Edit'}</Text>
              </TouchableOpacity>
            </View>

            {isEditingTools ? (
              <View style={styles.editPanel}>
                <Text style={styles.toolsSectionTitle}>Sub-tasks</Text>
                {editSubTasks.map((st, index) => (
                  <View key={st.id} style={styles.editSubTaskRow}>
                    <TextInput
                      style={styles.editInput}
                      value={st.title}
                      onChangeText={(text) => {
                        const next = [...editSubTasks];
                        next[index] = { ...st, title: text };
                        setEditSubTasks(next);
                      }}
                    />
                    <TouchableOpacity onPress={() => setEditSubTasks(editSubTasks.filter(t => t.id !== st.id))}>
                      <Ionicons name="trash-outline" size={18} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                ))}
                <View style={styles.editSubTaskRow}>
                  <TextInput
                    style={[styles.editInput, { flex: 1 }]}
                    value={editNewSubTask}
                    onChangeText={setEditNewSubTask}
                    placeholder="Add sub-task..."
                    placeholderTextColor="#9ca3af"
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
                    <Ionicons name="add-circle" size={22} color={habit.color} />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={styles.editToggleRow}
                  onPress={() => setEditHasCounter(!editHasCounter)}
                >
                  <Ionicons name={editHasCounter ? 'checkbox' : 'square-outline'} size={18} color={habit.color} />
                  <Text style={styles.editToggleText}>Counter</Text>
                </TouchableOpacity>
                {editHasCounter && (
                  <View style={styles.editCounterFields}>
                    <TextInput
                      style={styles.editInputSmall}
                      value={String(editCounterTarget)}
                      onChangeText={(t) => setEditCounterTarget(Math.max(1, parseInt(t, 10) || 1))}
                      keyboardType="number-pad"
                      placeholder="Target"
                    />
                    <TextInput
                      style={[styles.editInput, { flex: 1 }]}
                      value={editCounterUnit}
                      onChangeText={setEditCounterUnit}
                      placeholder="Unit (e.g. glasses)"
                      placeholderTextColor="#9ca3af"
                    />
                  </View>
                )}

                <TouchableOpacity
                  style={styles.editToggleRow}
                  onPress={() => setEditHasTimer(!editHasTimer)}
                >
                  <Ionicons name={editHasTimer ? 'checkbox' : 'square-outline'} size={18} color={habit.color} />
                  <Text style={styles.editToggleText}>Timer</Text>
                </TouchableOpacity>
                {editHasTimer && (
                  <TextInput
                    style={styles.editInput}
                    value={String(editTimerDuration)}
                    onChangeText={(t) => setEditTimerDuration(Math.max(1, parseInt(t, 10) || 1))}
                    keyboardType="number-pad"
                    placeholder="Duration (minutes)"
                    placeholderTextColor="#9ca3af"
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
                <Text style={styles.toolsSectionTitle}>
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
                        size={18}
                        color={isSubCompleted ? habit.color : '#d1d5db'}
                      />
                      <Text
                        style={[
                          styles.toolsSubTaskText,
                          isSubCompleted && styles.toolsSubTaskDone,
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
                <Text style={styles.toolsSectionTitle}>
                  {habit.counterConfig!.unit} ({dayCompletion.counterValue || 0}/{habit.counterConfig!.target})
                </Text>
                <View style={styles.toolsCounterRow}>
                  <TouchableOpacity
                    style={[styles.toolsCounterBtn, { borderColor: habit.color }]}
                    onPress={() => handleCounterChange(-1)}
                  >
                    <Ionicons name="remove" size={18} color={habit.color} />
                  </TouchableOpacity>
                  <Text style={styles.toolsCounterValue}>{dayCompletion.counterValue || 0}</Text>
                  <TouchableOpacity
                    style={[styles.toolsCounterBtn, { borderColor: habit.color }]}
                    onPress={() => handleCounterChange(1)}
                  >
                    <Ionicons name="add" size={18} color={habit.color} />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {showTimer && (
              <View style={[styles.toolsSection, styles.toolsSectionLast]}>
                <Text style={styles.toolsSectionTitle}>
                  Timer ({habit.timerConfig!.duration} min)
                </Text>
                {!timerRunning && !showTimerOptions ? (
                  <TouchableOpacity
                    style={[styles.toolsTimerBtn, { backgroundColor: habit.color }]}
                    onPress={startTimer}
                  >
                    <Ionicons name="play" size={16} color="#ffffff" />
                    <Text style={styles.toolsTimerBtnText}>Start Timer</Text>
                  </TouchableOpacity>
                ) : timerRunning ? (
                  <View style={styles.toolsTimerRunning}>
                    <Text style={[styles.toolsTimerDisplay, { color: habit.color }]}>
                      {formatTime(timerSeconds)}
                    </Text>
                    <TouchableOpacity
                      style={[styles.toolsTimerBtn, { backgroundColor: '#ef4444' }]}
                      onPress={() => {
                        setTimerRunning(false);
                        setTimerSeconds(0);
                      }}
                    >
                      <Ionicons name="stop" size={14} color="#ffffff" />
                      <Text style={styles.toolsTimerBtnText}>Stop</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.toolsTimerDone}>
                    <Text style={styles.toolsTimerCompleteText}>Timer complete!</Text>
                    <View style={styles.toolsTimerAddRow}>
                      {[1, 5, 10].map(min => (
                        <TouchableOpacity
                          key={min}
                          style={[styles.toolsTimerOptionBtn, { borderColor: habit.color }]}
                          onPress={() => addTimerTime(min)}
                        >
                          <Text style={[styles.toolsTimerOptionText, { color: habit.color }]}>+{min}m</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TouchableOpacity
                      style={[styles.toolsTimerBtn, { backgroundColor: habit.color }]}
                      onPress={restartTimer}
                    >
                      <Ionicons name="refresh" size={16} color="#ffffff" />
                      <Text style={styles.toolsTimerBtnText}>Restart</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
              </>
            ) : (
              <Text style={styles.toolsEmptyHint}>Tap Edit to add sub-tasks, counter, or timer</Text>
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

      {/* Delete Confirmation Dialog */}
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
    marginBottom: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '500',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  addButtonText: {
    fontSize: 14,
    color: '#2563eb',
    fontWeight: '500',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    backgroundColor: '#fef2f2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  deleteButtonText: {
    fontSize: 14,
    color: '#dc2626',
    fontWeight: '500',
  },
  habitCard: {
    padding: 24,
    borderRadius: 12,
    marginBottom: 16,
    width: '100%',
    alignSelf: 'stretch',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  habitInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  habitIcon: {
    fontSize: 48,
  },
  habitDetails: {
    flex: 1,
    minWidth: 0,
  },
  habitName: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  habitDate: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 4,
  },
  habitMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 10,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  habitFrequency: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 6,
  },
  calendarCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    overflow: 'hidden',
    alignSelf: 'stretch',
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  calendarBody: {
    width: '100%',
    alignSelf: 'stretch',
  },
  calendarTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  calendarModeRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 16,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    padding: 4,
  },
  calendarModeBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
  },
  calendarModeBtnActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  calendarModeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
  },
  calendarModeTextActive: {
    color: '#111827',
  },
  calendarHeaderWeb: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  calendarTitleWeb: {
    flex: 1,
    fontSize: 15,
    marginBottom: 0,
  },
  calendarModeRowWeb: {
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: 'center',
    marginBottom: 0,
    padding: 3,
    borderRadius: 8,
    gap: 2,
  },
  calendarModeBtnWeb: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    minHeight: 28,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  calendarModeTextWeb: {
    fontSize: 12,
    fontWeight: '600',
  },
  yearLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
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
    color: '#6b7280',
  },
  miniDayComplete: {
    backgroundColor: '#10b981',
  },
  miniDayUndone: {
    backgroundColor: '#9ca3af',
  },
  miniDayInactive: {
    backgroundColor: '#f3f4f6',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    width: '100%',
  },
  calendarLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  calendarLabel: {
    fontSize: 12,
    color: '#6b7280',
  },
  toolsCard: {
    width: '100%',
    alignSelf: 'stretch',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  toolsCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  completeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  completeCheckbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  editToolsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  editToolsText: {
    fontSize: 13,
    color: '#6b7280',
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
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#111827',
    backgroundColor: '#ffffff',
  },
  editInputSmall: {
    width: 64,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#111827',
    backgroundColor: '#ffffff',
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
    color: '#374151',
  },
  editCounterFields: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  saveEditBtn: {
    marginTop: 8,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveEditText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  toolsEmptyHint: {
    fontSize: 13,
    color: '#9ca3af',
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
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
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
    color: '#374151',
    flex: 1,
  },
  toolsSubTaskDone: {
    textDecorationLine: 'line-through',
    color: '#6b7280',
  },
  toolsCounterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toolsCounterBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  toolsCounterValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    minWidth: 28,
    textAlign: 'center',
  },
  toolsTimerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  toolsTimerBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  toolsTimerRunning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toolsTimerDisplay: {
    fontSize: 20,
    fontWeight: '700',
  },
  toolsTimerDone: {
    gap: 8,
  },
  toolsTimerCompleteText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#059669',
  },
  toolsTimerAddRow: {
    flexDirection: 'row',
    gap: 6,
  },
  toolsTimerOptionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: '#ffffff',
  },
  toolsTimerOptionText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
