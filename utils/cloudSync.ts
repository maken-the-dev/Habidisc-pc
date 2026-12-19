import type { HabitLibrary } from './habitTemplates';
import { activeHabits, collectTodos } from './habitTemplates';
import { normalizeHabit } from './habitHelpers';
import { supabase } from './supabase';
import type { Habit } from '../types/habit';

export async function pullCloudLibrary(userId: string): Promise<HabitLibrary | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('habit_libraries')
    .select('active_id, color_scheme, templates, todos')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const templates = Array.isArray(data.templates) ? data.templates : [];
  if (!templates.length) return null;
  return {
    activeId: data.active_id || templates[0].id,
    colorScheme: data.color_scheme ?? undefined,
    templates: templates.map((template: HabitLibrary['templates'][number]) => ({
      ...template,
      habits: (template.habits ?? []).map(normalizeHabit),
    })),
    todos: Array.isArray(data.todos) ? data.todos.map(normalizeHabit) : [],
  };
}

export async function pushCloudLibrary(userId: string, library: HabitLibrary): Promise<void> {
  if (!supabase) return;
  const todos = collectTodos(library);
  const { error } = await supabase.from('habit_libraries').upsert({
    user_id: userId,
    active_id: library.activeId,
    color_scheme: library.colorScheme ?? null,
    templates: library.templates,
    todos,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;

  await supabase.from('habits').delete().eq('user_id', userId);
  await supabase.from('todos').delete().eq('user_id', userId);

  const habitRows = library.templates.flatMap((template) =>
    template.habits
      .filter((habit) => habit.kind !== 'todo')
      .map((habit: Habit) => ({
        id: habit.id,
        user_id: userId,
        template_id: template.id,
        payload: habit,
        updated_at: new Date().toISOString(),
      })),
  );
  if (habitRows.length) {
    const { error: habitError } = await supabase.from('habits').insert(habitRows);
    if (habitError) throw habitError;
  }
  if (todos.length) {
    const { error: todoError } = await supabase.from('todos').insert(
      todos.map((todo) => ({
        id: todo.id,
        user_id: userId,
        payload: todo,
        updated_at: new Date().toISOString(),
      })),
    );
    if (todoError) throw todoError;
  }
  void activeHabits;
}

export function libraryHasData(library: HabitLibrary | null): boolean {
  if (!library) return false;
  return library.templates.some((template) => template.habits.length > 0) || (library.todos?.length ?? 0) > 0;
}
