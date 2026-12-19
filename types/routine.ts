export type RoutineCategory =
  | 'class'
  | 'study'
  | 'work'
  | 'exercise'
  | 'personal'
  | 'activity'
  | 'home';

export type RoutineGroupId = 'A' | 'B' | 'C';

/** 0 = Monday … 6 = Sunday */
export type RoutineWeekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface RoutineEvent {
  id: string;
  title: string;
  category: RoutineCategory;
  weekday: RoutineWeekday;
  startMinutes: number;
  endMinutes: number;
  group: RoutineGroupId | null;
  location: string;
  color: string;
  notes: string;
  repeat: 'none' | 'weekly';
  /** Monday of the week this one-off belongs to, YYYY-MM-DD */
  weekStart?: string;
}

export interface RoutineDraft {
  title: string;
  category: RoutineCategory;
  weekday: RoutineWeekday;
  startMinutes: number;
  endMinutes: number;
  group: RoutineGroupId | null;
  location: string;
  color: string;
  notes: string;
  repeat: 'none' | 'weekly';
}
