import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
    FadeIn,
    useAnimatedStyle,
    useSharedValue,
    withSpring
} from 'react-native-reanimated';
import { Habit } from '../types/habit';
import { formatHabitTimeRange, getCurrentStreak, getSubTaskCompletionCount, getTodayString, isHabitCompleted } from '../utils/habitHelpers';

interface HabitCardProps {
  habit: Habit;
  onToggle: (habitId: string) => void;
}

export function HabitCard({ habit, onToggle }: HabitCardProps) {
  const today = getTodayString();
  const isCompleted = isHabitCompleted(habit, today);
  const subTaskProgress = getSubTaskCompletionCount(habit, today);
  const currentStreak = getCurrentStreak(habit);
  const scale = useSharedValue(1);

  const iconMap: Record<string, string> = {
    '📚': '📚',
    '💪': '💪',
    '🧘': '🧘',
    '💧': '💧',
    '🎨': '🎨',
    '✍️': '✍️',
    '🏃': '🏃',
    '🎵': '🎵',
    '🌱': '🌱',
    '🎯': '🎯',
  };

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: scale.value }],
    };
  });

  const handlePressIn = () => {
    scale.value = withSpring(0.98);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1);
  };

  const getBackgroundColor = () => {
    if (isCompleted) {
      return '#f0fdf4'; // green-50
    }
    return '#ffffff';
  };

  const getBorderColor = () => {
    if (isCompleted) {
      return '#bbf7d0'; // green-200
    }
    return '#e5e7eb';
  };

  const getIconBackgroundColor = () => {
    if (isCompleted) {
      return '#dcfce7'; // green-100
    }
    // Convert habit.color CSS class to color
    const colorMap: Record<string, string> = {
      'bg-purple-100': '#f3e8ff',
      'bg-blue-100': '#dbeafe',
      'bg-green-100': '#dcfce7',
      'bg-yellow-100': '#fef3c7',
      'bg-pink-100': '#fce7f3',
      'bg-red-100': '#fee2e2',
      'bg-indigo-100': '#e0e7ff',
      'bg-orange-100': '#fed7aa',
    };
    return colorMap[habit.color] || '#f3f4f6';
  };

  return (
    <Animated.View
      entering={FadeIn.delay(100).springify()}
      style={animatedStyle}
    >
      <TouchableOpacity
        style={[
          styles.card,
          {
            backgroundColor: getBackgroundColor(),
            borderColor: getBorderColor(),
          }
        ]}
        onPress={() => onToggle(habit.id)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={0.9}
      >
        <View style={styles.content}>
          <View style={styles.leftSection}>
            <View 
              style={[
                styles.iconContainer,
                { backgroundColor: getIconBackgroundColor() }
              ]}
            >
              <Text style={styles.icon}>
                {iconMap[habit.icon] || habit.icon}
              </Text>
            </View>
            
            <View style={styles.textContainer}>
              <Text 
                style={[
                  styles.habitName,
                  isCompleted && styles.habitNameCompleted
                ]}
              >
                {habit.name}
              </Text>
              
              {/* Display Time and Location in Atomic Habits format */}
              <View style={styles.detailsContainer}>
                {habit.time && (
                  <View style={styles.detailRow}>
                    <Ionicons name="time-outline" size={14} color="#78350f" />
                    <Text style={styles.detailText}>{formatHabitTimeRange(habit)}</Text>
                  </View>
                )}
                {habit.location && (
                  <View style={styles.detailRow}>
                    <Ionicons name="location-outline" size={14} color="#78350f" />
                    <Text style={styles.detailText}>{habit.location}</Text>
                  </View>
                )}
              </View>
              
              {/* Sub-task Progress */}
              {habit.hasSubTasks && habit.subTasks && habit.subTasks.length > 0 && (
                <View style={styles.subTaskProgressContainer}>
                  <Ionicons name="list-outline" size={14} color="#78350f" />
                  <Text style={styles.subTaskProgressText}>
                    {subTaskProgress.completed}/{subTaskProgress.total} tasks
                  </Text>
                  <View style={styles.progressBar}>
                    <View 
                      style={[
                        styles.progressFill,
                        {
                          width: `${(subTaskProgress.completed / subTaskProgress.total) * 100}%`,
                          backgroundColor: isCompleted ? '#16a34a' : '#f59e0b'
                        }
                      ]}
                    />
                  </View>
                </View>
              )}
              
              {currentStreak > 0 && (
                <View style={styles.streakContainer}>
                  <Ionicons name="flame" size={16} color="#ea580c" />
                  <Text style={styles.streakText}>
                    {currentStreak} day streak
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.checkContainer}>
            {isCompleted ? (
              <Ionicons name="checkmark-circle" size={32} color="#16a34a" />
            ) : (
              <Ionicons name="ellipse-outline" size={32} color="#d1d5db" />
            )}
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 20,
  },
  textContainer: {
    flex: 1,
  },
  habitName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  habitNameCompleted: {
    textDecorationLine: 'line-through',
    color: '#6b7280',
  },
  detailsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailText: {
    fontSize: 13,
    color: '#78350f',
    fontWeight: '500',
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  streakText: {
    fontSize: 14,
    color: '#ea580c',
  },
  checkContainer: {
    padding: 8,
  },
  subTaskProgressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  subTaskProgressText: {
    fontSize: 12,
    color: '#78350f',
    fontWeight: '500',
  },
  progressBar: {
    flex: 1,
    height: 4,
    backgroundColor: '#e5e7eb',
    borderRadius: 2,
    overflow: 'hidden',
    marginLeft: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
});
