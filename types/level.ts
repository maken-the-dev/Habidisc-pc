import { ImageSourcePropType } from 'react-native';

export interface UserLevel {
  currentLevel: number;
  currentXP: number;
  totalXP: number;
  title: string;
}

export interface Trophy {
  id: string;
  name: string;
  description: string;
  icon: ImageSourcePropType;
  category: 'streak' | 'completion' | 'consistency' | 'specialty' | 'legendary';
  rarity: 'bronze' | 'silver' | 'gold' | 'platinum';
  isUnlocked: boolean;
  unlockedAt?: string;
  progress: number;
  maxProgress: number;
  condition: {
    type: 'streak' | 'completion' | 'consecutive' | 'perfect_week' | 'time_based' | 'habit_type' | 'level_reach' | 'multiple_habits';
    target: number;
    habitType?: 'timer' | 'counter' | 'subtask';
    timeRange?: 'morning' | 'evening';
  };
}

export interface UserProgress {
  level: UserLevel;
  trophies: Trophy[];
  stats: {
    totalHabitsCompleted: number;
    longestStreak: number;
    currentStreak: number;
    consecutiveDays: number;
    perfectWeeks: number;
    timerHabitsCompleted: number;
    counterHabitsCompleted: number;
    subtaskHabitsCompleted: number;
    morningHabitsCompleted: number;
    eveningHabitsCompleted: number;
  };
}

// Hero progression levels
export const HERO_LEVELS = [
  { level: 1, title: 'Initiate', xpRequired: 0 },
  { level: 2, title: 'Hoplite', xpRequired: 100 },
  { level: 3, title: 'Spartan', xpRequired: 300 },
  { level: 4, title: 'Monarch', xpRequired: 600 },
  { level: 5, title: 'Eclipse', xpRequired: 1000 },
  { level: 6, title: 'Paragon', xpRequired: 1500 },
  { level: 7, title: 'Laureate', xpRequired: 2100 },
  { level: 8, title: 'Astral', xpRequired: 2800 },
  { level: 9, title: 'Seraph', xpRequired: 3600 },
  { level: 10, title: 'Titan', xpRequired: 4500 },
];

// XP rewards
export const XP_REWARDS = {
  BASIC_HABIT: 10,
  TIMER_HABIT: 15,
  COUNTER_HABIT: 12,
  SUBTASK_HABIT: 18,
  STREAK_BONUS: 5, // Additional XP per day in streak
  PERFECT_DAY: 50, // All habits completed in a day
};

