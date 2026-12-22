import AsyncStorage from '@react-native-async-storage/async-storage';
import { Habit } from '../types/habit';
import { softenHabitColor } from './habitColor';
import { isTodo, normalizeHabit } from './habitHelpers';
import { unpackLibraryFromCloud } from './syncTombstones';

export const HABIT_STORAGE_KEY = 'habit-hero-data';
export const TEMPLATE_STORAGE_KEY = 'habit-templates';

export interface HabitTemplate {
  id: string;
  name: string;
  habits: Habit[];
  deletedItems?: Record<string, string>;
  deletedTemplates?: Record<string, string>;
}

export const HABIT_COLOR_SCHEME = 'soft-v1';

export interface HabitLibrary {
  activeId: string;
  templates: HabitTemplate[];
  todos?: Habit[];
  colorScheme?: string;
  deletedItems?: Record<string, string>;
  deletedTemplates?: Record<string, string>;
}

const normalizeList = (habits: Habit[]): Habit[] =>
  habits.map(habit => normalizeHabit({
    ...habit,
    completions: habit.completions && typeof habit.completions === 'object' ? habit.completions : {},
    createdAt: habit.createdAt || new Date().toISOString(),
    hasSubTasks: !!habit.hasSubTasks,
    requireAllSubTasks: habit.requireAllSubTasks ?? true,
  }));

export const freshTemplateId = (): string => `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const copyHabitsForTemplate = (habits: Habit[]): Habit[] => {
  const stamp = Date.now().toString(36);
  return normalizeList(habits.map((habit, index) => ({
    ...habit,
    id: `${stamp}-${index}-${habit.id}`,
  })));
};

const emptyLibrary = (): HabitLibrary => {
  const id = 'main';
  return { activeId: id, colorScheme: HABIT_COLOR_SCHEME, templates: [{ id, name: 'My habits', habits: [] }] };
};

const soften = (habit: Habit): Habit => (
  habit.color ? { ...habit, color: softenHabitColor(habit.color) } : habit
);

const hoistTodos = (templates: HabitTemplate[], stored: Habit[] = []): { templates: HabitTemplate[]; todos: Habit[] } => {
  const todos: Habit[] = [];
  const seen = new Set<string>();
  const keep = (habit: Habit) => {
    if (seen.has(habit.id)) return;
    seen.add(habit.id);
    todos.push(habit);
  };
  stored.filter(isTodo).forEach(keep);
  return {
    todos,
    templates: templates.map(template => ({
      ...template,
      habits: template.habits.filter(habit => {
        if (!isTodo(habit)) return true;
        keep(habit);
        return false;
      }),
    })),
  };
};

const applyColorScheme = (library: HabitLibrary): HabitLibrary => {
  if (library.colorScheme === HABIT_COLOR_SCHEME) return library;
  return {
    ...library,
    colorScheme: HABIT_COLOR_SCHEME,
    todos: (library.todos ?? []).map(soften),
    templates: library.templates.map(template => ({
      ...template,
      habits: template.habits.map(soften),
    })),
  };
};

export const withActiveHabits = (library: HabitLibrary, next: Habit[]): HabitLibrary => ({
  ...library,
  todos: next.filter(isTodo),
  templates: library.templates.map(template =>
    template.id === library.activeId ? { ...template, habits: next.filter(habit => !isTodo(habit)) } : template
  ),
});

const isLibrary = (value: unknown): value is HabitLibrary => {
  if (!value || typeof value !== 'object') return false;
  const library = value as HabitLibrary;
  return typeof library.activeId === 'string'
    && Array.isArray(library.templates)
    && library.templates.every(template =>
      template
      && typeof template.id === 'string'
      && typeof template.name === 'string'
      && Array.isArray(template.habits)
    );
};

export async function loadHabitLibrary(): Promise<HabitLibrary> {
  try {
    const saved = await AsyncStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (isLibrary(parsed) && parsed.templates.length > 0) {
        const named = parsed.templates.map(template => ({
          ...template,
          name: template.name.trim() || 'Untitled',
          habits: normalizeList(template.habits),
        }));
        const { templates, todos } = hoistTodos(named, normalizeList(parsed.todos ?? []));
        const activeId = templates.some(template => template.id === parsed.activeId)
          ? parsed.activeId
          : templates[0].id;
        return applyColorScheme(unpackLibraryFromCloud({
          activeId,
          templates,
          todos,
          colorScheme: parsed.colorScheme,
          deletedItems: parsed.deletedItems,
          deletedTemplates: parsed.deletedTemplates,
        }));
      }
    }
  } catch (error) {
    console.error('Failed to load habit templates:', error);
  }

  try {
    const savedHabits = await AsyncStorage.getItem(HABIT_STORAGE_KEY);
    if (savedHabits) {
      const parsed: unknown = JSON.parse(savedHabits);
      if (Array.isArray(parsed)) {
        const { templates, todos } = hoistTodos([
          { id: 'main', name: 'My habits', habits: normalizeList(parsed as Habit[]) },
        ]);
        return applyColorScheme({ activeId: 'main', templates, todos });
      }
    }
  } catch (error) {
    console.error('Failed to migrate habits into a template:', error);
  }

  return emptyLibrary();
}

export async function saveHabitLibrary(library: HabitLibrary): Promise<void> {
  const active = library.templates.find(template => template.id === library.activeId);
  const habits = (active?.habits ?? []).filter(habit => !isTodo(habit));
  await AsyncStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify({ ...library, todos: library.todos ?? [] }));
  await AsyncStorage.setItem(HABIT_STORAGE_KEY, JSON.stringify([...habits, ...(library.todos ?? [])]));
}

export const collectTodos = (library: HabitLibrary | null): Habit[] => {
  if (!library) return [];
  const todos: Habit[] = [];
  const seen = new Set<string>();
  const keep = (habit: Habit) => {
    if (!isTodo(habit) || seen.has(habit.id)) return;
    seen.add(habit.id);
    todos.push(habit);
  };
  (library.todos ?? []).forEach(keep);
  library.templates.forEach(template => {
    if (template.id === '__habidisc_sync__') return;
    template.habits.forEach(keep);
  });
  return todos;
};

export const activeHabits = (library: HabitLibrary | null): Habit[] => {
  if (!library) return [];
  const habits = library.templates.find(template => template.id === library.activeId)?.habits ?? [];
  return [...habits.filter(habit => !isTodo(habit)), ...collectTodos(library)];
};
