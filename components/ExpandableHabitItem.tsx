import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAppTheme } from '../contexts/ThemeContext';
import { Habit } from '../types/habit';
import { AudioService } from '../utils/audioService';
import { getSubTaskCompletionCount, isHabitCompleted, habitHasSubTasks, habitHasCounter, habitHasTimer, habitHasExpandableContent, getCompletionForDate, getHabitStartMinutes, getHabitEndMinutes, minutesToTimeString, parseLocalDateString, setHabitDayTime } from '../utils/habitHelpers';

const CARD_HEIGHT = 76;
const HOLD_SLOT = 112;
const MIN_SPAN = 5;
const SNAP = 5;
const PX_PER_MIN = 2;
const RAIL_LEFT = -(42 + (14 + 3) / 2);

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

interface ExpandableHabitItemProps {
  habit: Habit;
  activeDate: string;
  onSetCompleted: (habitId: string, dateStr: string, completed: boolean) => void;
  onViewDetails: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  revealed?: boolean;
  onReveal?: () => void;
  onDismiss?: () => void;
  onUpdateHabit: (habit: Habit) => void;
  onExpansionChange?: (isExpanded: boolean) => void;
  isLast?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  /** Earliest start, usually the previous habit's end or 00:00. */
  minStart?: number;
  /** Latest end, usually the next habit's start or 23:59. */
  maxEnd?: number;
  onDragActive?: (active: boolean, edge?: 'start' | 'end') => void;
  /** Previous habit ends at this habit's start. */
  joinedAbove?: boolean;
  /** This habit ends at the next habit's start. */
  joinedBelow?: boolean;
}

