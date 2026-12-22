import type { HabitLibrary, HabitTemplate } from './habitTemplates';
import { activeHabits, collectTodos } from './habitTemplates';
import { habitActionAt, normalizeHabit } from './habitHelpers';
import { supabase } from './supabase';
import type { Habit, HabitCompletion } from '../types/habit';

type HabitRow = {
  id: string;
  user_id: string;
  template_id: string;
  payload: Habit;
  updated_at: string;
};

type TodoRow = {
  id: string;
  user_id: string;
  payload: Habit;
  updated_at: string;
};

let pushChain: Promise<void> = Promise.resolve();

function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const row of rows) {
    if (!row.id || seen.has(row.id)) continue;
    seen.add(row.id);
    unique.push(row);
  }
  return unique;
}

async function replaceRows(
  table: 'habits' | 'todos',
  userId: string,
  rows: Array<HabitRow | TodoRow>,
  onConflict: string,
) {
  if (!supabase) return;
  if (rows.length) {
    const { error } = await supabase.from(table).upsert(rows, { onConflict });
    if (error) throw error;
  }
  const keep = new Set(rows.map((row) => row.id));
  const { data, error: listError } = await supabase.from(table).select('id').eq('user_id', userId);
  if (listError) throw listError;
  const stale = (data ?? []).map((row) => row.id).filter((id) => !keep.has(id));
  if (!stale.length) return;
  const { error: deleteError } = await supabase.from(table).delete().eq('user_id', userId).in('id', stale);
  if (deleteError) throw deleteError;
}

function mergeCompletion(local?: HabitCompletion, remote?: HabitCompletion): HabitCompletion | undefined {
  if (!local) return remote;
  if (!remote) return local;
  const localAt = local.completedAt ? Date.parse(local.completedAt) : 0;
  const remoteAt = remote.completedAt ? Date.parse(remote.completedAt) : 0;
  const newer = remoteAt > localAt ? remote : local;
  return {
    ...remote,
    ...local,
    ...newer,
    completed: Boolean(local.completed || remote.completed),
    subTasks: { ...(remote.subTasks ?? {}), ...(local.subTasks ?? {}) },
    counterValue: Math.max(local.counterValue ?? 0, remote.counterValue ?? 0) || newer.counterValue,
  };
}

function mergeHabit(local: Habit, remote: Habit): Habit {
  const completions: Record<string, HabitCompletion> = { ...(remote.completions ?? {}) };
  Object.entries(local.completions ?? {}).forEach(([date, value]) => {
    const merged = mergeCompletion(value, completions[date]);
    if (merged) completions[date] = merged;
  });
  const localNewer = habitActionAt(local) >= habitActionAt(remote);
  const newer = localNewer ? local : remote;
  const older = localNewer ? remote : local;
  return normalizeHabit({
    ...older,
    ...newer,
    completions,
  });
}

function mergeHabitLists(local: Habit[], remote: Habit[]): Habit[] {
  const byId = new Map<string, Habit>();
  remote.forEach((habit) => byId.set(habit.id, habit));
  local.forEach((habit) => {
    const existing = byId.get(habit.id);
    byId.set(habit.id, existing ? mergeHabit(habit, existing) : habit);
  });
  return [...byId.values()];
}

export function mergeHabitLibraries(local: HabitLibrary, remote: HabitLibrary | null): HabitLibrary {
  if (!remote) return local;
  const templates = new Map<string, HabitTemplate>();
  remote.templates.forEach((template) => templates.set(template.id, template));
  local.templates.forEach((template) => {
    const existing = templates.get(template.id);
    templates.set(template.id, existing
      ? {
          ...existing,
          ...template,
          habits: mergeHabitLists(template.habits, existing.habits),
        }
      : template);
  });
  const mergedTemplates = [...templates.values()];
  const activeId = mergedTemplates.some((template) => template.id === local.activeId)
    ? local.activeId
    : remote.activeId || mergedTemplates[0]?.id || local.activeId;
  return {
    activeId,
    colorScheme: local.colorScheme ?? remote.colorScheme,
    templates: mergedTemplates,
    todos: mergeHabitLists(collectTodos(local), collectTodos(remote)),
  };
}

export function omitLibraryIds(library: HabitLibrary, ids: Set<string>): HabitLibrary {
  if (!ids.size) return library;
  return {
    ...library,
    templates: library.templates.map((template) => ({
      ...template,
      habits: template.habits.filter((habit) => !ids.has(habit.id)),
    })),
    todos: collectTodos(library).filter((todo) => !ids.has(todo.id)),
  };
}

