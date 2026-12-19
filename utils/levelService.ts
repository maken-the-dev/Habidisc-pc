import { Habit } from '../types/habit';
import {
    HERO_LEVELS,
    Trophy,
    TROPHY_DEFINITIONS,
    UserLevel,
    UserProgress,
    XP_REWARDS
} from '../types/level';
import { getCurrentStreak } from './habitHelpers';

export class LevelService {
  /**
   * Calculate total XP from habits
   */
  static calculateTotalXP(habits: Habit[]): number {
    let totalXP = 0;
    
    habits.forEach(habit => {
      Object.values(habit.completions).forEach(completion => {
        if (completion.completed) {
          // Base XP for completion
          if (habit.timerConfig?.enabled) {
            totalXP += XP_REWARDS.TIMER_HABIT;
          } else if (habit.counterConfig?.enabled) {
            totalXP += XP_REWARDS.COUNTER_HABIT;
          } else if (habit.hasSubTasks) {
            totalXP += XP_REWARDS.SUBTASK_HABIT;
          } else {
            totalXP += XP_REWARDS.BASIC_HABIT;
          }
        }
      });
    });
    
    return totalXP;
  }

  /**
   * Calculate current level from XP
   */
  static calculateLevel(totalXP: number): UserLevel {
    let currentLevel = 1;
    let currentXP = totalXP;
    
    // Find the highest level achieved
    for (let i = HERO_LEVELS.length - 1; i >= 0; i--) {
      if (totalXP >= HERO_LEVELS[i].xpRequired) {
        currentLevel = HERO_LEVELS[i].level;
        currentXP = totalXP - HERO_LEVELS[i].xpRequired;
        break;
      }
    }
    
    const levelData = HERO_LEVELS.find(l => l.level === currentLevel) || HERO_LEVELS[0];
    
    return {
      currentLevel,
      currentXP,
      totalXP,
      title: levelData.title
    };
  }

  /**
   * Get XP required for next level
   */
  static getXPForNextLevel(currentLevel: number): number {
    if (currentLevel >= HERO_LEVELS.length) return 0; // Max level
    
    const nextLevelData = HERO_LEVELS.find(l => l.level === currentLevel + 1);
    const currentLevelData = HERO_LEVELS.find(l => l.level === currentLevel);
    
    if (!nextLevelData || !currentLevelData) return 0;
    
    return nextLevelData.xpRequired - currentLevelData.xpRequired;
  }

  /**
   * Calculate user progress and stats
   */
  static calculateUserProgress(habits: Habit[]): UserProgress {
    const totalXP = this.calculateTotalXP(habits);
    const level = this.calculateLevel(totalXP);
    
    // Calculate stats
    const stats = this.calculateStats(habits);
    
    // Calculate trophies progress
    const trophies = this.calculateTrophies(habits, stats, level);
    
    return {
      level,
      trophies,
      stats
    };
  }

  /**
   * Calculate user statistics
   */
  private static calculateStats(habits: Habit[]) {
    let totalHabitsCompleted = 0;
    let longestStreak = 0;
    let perfectWeeks = 0;
    let timerHabitsCompleted = 0;
    let counterHabitsCompleted = 0;
    let subtaskHabitsCompleted = 0;
    let morningHabitsCompleted = 0;
    let eveningHabitsCompleted = 0;

    habits.forEach(habit => {
      // Count completions by type
      Object.entries(habit.completions).forEach(([date, completion]) => {
        if (completion.completed) {
          totalHabitsCompleted++;
          
          // Count by habit type
          if (habit.timerConfig?.enabled) {
            timerHabitsCompleted++;
          } else if (habit.counterConfig?.enabled) {
            counterHabitsCompleted++;
          } else if (habit.hasSubTasks) {
            subtaskHabitsCompleted++;
          }

          // Count by time (simplified check)
          if (habit.time) {
            const hour = parseInt(habit.time.split(':')[0]);
            if (hour < 12) {
              morningHabitsCompleted++;
            } else if (hour >= 18) {
              eveningHabitsCompleted++;
            }
          }
        }
      });

      // Calculate longest streak
      const streak = getCurrentStreak(habit);
      if (streak > longestStreak) {
        longestStreak = streak;
      }
    });

    // Calculate current streak (simplified - could be more sophisticated)
    const currentStreak = habits.length > 0 ? getCurrentStreak(habits[0]) : 0;
    
    // Calculate consecutive days (simplified)
    const consecutiveDays = this.calculateConsecutiveDays(habits);

    return {
      totalHabitsCompleted,
      longestStreak,
      currentStreak,
      consecutiveDays,
      perfectWeeks,
      timerHabitsCompleted,
      counterHabitsCompleted,
      subtaskHabitsCompleted,
      morningHabitsCompleted,
      eveningHabitsCompleted,
    };
  }

