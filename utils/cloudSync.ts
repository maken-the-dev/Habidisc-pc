import type { HabitLibrary, HabitTemplate } from './habitTemplates';
import { activeHabits, collectTodos } from './habitTemplates';
import { habitActionAt, isTodo, normalizeHabit } from './habitHelpers';
import { supabase } from './supabase';
import type { Habit, HabitCompletion } from '../types/habit';
import {
  SYNC_TOMBSTONE_TEMPLATE_ID,
  applyTombstones,
  mergeTombstoneMaps,
  packLibraryForCloud,
  readTombstones,
  unpackLibraryFromCloud,
} from './syncTombstones';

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

function stripTodosFromTemplates(templates: HabitTemplate[]): HabitTemplate[] {
  return templates
    .filter((template) => template.id !== SYNC_TOMBSTONE_TEMPLATE_ID)
    .map((template) => ({
      ...template,
      habits: template.habits.filter((habit) => !isTodo(habit)),
    }));
}

export function mergeHabitLibraries(local: HabitLibrary, remote: HabitLibrary | null): HabitLibrary {
  const left = unpackLibraryFromCloud(local);
  if (!remote) return applyTombstones(left);
  const right = unpackLibraryFromCloud(remote);
  const templates = new Map<string, HabitTemplate>();
  right.templates.forEach((template) => templates.set(template.id, template));
  left.templates.forEach((template) => {
    const existing = templates.get(template.id);
    templates.set(template.id, existing
      ? {
          ...existing,
          ...template,
          habits: mergeHabitLists(template.habits, existing.habits),
        }
      : template);
  });
  const mergedTemplates = stripTodosFromTemplates([...templates.values()]);
  const activeId = mergedTemplates.some((template) => template.id === left.activeId)
    ? left.activeId
    : right.activeId || mergedTemplates[0]?.id || left.activeId;
  return applyTombstones({
    activeId,
    colorScheme: left.colorScheme ?? right.colorScheme,
    templates: mergedTemplates,
    todos: mergeHabitLists(collectTodos(left), collectTodos(right)),
    deletedItems: mergeTombstoneMaps(left.deletedItems, right.deletedItems),
    deletedTemplates: mergeTombstoneMaps(left.deletedTemplates, right.deletedTemplates),
  });
}

export function omitLibraryIds(library: HabitLibrary, ids: Set<string>): HabitLibrary {
  if (!ids.size) return applyTombstones(library);
  const deletedItems = { ...(library.deletedItems ?? {}) };
  const at = new Date().toISOString();
  ids.forEach((id) => {
    if (!deletedItems[id]) deletedItems[id] = at;
  });
  return applyTombstones({
    ...library,
    templates: library.templates.map((template) => ({
      ...template,
      habits: template.habits.filter((habit) => !ids.has(habit.id)),
    })),
    todos: collectTodos(library).filter((todo) => !ids.has(todo.id)),
    deletedItems,
  });
}

export function omitDeletedTemplates(library: HabitLibrary, ids: Set<string>): HabitLibrary {
  if (!ids.size) return applyTombstones(library);
  const deletedTemplates = { ...(library.deletedTemplates ?? {}) };
  const at = new Date().toISOString();
  ids.forEach((id) => {
    if (!deletedTemplates[id]) deletedTemplates[id] = at;
  });
  return applyTombstones({ ...library, deletedTemplates });
}

function attachCloudRows(
  library: HabitLibrary,
  habitRows: Array<{ id: string; template_id: string; payload: Habit }>,
  todoRows: Array<{ id: string; payload: Habit }>,
): HabitLibrary {
  const tombstones = readTombstones(library);
  const deletedItems = new Set(Object.keys(tombstones.deletedItems));
  const deletedTemplates = new Set(Object.keys(tombstones.deletedTemplates));
  const templates = library.templates
    .filter((template) => template.id !== SYNC_TOMBSTONE_TEMPLATE_ID && !deletedTemplates.has(template.id))
    .map((template) => ({
      ...template,
      habits: [...template.habits],
    }));
  const byTemplate = new Map(templates.map((template) => [template.id, template]));
  habitRows.forEach((row) => {
    if (!row?.payload || deletedItems.has(row.id) || deletedTemplates.has(row.template_id)) return;
    const habit = normalizeHabit(row.payload);
    if (habit.kind === 'todo' || deletedItems.has(habit.id)) return;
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
  return applyTombstones({
    ...library,
    templates,
    todos: mergeHabitLists(
      collectTodos(library),
      todoRows
        .filter((row) => row?.payload && !deletedItems.has(row.id))
        .map((row) => normalizeHabit(row.payload))
        .filter((todo) => !deletedItems.has(todo.id)),
    ),
    deletedItems: tombstones.deletedItems,
    deletedTemplates: tombstones.deletedTemplates,
  });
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
    ? unpackLibraryFromCloud({
        activeId: data?.active_id || templates[0].id,
        colorScheme: data?.color_scheme ?? undefined,
        templates: templates.map((template: HabitLibrary['templates'][number]) => ({
          ...template,
          habits: (template.habits ?? []).map(normalizeHabit),
        })),
        todos: Array.isArray(data?.todos) ? data.todos.map(normalizeHabit) : [],
      })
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
  const packed = packLibraryForCloud(library);
  const todos = collectTodos(packed);
  const { error } = await supabase.from('habit_libraries').upsert({
    user_id: userId,
    active_id: packed.activeId,
    color_scheme: packed.colorScheme ?? null,
    templates: packed.templates,
    todos,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;

  const habitRows = uniqueById(
    packed.templates.flatMap((template) =>
      template.id === SYNC_TOMBSTONE_TEMPLATE_ID
        ? []
        : template.habits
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
  const unpacked = unpackLibraryFromCloud(library);
  return unpacked.templates.length > 0
    || unpacked.templates.some((template) => template.habits.length > 0)
    || (unpacked.todos?.length ?? 0) > 0;
}

export function reconcileCloudLibrary(local: HabitLibrary, remote: HabitLibrary | null): HabitLibrary {
  const usableRemote = remote && (libraryHasData(remote) || remote.templates.length > 0) ? remote : null;
  return mergeHabitLibraries(local, usableRemote);
}
