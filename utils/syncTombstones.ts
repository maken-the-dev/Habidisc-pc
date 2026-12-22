import type { HabitLibrary, HabitTemplate } from './habitTemplates';

export const SYNC_TOMBSTONE_TEMPLATE_ID = '__habidisc_sync__';

export type TombstoneMap = Record<string, string>;

type TombstoneTemplate = HabitTemplate & {
  deletedItems?: TombstoneMap;
  deletedTemplates?: TombstoneMap;
};

const TOMBSTONE_TTL_MS = 180 * 24 * 60 * 60 * 1000;

export function mergeTombstoneMaps(...maps: Array<TombstoneMap | undefined>): TombstoneMap {
  const merged: TombstoneMap = {};
  maps.forEach((map) => {
    Object.entries(map ?? {}).forEach(([id, at]) => {
      if (!id || !at) return;
      const previous = merged[id];
      if (!previous || Date.parse(at) >= Date.parse(previous) || Number.isNaN(Date.parse(previous))) {
        merged[id] = at;
      }
    });
  });
  return merged;
}

export function pruneTombstoneMap(map: TombstoneMap, now = Date.now()): TombstoneMap {
  const next: TombstoneMap = {};
  Object.entries(map).forEach(([id, at]) => {
    const stamp = Date.parse(at);
    if (!Number.isFinite(stamp) || now - stamp <= TOMBSTONE_TTL_MS) next[id] = at;
  });
  return next;
}

export function readTombstones(library: HabitLibrary | null | undefined): {
  deletedItems: TombstoneMap;
  deletedTemplates: TombstoneMap;
} {
  if (!library) return { deletedItems: {}, deletedTemplates: {} };
  const packed = library.templates.find((template) => template.id === SYNC_TOMBSTONE_TEMPLATE_ID) as TombstoneTemplate | undefined;
  return {
    deletedItems: pruneTombstoneMap(mergeTombstoneMaps(library.deletedItems, packed?.deletedItems)),
    deletedTemplates: pruneTombstoneMap(mergeTombstoneMaps(library.deletedTemplates, packed?.deletedTemplates)),
  };
}

export function visibleTemplates(templates: HabitTemplate[]): HabitTemplate[] {
  return templates.filter((template) => template.id !== SYNC_TOMBSTONE_TEMPLATE_ID);
}

export function stampDeletedIds(map: TombstoneMap | undefined, ids: Iterable<string>, at = new Date().toISOString()): TombstoneMap {
  const next = { ...(map ?? {}) };
  for (const id of ids) {
    if (!id || next[id]) continue;
    next[id] = at;
  }
  return next;
}

export function applyTombstones(library: HabitLibrary): HabitLibrary {
  const { deletedItems, deletedTemplates } = readTombstones(library);
  const itemIds = new Set(Object.keys(deletedItems));
  const templateIds = new Set(Object.keys(deletedTemplates));
  const templates = visibleTemplates(library.templates)
    .filter((template) => !templateIds.has(template.id))
    .map((template) => ({
      ...template,
      habits: template.habits.filter((habit) => !itemIds.has(habit.id)),
    }));
  const keptTemplates = templates.length ? templates : visibleTemplates(library.templates).map((template) => ({
    ...template,
    habits: template.habits.filter((habit) => !itemIds.has(habit.id)),
  }));
  const fallback = keptTemplates.length
    ? keptTemplates
    : [{ id: library.activeId || 'main', name: 'My habits', habits: [] }];
  const todos: HabitLibrary['todos'] = [];
  const seenTodos = new Set<string>();
  const keepTodo = (todo: NonNullable<HabitLibrary['todos']>[number]) => {
    if (!todo?.id || itemIds.has(todo.id) || seenTodos.has(todo.id)) return;
    if (todo.kind !== 'todo' && !todo.dueDate) return;
    seenTodos.add(todo.id);
    todos.push(todo);
  };
  (library.todos ?? []).forEach(keepTodo);
  fallback.forEach((template) => template.habits.forEach(keepTodo));
  const activeId = fallback.some((template) => template.id === library.activeId)
    ? library.activeId
    : fallback[0].id;
  return {
    ...library,
    activeId,
    templates: fallback.map((template) => ({
      ...template,
      habits: template.habits.filter((habit) => habit.kind !== 'todo' && !habit.dueDate),
    })),
    todos,
    deletedItems,
    deletedTemplates,
  };
}

export function unpackLibraryFromCloud(library: HabitLibrary): HabitLibrary {
  const tombstones = readTombstones(library);
  return applyTombstones({
    ...library,
    templates: visibleTemplates(library.templates),
    deletedItems: tombstones.deletedItems,
    deletedTemplates: tombstones.deletedTemplates,
  });
}

export function packLibraryForCloud(library: HabitLibrary): HabitLibrary {
  const unpacked = unpackLibraryFromCloud(library);
  const tombstoneTemplate: TombstoneTemplate = {
    id: SYNC_TOMBSTONE_TEMPLATE_ID,
    name: '',
    habits: [],
    deletedItems: unpacked.deletedItems ?? {},
    deletedTemplates: unpacked.deletedTemplates ?? {},
  };
  return {
    ...unpacked,
    templates: [...unpacked.templates, tombstoneTemplate],
  };
}

export function libraryWithTombstones(
  library: HabitLibrary,
  deletedItems?: TombstoneMap,
  deletedTemplates?: TombstoneMap,
): HabitLibrary {
  return applyTombstones({
    ...library,
    deletedItems: mergeTombstoneMaps(library.deletedItems, deletedItems),
    deletedTemplates: mergeTombstoneMaps(library.deletedTemplates, deletedTemplates),
  });
}