  /**
   * Calculate consecutive days of habit completion
   */
  private static calculateConsecutiveDays(habits: Habit[]): number {
    if (habits.length === 0) return 0;

    const today = new Date();
    let consecutiveDays = 0;
    
    // Check each day going backwards from today
    for (let i = 0; i < 365; i++) {
      const checkDate = new Date(today);
      checkDate.setDate(today.getDate() - i);
      const dateString = checkDate.toISOString().split('T')[0];
      
      // Check if any habit was completed on this date
      const hasCompletionOnDate = habits.some(habit => 
        habit.completions[dateString]?.completed
      );
      
      if (hasCompletionOnDate) {
        consecutiveDays++;
      } else {
        break; // Streak is broken
      }
    }
    
    return consecutiveDays;
  }

  /**
   * Calculate trophy progress
   */
  private static calculateTrophies(habits: Habit[], stats: any, level: UserLevel): Trophy[] {
    return TROPHY_DEFINITIONS.map(trophyDef => {
      let progress = 0;
      let isUnlocked = false;

      // Calculate progress based on trophy condition
      switch (trophyDef.condition.type) {
        case 'streak':
          progress = Math.min(stats.longestStreak, trophyDef.condition.target);
          isUnlocked = stats.longestStreak >= trophyDef.condition.target;
          break;
          
        case 'completion':
          progress = Math.min(stats.totalHabitsCompleted, trophyDef.condition.target);
          isUnlocked = stats.totalHabitsCompleted >= trophyDef.condition.target;
          break;
          
        case 'consecutive':
          progress = Math.min(stats.consecutiveDays, trophyDef.condition.target);
          isUnlocked = stats.consecutiveDays >= trophyDef.condition.target;
          break;
          
        case 'habit_type':
          if (trophyDef.condition.habitType === 'timer') {
            progress = Math.min(stats.timerHabitsCompleted, trophyDef.condition.target);
            isUnlocked = stats.timerHabitsCompleted >= trophyDef.condition.target;
          } else if (trophyDef.condition.habitType === 'counter') {
            progress = Math.min(stats.counterHabitsCompleted, trophyDef.condition.target);
            isUnlocked = stats.counterHabitsCompleted >= trophyDef.condition.target;
          } else if (trophyDef.condition.habitType === 'subtask') {
            progress = Math.min(stats.subtaskHabitsCompleted, trophyDef.condition.target);
            isUnlocked = stats.subtaskHabitsCompleted >= trophyDef.condition.target;
          }
          break;
          
        case 'time_based':
          if (trophyDef.condition.timeRange === 'morning') {
            progress = Math.min(stats.morningHabitsCompleted, trophyDef.condition.target);
            isUnlocked = stats.morningHabitsCompleted >= trophyDef.condition.target;
          } else if (trophyDef.condition.timeRange === 'evening') {
            progress = Math.min(stats.eveningHabitsCompleted, trophyDef.condition.target);
            isUnlocked = stats.eveningHabitsCompleted >= trophyDef.condition.target;
          }
          break;
          
        case 'level_reach':
          progress = level.currentLevel >= trophyDef.condition.target ? 1 : 0;
          isUnlocked = level.currentLevel >= trophyDef.condition.target;
          break;
          
        case 'perfect_week':
        case 'multiple_habits':
          // TODO: Implement more complex logic for these
          progress = 0;
          isUnlocked = false;
          break;
      }

      return {
        ...trophyDef,
        isUnlocked,
        progress,
        unlockedAt: isUnlocked ? new Date().toISOString() : undefined
      };
    });
  }
}