// Trophy definitions
export const TROPHY_DEFINITIONS: Omit<Trophy, 'isUnlocked' | 'unlockedAt' | 'progress'>[] = [
  // Streak Trophies
  {
    id: 'determined',
    name: 'Determined',
    description: 'Complete a 7-day streak',
    icon: require('../assets/trophies/StreakTrophies/Determined.png'),
    category: 'streak',
    rarity: 'bronze',
    maxProgress: 7,
    condition: { type: 'streak', target: 7 }
  },
  {
    id: 'unwavering',
    name: 'Unwavering',
    description: 'Complete a 30-day streak',
    icon: require('../assets/trophies/StreakTrophies/unwavering.png'),
    category: 'streak',
    rarity: 'silver',
    maxProgress: 30,
    condition: { type: 'streak', target: 30 }
  },
  {
    id: 'unstoppable',
    name: 'Unstoppable',
    description: 'Complete a 100-day streak',
    icon: require('../assets/trophies/StreakTrophies/unstopable.png'),
    category: 'streak',
    rarity: 'gold',
    maxProgress: 100,
    condition: { type: 'streak', target: 100 }
  },
  {
    id: 'iron_will',
    name: 'Iron Will',
    description: 'Complete a 365-day streak',
    icon: require('../assets/trophies/StreakTrophies/ironwill.png'),
    category: 'streak',
    rarity: 'platinum',
    maxProgress: 365,
    condition: { type: 'streak', target: 365 }
  },

  // Completion Trophies
  {
    id: 'self_controlled',
    name: 'Self-Controlled',
    description: 'Complete 25 habits',
    icon: require('../assets/trophies/CompletionTrophies/selfcontrol.png'),
    category: 'completion',
    rarity: 'bronze',
    maxProgress: 25,
    condition: { type: 'completion', target: 25 }
  },
  {
    id: 'disciplined',
    name: 'Disciplined',
    description: 'Complete 100 habits',
    icon: require('../assets/trophies/CompletionTrophies/Disciplined.png'),
    category: 'completion',
    rarity: 'silver',
    maxProgress: 100,
    condition: { type: 'completion', target: 100 }
  },
  {
    id: 'relentless',
    name: 'Relentless',
    description: 'Complete 500 habits',
    icon: require('../assets/trophies/CompletionTrophies/Relentless.png'),
    category: 'completion',
    rarity: 'gold',
    maxProgress: 500,
    condition: { type: 'completion', target: 500 }
  },
  {
    id: 'limitless',
    name: 'Limitless',
    description: 'Complete 1000 habits',
    icon: require('../assets/trophies/CompletionTrophies/Limitless.png'),
    category: 'completion',
    rarity: 'platinum',
    maxProgress: 1000,
    condition: { type: 'completion', target: 1000 }
  },

  // Consistency Trophies
  {
    id: 'reliable',
    name: 'Reliable',
    description: '7 consecutive days of habit completion',
    icon: require('../assets/trophies/ConsistencyTrophies/Reliable.png'),
    category: 'consistency',
    rarity: 'bronze',
    maxProgress: 7,
    condition: { type: 'consecutive', target: 7 }
  },
  {
    id: 'committed',
    name: 'Committed',
    description: '30 consecutive days of habit completion',
    icon: require('../assets/trophies/ConsistencyTrophies/Committed.png'),
    category: 'consistency',
    rarity: 'silver',
    maxProgress: 30,
    condition: { type: 'consecutive', target: 30 }
  },
  {
    id: 'devoted',
    name: 'Devoted',
    description: '90 consecutive days of habit completion',
    icon: require('../assets/trophies/ConsistencyTrophies/Devoted.png'),
    category: 'consistency',
    rarity: 'gold',
    maxProgress: 90,
    condition: { type: 'consecutive', target: 90 }
  },
  {
    id: 'unbreakable',
    name: 'Unbreakable',
    description: '180 consecutive days of habit completion',
    icon: require('../assets/trophies/ConsistencyTrophies/Unbreakable.png'),
    category: 'consistency',
    rarity: 'platinum',
    maxProgress: 180,
    condition: { type: 'consecutive', target: 180 }
  },

  // Specialty Trophies
  {
    id: 'perfectionist',
    name: 'Perfectionist',
    description: 'Complete a perfect week (100% habits)',
    icon: require('../assets/trophies/SpecialtyTrophies/Perfectionist.png'),
    category: 'specialty',
    rarity: 'gold',
    maxProgress: 1,
    condition: { type: 'perfect_week', target: 1 }
  },
  {
    id: 'early_bird',
    name: 'Early Bird',
    description: 'Complete 50 habits before noon',
    icon: require('../assets/trophies/SpecialtyTrophies/Early Bird.png'),
    category: 'specialty',
    rarity: 'silver',
    maxProgress: 50,
    condition: { type: 'time_based', target: 50, timeRange: 'morning' }
  },
  {
    id: 'night_owl',
    name: 'Night Owl',
    description: 'Complete 50 habits after 6 PM',
    icon: require('../assets/trophies/SpecialtyTrophies/Night Owl.png'),
    category: 'specialty',
    rarity: 'silver',
    maxProgress: 50,
    condition: { type: 'time_based', target: 50, timeRange: 'evening' }
  },
  {
    id: 'focused',
    name: 'Focused',
    description: 'Complete 100 timer-based habits',
    icon: require('../assets/trophies/SpecialtyTrophies/Focused.png'),
    category: 'specialty',
    rarity: 'silver',
    maxProgress: 100,
    condition: { type: 'habit_type', target: 100, habitType: 'timer' }
  },
  {
    id: 'methodical',
    name: 'Methodical',
    description: 'Complete 100 subtask habits',
    icon: require('../assets/trophies/SpecialtyTrophies/Methodical.png'),
    category: 'specialty',
    rarity: 'silver',
    maxProgress: 100,
    condition: { type: 'habit_type', target: 100, habitType: 'subtask' }
  },
  {
    id: 'persistent',
    name: 'Persistent',
    description: 'Complete 100 counter habits',
    icon: require('../assets/trophies/SpecialtyTrophies/Persistent.png'),
    category: 'specialty',
    rarity: 'silver',
    maxProgress: 100,
    condition: { type: 'habit_type', target: 100, habitType: 'counter' }
  },

  // Legendary Trophies
  {
    id: 'transformer',
    name: 'Transformer',
    description: 'Reach Laureate level',
    icon: require('../assets/trophies/Legendary/Transformer.png'),
    category: 'legendary',
    rarity: 'gold',
    maxProgress: 1,
    condition: { type: 'level_reach', target: 7 }
  },
  {
    id: 'godlike',
    name: 'Godlike',
    description: 'Reach Titan level',
    icon: require('../assets/trophies/Legendary/Godlike.png'),
    category: 'legendary',
    rarity: 'platinum',
    maxProgress: 1,
    condition: { type: 'level_reach', target: 10 }
  },
  {
    id: 'balanced',
    name: 'Balanced',
    description: 'Maintain 5+ active habits for 30 days',
    icon: require('../assets/trophies/Legendary/Balanced.png'),
    category: 'legendary',
    rarity: 'gold',
    maxProgress: 30,
    condition: { type: 'multiple_habits', target: 30 }
  },
  {
    id: 'momentum',
    name: 'Momentum',
    description: 'Complete 10 habits in one day',
    icon: require('../assets/trophies/Legendary/Momentum.png'),
    category: 'legendary',
    rarity: 'silver',
    maxProgress: 10,
    condition: { type: 'multiple_habits', target: 10 }
  },
];