export function ExpandableHabitItem({
  habit,
  activeDate,
  onToggle,
  onViewDetails,
  onEdit,
  onDelete,
  revealed = false,
  onReveal,
  onDismiss,
  onUpdateHabit,
  onExpansionChange,
  isLast = false,
  selected = false,
  onSelect,
  minStart = 0,
  maxEnd = 23 * 60 + 59,
  onDragActive,
  joinedAbove = false,
  joinedBelow = false,
}: ExpandableHabitItemProps) {
  const { theme } = useAppTheme();
  const hasExtras = habitHasExpandableContent(habit);
  const [isExpanded, setIsExpanded] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [showTimerOptions, setShowTimerOptions] = useState(false);
  const timerRef = useRef<number | null>(null);
  const [leavingNow, setLeavingNow] = useState(false);
  const onDeleteRef = useRef(onDelete);
  const edit = useSharedValue(0);
  const leaving = useSharedValue(0);
  const rowHeight = useSharedValue(0);
  onDeleteRef.current = onDelete;

  useEffect(() => {
    edit.value = withTiming(revealed ? 1 : 0, { duration: 220 });
  }, [edit, revealed]);
  
  const isCompleted = isHabitCompleted(habit, activeDate);
  const dayCompletion = useMemo(
    () => getCompletionForDate(habit, activeDate),
    [habit.completions, activeDate]
  );
  const subTaskProgress = getSubTaskCompletionCount(habit, activeDate);
  
  const isValidIcon = typeof habit.icon === 'string' && 
                     !habit.icon.match(/[\u{1F300}-\u{1F9FF}]/u);
  const iconName = isValidIcon ? habit.icon : 'star';

  useEffect(() => {
    setTimerRunning(false);
    setTimerSeconds(0);
    setShowTimerOptions(false);
  }, [activeDate, habit.id]);

  // Timer logic
  useEffect(() => {
    if (timerRunning && timerSeconds > 0) {
      timerRef.current = setTimeout(() => {
        setTimerSeconds(prev => prev - 1);
      }, 1000);
    } else if (timerRunning && timerSeconds === 0) {
      // Timer finished - play sound and show options
      setTimerRunning(false);
      setShowTimerOptions(true);
      
      // Play completion sound if enabled
      if (habit.timerConfig?.soundEnabled) {
        AudioService.playHabitCompletion();
      }
      
      // Mark timer as completed
      const updatedCompletion = {
        ...dayCompletion,
        timerCompleted: true,
        completed: true,
        completedAt: new Date().toISOString(),
      };
      
      const updatedHabit = {
        ...habit,
        completions: {
          ...habit.completions,
          [activeDate]: updatedCompletion,
        },
      };
      
      onUpdateHabit(updatedHabit);
    }
    
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [timerRunning, timerSeconds, habit, onUpdateHabit, activeDate, dayCompletion]);

  const handleSubTaskToggle = (subTaskId: string) => {
    const wasCompleted = dayCompletion.completed;
    const updatedCompletion = {
      ...dayCompletion,
      subTasks: {
        ...dayCompletion.subTasks,
        [subTaskId]: !dayCompletion.subTasks?.[subTaskId]
      }
    };

    // Auto-complete main habit if all sub-tasks done
    if (habit.requireAllSubTasks && habit.subTasks) {
      const completedSubTasks = habit.subTasks.filter(st => updatedCompletion.subTasks[st.id]);
      if (completedSubTasks.length === habit.subTasks.length) {
        updatedCompletion.completed = true;
        updatedCompletion.completedAt = new Date().toISOString();
        
        // Play completion sound if habit wasn't already completed
        if (!wasCompleted) {
          AudioService.playHabitCompletion();
        }
      }
    }

    const updatedHabit = {
      ...habit,
      completions: {
        ...habit.completions,
          [activeDate]: updatedCompletion
      }
    };

    onUpdateHabit(updatedHabit);
  };

  const handleCounterChange = (increment: number) => {
    const wasCompleted = dayCompletion.completed;
    const newValue = Math.max(0, (dayCompletion.counterValue || 0) + increment);
    const updatedCompletion = {
      ...dayCompletion,
      counterValue: newValue
    };

    // Auto-complete if target reached
    if (habit.counterConfig?.enabled && newValue >= habit.counterConfig.target) {
      updatedCompletion.completed = true;
      updatedCompletion.completedAt = new Date().toISOString();
      
      // Play completion sound if habit wasn't already completed
      if (!wasCompleted) {
        AudioService.playHabitCompletion();
      }
    }

    const updatedHabit = {
      ...habit,
      completions: {
        ...habit.completions,
          [activeDate]: updatedCompletion
      }
    };

    onUpdateHabit(updatedHabit);
  };

  const startTimer = () => {
    if (habit.timerConfig?.enabled) {
      setTimerSeconds(habit.timerConfig.duration * 60);
      setTimerRunning(true);
      setShowTimerOptions(false);
    }
  };

  const addTimerTime = (minutes: number) => {
    setTimerSeconds(prev => prev + (minutes * 60));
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

  const toggleExpanded = () => {
    setIsExpanded(prev => {
      const next = !prev;
      onExpansionChange?.(next);
      return next;
    });
  };

  const handleMainToggle = async () => {
    const newCompleted = !isCompleted;
    
    let updatedCompletion = {
      ...dayCompletion,
      completed: newCompleted,
      completedAt: newCompleted ? new Date().toISOString() : undefined
    };

    if (newCompleted) {
      // When completing: fill all criteria
      
      // Complete all sub-tasks
      if (habitHasSubTasks(habit)) {
        const allSubTasksCompleted: Record<string, boolean> = {};
        habit.subTasks!.forEach(subTask => {
          allSubTasksCompleted[subTask.id] = true;
        });
        updatedCompletion.subTasks = allSubTasksCompleted;
      }
      
      // Set counter to target
      if (habit.counterConfig?.enabled) {
        updatedCompletion.counterValue = habit.counterConfig.target;
      }
      
      // Mark timer as completed
      if (habit.timerConfig?.enabled) {
        updatedCompletion.timerCompleted = true;
        // Stop any running timer
        setTimerRunning(false);
        setTimerSeconds(0);
        setShowTimerOptions(false);
      }
    } else {
      // When uncompleting: reset all criteria
      
      // Reset all sub-tasks
      updatedCompletion.subTasks = {};
      
      // Reset counter
      updatedCompletion.counterValue = 0;
      
      // Reset timer
      updatedCompletion.timerCompleted = false;
      setTimerRunning(false);
      setTimerSeconds(0);
      setShowTimerOptions(false);
    }

    const updatedHabit = {
      ...habit,
      completions: {
        ...habit.completions,
          [activeDate]: updatedCompletion
      }
    };

    onUpdateHabit(updatedHabit);
    
    // Call the parent's onToggle to play sound when completing
    if (newCompleted) {
      onToggle(habit.id, activeDate);
    }
  };

  const canDrag = !!habit.time;
  const [drag, setDrag] = useState<{ edge: 'start' | 'end'; minutes: number; px: number } | null>(null);
  const dragRef = useRef(drag);
  const boundsRef = useRef({ minStart, maxEnd });
  boundsRef.current = { minStart, maxEnd };
  const habitRef = useRef(habit);
  habitRef.current = habit;
  const onUpdateRef = useRef(onUpdateHabit);
  onUpdateRef.current = onUpdateHabit;
  const onDragActiveRef = useRef(onDragActive);
  onDragActiveRef.current = onDragActive;

  const dayOfWeek = parseLocalDateString(activeDate).getDay();

  const beginDrag = (edge: 'start' | 'end') => {
    const current = habitRef.current;
    const minutes = edge === 'start' ? getHabitStartMinutes(current, dayOfWeek) : getHabitEndMinutes(current, dayOfWeek);
    const next = { edge, minutes, px: 0 };
    dragRef.current = next;
    setDrag(next);
    onDragActiveRef.current?.(true, edge);
  };

  const moveDrag = (edge: 'start' | 'end', dy: number) => {
    const current = habitRef.current;
    const start = getHabitStartMinutes(current, dayOfWeek);
    const end = getHabitEndMinutes(current, dayOfWeek);
    const { minStart: floor, maxEnd: ceiling } = boundsRef.current;
    const delta = Math.round(dy / PX_PER_MIN / SNAP) * SNAP;
    const next = edge === 'start'
      ? (() => {
          const minutes = Math.max(floor, Math.min(end - MIN_SPAN, start + delta));
          return { edge, minutes, px: Math.max(0, (start - minutes) * PX_PER_MIN) };
        })()
      : (() => {
          const minutes = Math.min(ceiling, Math.max(start + MIN_SPAN, end + delta));
          return { edge, minutes, px: Math.max(0, (minutes - end) * PX_PER_MIN) };
        })();
    dragRef.current = next;
    setDrag(next);
  };

  const endDrag = () => {
    const currentDrag = dragRef.current;
    const current = habitRef.current;
    dragRef.current = null;
    setDrag(null);
    onDragActiveRef.current?.(false);
    if (!currentDrag || !current.time) return;
    const start = currentDrag.edge === 'start' ? currentDrag.minutes : getHabitStartMinutes(current, dayOfWeek);
    const end = currentDrag.edge === 'end' ? currentDrag.minutes : getHabitEndMinutes(current, dayOfWeek);
    if (start === getHabitStartMinutes(current, dayOfWeek) && end === getHabitEndMinutes(current, dayOfWeek)) return;
    onUpdateRef.current(setHabitDayTime(current, dayOfWeek, minutesToTimeString(start), minutesToTimeString(end)));
  };

  const startStretch = drag?.edge === 'start' ? drag.px : 0;
  const endStretch = drag?.edge === 'end' ? drag.px : 0;
  const cardPad = useAnimatedStyle(() => ({ paddingRight: (1 - edit.value) * 12 }));
  const actionsOpen = useAnimatedStyle(() => ({
    width: edit.value * HOLD_SLOT,
    borderLeftWidth: edit.value > 0.05 ? StyleSheet.hairlineWidth : 0,
  }));
  const checkHide = useAnimatedStyle(() => ({
    opacity: 1 - edit.value,
    width: (1 - edit.value) * 22,
    marginLeft: hasExtras ? (1 - edit.value) * 8 : 0,
  }));
  const leaveStyle = useAnimatedStyle(() => ({
    opacity: 1 - leaving.value,
    transform: [{ translateX: -leaving.value * 140 }],
    height: leaving.value > 0 && rowHeight.value > 0 ? Math.max(0, rowHeight.value * (1 - leaving.value)) : undefined,
    marginBottom: leaving.value > 0 ? (isLast || joinedBelow ? 0 : 8) * (1 - leaving.value) : undefined,
  }));

  return (
    <Animated.View
      onLayout={(event) => {
        if (leaving.value === 0) rowHeight.value = event.nativeEvent.layout.height;
      }}
      style={[
        styles.container,
        (isLast || joinedBelow) && styles.lastContainer,
        { marginTop: -startStretch, zIndex: revealed ? 8 : selected ? 4 : joinedAbove ? 1 : 0, overflow: leavingNow ? 'hidden' : 'visible' },
        leaveStyle,
      ]}
    >
      {startStretch > 0 && (
        <View style={[styles.stretch, styles.stretchTop, { height: startStretch, borderColor: habit.color, backgroundColor: habit.color + '14' }]} />
      )}
      <Animated.View
        style={[
          styles.habitItem,
          cardPad,
          {
            height: CARD_HEIGHT,
            backgroundColor: isCompleted ? habit.color + '18' : theme.colors.surface,
            borderColor: theme.colors.border,
            borderLeftColor: habit.color,
          },
          joinedAbove && styles.joinedTop,
          joinedBelow && styles.joinedBottom,
        ]}
      >
        <Pressable
          style={styles.habitMainPressable}
          onPress={() => {
            if (revealed) {
              onDismiss?.();
              return;
            }
            onSelect?.();
          }}
          onLongPress={() => {
            pulse('hold');
            onReveal?.();
          }}
          delayLongPress={600}
        >
          <TouchableOpacity 
            style={[styles.habitIcon, { backgroundColor: habit.color }]}
            onPress={onViewDetails}
          >
            <Ionicons name={iconName as any} size={16} color="#ffffff" />
          </TouchableOpacity>
          
          <View style={styles.habitInfo}>
            <Text
              style={[
                styles.habitName,
                { color: isCompleted ? theme.colors.textMuted : theme.colors.text },
                isCompleted && styles.habitNameDone,
              ]}
              numberOfLines={1}
            >
              {habit.name}
            </Text>
            {!!habit.location && (
              <View style={styles.habitMeta}>
                <Ionicons name="location-outline" size={14} color={theme.colors.textMuted} />
                <Text style={[styles.habitTime, { color: theme.colors.textMuted }]}>{habit.location}</Text>
              </View>
            )}
            {!isExpanded && !!habit.description?.trim() && (
              <Text numberOfLines={2} style={[styles.habitDescription, { color: theme.colors.textMuted }]}>
                {habit.description.trim()}
              </Text>
            )}
          </View>
        </Pressable>

        <View style={styles.actionButtons}>
          {hasExtras && (
            <Pressable
              onPress={toggleExpanded}
              style={styles.expandButton}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons
                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={theme.colors.textMuted}
              />
            </Pressable>
          )}

          <Animated.View style={[styles.checkSlot, checkHide]} pointerEvents={revealed ? 'none' : 'auto'}>
            <Pressable
              style={[
                styles.checkbox,
                { borderColor: isCompleted ? habit.color : theme.colors.border },
                isCompleted && { backgroundColor: habit.color, borderColor: habit.color },
              ]}
              onPress={handleMainToggle}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              {isCompleted && (
                <Ionicons name="checkmark" size={14} color="#ffffff" />
              )}
            </Pressable>
          </Animated.View>
        </View>
        <Animated.View
          style={[
            styles.holdActions,
            actionsOpen,
            {
              borderLeftColor: theme.colors.border,
              borderTopRightRadius: joinedAbove ? 3 : 12,
              borderBottomRightRadius: joinedBelow ? 3 : 12,
            },
          ]}
          pointerEvents={revealed ? 'auto' : 'none'}
        >
          <View style={[styles.holdEdit, { borderRightColor: theme.colors.border }]}>
            <Pressable
              style={styles.holdHit}
              onPress={() => {
                pulse('press');
                onDismiss?.();
                onEdit?.();
              }}
              accessibilityRole="button"
              accessibilityLabel="Edit habit"
            >
              <Ionicons name="pencil" size={20} color="#1A1A1A" />
            </Pressable>
          </View>
          <View style={styles.holdDelete}>
            <Pressable
              style={styles.holdHit}
              onPress={() => {
                if (leaving.value > 0) return;
                pulse('delete');
                setLeavingNow(true);
                const removeHabit = () => onDeleteRef.current?.();
                leaving.value = withTiming(1, { duration: 240 }, (finished) => {
                  if (finished) runOnJS(removeHabit)();
                });
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete habit"
            >
              <Ionicons name="trash-outline" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </Animated.View>
        {selected && canDrag && (
          <EdgeHandle
            edge="start"
            color={habit.color}
            offset={startStretch}
            onBegin={beginDrag}
            onMove={moveDrag}
            onEnd={endDrag}
          />
        )}
        {selected && canDrag && (
          <EdgeHandle
            edge="end"
            color={habit.color}
            offset={endStretch}
            onBegin={beginDrag}
            onMove={moveDrag}
            onEnd={endDrag}
          />
        )}
        {drag && (
          <Text
            style={[
              styles.liveTime,
              drag.edge === 'start' ? { top: -startStretch - 8 } : { bottom: -endStretch - 8 },
              { color: habit.color },
            ]}
          >
            {minutesToTimeString(drag.minutes)}
          </Text>
        )}
      </Animated.View>
      {endStretch > 0 && (
        <View style={[styles.stretch, styles.stretchBottom, { height: endStretch, borderColor: habit.color, backgroundColor: habit.color + '14' }]} />
      )}

      {/* Expandable Content */}
      {isExpanded && hasExtras && (
        <View style={styles.expandableContent}>
        <View style={[styles.expandedInner, { backgroundColor: habit.color + '08' }]}>
          
          {/* Sub-Tasks Section */}
          {habitHasSubTasks(habit) && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Tasks ({subTaskProgress.completed}/{subTaskProgress.total})
              </Text>
              {habit.subTasks!.map((subTask, index) => {
                const isSubCompleted = dayCompletion.subTasks?.[subTask.id] || false;
                return (
                  <TouchableOpacity
                    key={subTask.id}
                    style={styles.subTaskItem}
                    onPress={() => handleSubTaskToggle(subTask.id)}
                  >
                    <Ionicons
                      name={isSubCompleted ? "checkmark-circle" : "ellipse-outline"}
                      size={20}
                      color={isSubCompleted ? habit.color : theme.colors.border}
                    />
                    <Text style={[
                      styles.subTaskText,
                      { color: theme.colors.text },
                      isSubCompleted && { textDecorationLine: 'line-through', color: theme.colors.textMuted }
                    ]}>
                      {index + 1}. {subTask.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Counter Section */}
          {habitHasCounter(habit) && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                {habit.counterConfig!.unit} ({dayCompletion.counterValue || 0}/{habit.counterConfig!.target})
              </Text>
              <View style={styles.counterControls}>
                <TouchableOpacity
                  style={[styles.counterBtn, { borderColor: habit.color }]}
                  onPress={() => handleCounterChange(-1)}
                >
                  <Ionicons name="remove" size={20} color={habit.color} />
                </TouchableOpacity>
                <Text style={[styles.counterValue, { color: theme.colors.text }]}>{dayCompletion.counterValue || 0}</Text>
                <TouchableOpacity
                  style={[styles.counterBtn, { borderColor: habit.color }]}
                  onPress={() => handleCounterChange(1)}
                >
                  <Ionicons name="add" size={20} color={habit.color} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Timer Section */}
          {habitHasTimer(habit) && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Timer ({habit.timerConfig!.duration} min)</Text>
              
              {!timerRunning && !showTimerOptions ? (
                <TouchableOpacity
                  style={[styles.timerBtn, { backgroundColor: habit.color }]}
                  onPress={startTimer}
                >
                  <Ionicons name="play" size={20} color="#ffffff" />
                  <Text style={styles.timerBtnText}>Start Timer</Text>
                </TouchableOpacity>
              ) : timerRunning ? (
                <View style={styles.timerRunning}>
                  <Text style={[styles.timerDisplay, { color: habit.color }]}>
                    {formatTime(timerSeconds)}
                  </Text>
                  <TouchableOpacity
                    style={[styles.timerBtn, { backgroundColor: '#ef4444' }]}
                    onPress={() => {
                      setTimerRunning(false);
                      setTimerSeconds(0);
                    }}
                  >
                    <Ionicons name="stop" size={16} color="#ffffff" />
                    <Text style={styles.timerBtnText}>Stop</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.timerOptions}>
                  <Text style={[styles.timerCompleteText, { color: theme.colors.primary }]}>Timer Complete! 🎉</Text>
                  <View style={styles.timerAddTimeButtons}>
                    <TouchableOpacity
                      style={[styles.timerOptionBtn, { borderColor: habit.color }]}
                      onPress={() => addTimerTime(1)}
                    >
                      <Text style={[styles.timerOptionText, { color: habit.color }]}>+1m</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.timerOptionBtn, { borderColor: habit.color }]}
                      onPress={() => addTimerTime(5)}
                    >
                      <Text style={[styles.timerOptionText, { color: habit.color }]}>+5m</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.timerOptionBtn, { borderColor: habit.color }]}
                      onPress={() => addTimerTime(10)}
                    >
                      <Text style={[styles.timerOptionText, { color: habit.color }]}>+10m</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    style={[styles.timerRestartBtn, { backgroundColor: habit.color }]}
                    onPress={restartTimer}
                  >
                    <Ionicons name="refresh" size={18} color="#ffffff" />
                    <Text style={styles.timerBtnText}>Restart Timer</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

        </View>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 8,
    marginHorizontal: 0,
    marginTop: 0,
    backgroundColor: 'transparent',
  },
  lastContainer: {
    marginBottom: 0,
  },
  holdActions: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  holdEdit: {
    flex: 1,
    backgroundColor: '#E7E2D6',
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  holdDelete: {
    flex: 1,
    backgroundColor: '#C94B45',
  },
  holdHit: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    height: CARD_HEIGHT,
    paddingLeft: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
    overflow: 'visible',
  },
  joinedTop: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  joinedBottom: {
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    marginBottom: 0,
  },
  stretch: {
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    marginHorizontal: 0,
    position: 'relative',
  },
  stretchTop: {
    borderTopWidth: 1.5,
    marginBottom: -1.5,
  },
  stretchBottom: {
    borderBottomWidth: 1.5,
    marginTop: -1.5,
  },
  liveTime: {
    position: 'absolute',
    left: RAIL_LEFT,
    width: 42,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    zIndex: 9,
  },
  liveTimeStart: {
    top: -8,
  },
  liveTimeEnd: {
    bottom: -8,
  },
  edgeHandle: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  edgeHandleTop: {
    top: -11,
  },
  edgeHandleBottom: {
    bottom: -11,
  },
  edgeGrip: {
    width: 36,
    height: 5,
    borderRadius: 3,
  },
  habitMainPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  habitIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  habitInfo: {
    flex: 1,
    minWidth: 0,
  },
  habitName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  habitNameDone: {
    textDecorationLine: 'line-through',
  },
  habitMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
  },
  habitTime: {
    fontSize: 13,
    color: '#6b7280',
  },
  habitFrequency: {
    fontSize: 13,
    color: '#6b7280',
  },
  progressIndicator: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '500',
  },
  habitDescription: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    color: '#6b7280',
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkSlot: {
    height: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandButton: {
    padding: 4,
  },
  
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  expandableContent: {
    overflow: 'visible',
  },
  expandedInner: {
    padding: 16,
    paddingTop: 8,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  subTaskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  subTaskText: {
    fontSize: 14,
    color: '#374151',
    flex: 1,
  },
  counterControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  counterBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  counterValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    minWidth: 30,
    textAlign: 'center',
  },
  timerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  timerBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  timerRunning: {
    alignItems: 'center',
    gap: 8,
  },
  timerDisplay: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
  },
  timerOptions: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  timerCompleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#059669',
    textAlign: 'center',
    marginBottom: 4,
  },
  timerAddTimeButtons: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 8,
  },
  timerOptionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: '#ffffff',
    minWidth: 44,
    alignItems: 'center',
  },
  timerOptionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  timerRestartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    minWidth: 120,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
});

function EdgeHandle({
  edge,
  color,
  offset,
  onBegin,
  onMove,
  onEnd,
}: {
  edge: 'start' | 'end';
  color: string;
  offset: number;
  onBegin: (edge: 'start' | 'end') => void;
  onMove: (edge: 'start' | 'end', dy: number) => void;
  onEnd: () => void;
}) {
  const beginRef = useRef(onBegin);
  const moveRef = useRef(onMove);
  const endRef = useRef(onEnd);
  beginRef.current = onBegin;
  moveRef.current = onMove;
  endRef.current = onEnd;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => beginRef.current(edge),
        onPanResponderMove: (_evt, gesture) => moveRef.current(edge, gesture.dy),
        onPanResponderRelease: () => endRef.current(),
        onPanResponderTerminate: () => endRef.current(),
      }),
    [edge]
  );

  return (
    <View
      {...pan.panHandlers}
      style={[
        styles.edgeHandle,
        edge === 'start'
          ? { top: -offset - 14 }
          : { bottom: -offset - 14 },
      ]}
    >
      <View style={[styles.edgeGrip, { backgroundColor: color }]} />
    </View>
  );
}