export function omitDeletedTemplates(library: HabitLibrary, ids: Set<string>): HabitLibrary {
  if (!ids.size) return library;
  const templates = library.templates.filter((template) => !ids.has(template.id));
  if (!templates.length) return library;
  const activeId = templates.some((template) => template.id === library.activeId)
    ? library.activeId
    : templates[0].id;
  return { ...library, templates, activeId };
}

function attachCloudRows(
  library: HabitLibrary,
  habitRows: Array<{ id: string; template_id: string; payload: Habit }>,
  todoRows: Array<{ id: string; payload: Habit }>,
): HabitLibrary {
  const templates = library.templates.map((template) => ({
    ...template,
    habits: [...template.habits],
  }));
  const byTemplate = new Map(templates.map((template) => [template.id, template]));
  habitRows.forEach((row) => {
    if (!row?.payload) return;
    const habit = normalizeHabit(row.payload);
    if (habit.kind === 'todo') return;
    let template = byTemplate.get(row.template_id);
    if (!template) {
      template = { id: row.template_id || library.activeId, name: 'My habits', habits: [] };
      templates.push(template);
      byTemplate.set(template.id, template);
    }
    const index = template.habits.findIndex((item) => item.id === habit.id);
    if (index >= 0) template.habits[index] = mergeHabit(template.habits[index], habit);
    else template.habits.push(habit);
  });
  return {
    ...library,
    templates,
    todos: mergeHabitLists(
      collectTodos(library),
      todoRows.filter((row) => row?.payload).map((row) => normalizeHabit(row.payload)),
    ),
  };
}

export async function pullCloudLibrary(userId: string): Promise<HabitLibrary | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('habit_libraries')
    .select('active_id, color_scheme, templates, todos')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;

  const [{ data: habitRows, error: habitError }, { data: todoRows, error: todoError }] = await Promise.all([
    supabase.from('habits').select('id, template_id, payload').eq('user_id', userId),
    supabase.from('todos').select('id, payload').eq('user_id', userId),
  ]);
  if (habitError) throw habitError;
  if (todoError) throw todoError;

  const templates = Array.isArray(data?.templates) ? data.templates : [];
  const base: HabitLibrary | null = templates.length
    ? {
        activeId: data?.active_id || templates[0].id,
        colorScheme: data?.color_scheme ?? undefined,
        templates: templates.map((template: HabitLibrary['templates'][number]) => ({
          ...template,
          habits: (template.habits ?? []).map(normalizeHabit),
        })),
        todos: Array.isArray(data?.todos) ? data.todos.map(normalizeHabit) : [],
      }
    : (habitRows?.length || todoRows?.length)
      ? {
          activeId: data?.active_id || 'main',
          colorScheme: data?.color_scheme ?? undefined,
          templates: [{ id: data?.active_id || 'main', name: 'My habits', habits: [] }],
          todos: [],
        }
      : null;
  if (!base) return null;
  return attachCloudRows(base, habitRows ?? [], todoRows ?? []);
}

async function pushCloudLibraryNow(userId: string, library: HabitLibrary): Promise<void> {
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

  const habitRows = uniqueById(
    library.templates.flatMap((template) =>
      template.habits
        .filter((habit) => habit.kind !== 'todo')
        .map((habit: Habit) => ({
          id: habit.id,
          user_id: userId,
          template_id: template.id,
          payload: habit,
          updated_at: new Date().toISOString(),
        })),
    ),
  );
  const todoRows = uniqueById(
    todos.map((todo) => ({
      id: todo.id,
      user_id: userId,
      payload: todo,
      updated_at: new Date().toISOString(),
    })),
  );

  await replaceRows('habits', userId, habitRows, 'user_id,id');
  await replaceRows('todos', userId, todoRows, 'user_id,id');
  void activeHabits;
}

export async function pushCloudLibrary(userId: string, library: HabitLibrary): Promise<void> {
  const run = pushChain.then(() => pushCloudLibraryNow(userId, library), () => pushCloudLibraryNow(userId, library));
  pushChain = run.then(() => undefined, () => undefined);
  return run;
}

export function libraryHasData(library: HabitLibrary | null): boolean {
  if (!library) return false;
  return library.templates.length > 0
    || library.templates.some((template) => template.habits.length > 0)
    || (library.todos?.length ?? 0) > 0;
}
