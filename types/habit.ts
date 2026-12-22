export interface SubTask {
  id: string;
  title: string;
  /** @deprecated Per-day completion lives in completions[date].subTasks */
  completed?: boolean;
}

export interface CounterConfig {
  enabled: boolean;
  target: number; // target count (e.g., 8 glasses)
  unit: string; // unit name (e.g., "glasses", "pages", "exercises")
}

export interface TimerConfig {
  enabled: boolean;
  duration: number; // duration in minutes
  soundEnabled: boolean;
}

export interface NotificationConfig {
  mode: 'alarm' | 'notification' | 'silent';
}

export interface HabitCompletion {
  completed: boolean;
  subTasks?: Record<string, boolean>; // subtask id -> completed
  counterValue?: number; // current counter value
  timerCompleted?: boolean; // whether timer was completed today
  completedAt?: string;
}

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  time?: string;
  /** Optional end time `HH:mm`. Defaults to 30 minutes after `time` when omitted. */
  endTime?: string;
  /** Per-weekday clock. JS weekday 0=Sun … 6=Sat. Days without an entry use `time` / `endTime`. */
  dayTimes?: Partial<Record<number, { time: string; endTime?: string }>>;
  location?: string;
  frequency?: string;
  /** Days this habit is active: 0=Sunday … 6=Saturday */
  scheduleDays?: number[];
  description?: string;
  createdAt: string;
  /** Last local create or edit. Sync keeps the newer action when the same habit changes on two devices. */
  updatedAt?: string;
  hasSubTasks: boolean;
  subTasks?: SubTask[];
  requireAllSubTasks: boolean; // whether all sub-tasks must be completed to mark habit as done
  counterConfig?: CounterConfig; // counter configuration
  timerConfig?: TimerConfig; // timer configuration
  notificationConfig?: NotificationConfig; // notification configuration
  /** One-off to-do day, YYYY-MM-DD. When set, the habit shows on that day instead of every matching weekday. */
  dueDate?: string;
  flagged?: boolean;
  soundAlert?: boolean;
  /** To-dos stay off the habit lists, routine, and disc. */
  kind?: 'todo';
  completions: Record<string, HabitCompletion>; // date string -> completion data
}

export interface DailyStats {
  date: string;
  completed: number;
  total: number;
}
