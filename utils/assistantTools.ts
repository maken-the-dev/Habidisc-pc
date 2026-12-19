import { Habit } from '../types/habit';
import {
  filterHabitsForDay,
  compareTodosByUpcoming,
  filterTodosForFlow,
  getDateString,
  getDayOfWeek,
  getTodayString,
  getDeviceCalendarContext,
  parseLocalDateString,
  isHabitCompleted,
  isHabitScheduledForDay,
  isTodo,
  normalizeHabit,
  withHabitCompletion,
  getHabitDayClock,
  getHabitStartMinutes,
  buildHabitsClockSummary,
} from './habitHelpers';
import { TodoDraft } from '../components/TodoComposer';
import { itemsToTodoDrafts } from './deadlineExtract';
import { looksLikeDeadlinePaste } from './deadlineImport';

export type AssistantToolName =
  | 'edit_habit'
  | 'delete_habit'
  | 'create_habit'
  | 'create_todo'
  | 'create_todos_batch'
  | 'edit_todo'
  | 'delete_todo'
  | 'delete_todos_batch'
  | 'delete_habits_batch'
  | 'set_habit_done'
  | 'set_todo_done'
  | 'set_habits_done'
  | 'set_todos_done';

export type AssistantToolCall = {
  name: AssistantToolName;
  args: Record<string, string | boolean | undefined>;
  raw?: Record<string, unknown>;
};

export type HabitDraft = {
  name: string;
  color: string;
  time: string;
  endTime: string;
  location: string;
  scheduleDays: number[];
};

export type AssistantFocus = { date: string };

export type AssistantActions = {
  onUpdate: (habit: Habit) => void;
  onDelete: (habitId: string) => void;
  /** Prefer for delete_*_batch — one state update for many ids. */
  onDeleteMany?: (habitIds: string[]) => void;
  onCreateTodo: (draft: TodoDraft) => void;
  onCreateTodos?: (drafts: TodoDraft[]) => void;
  onCreateHabit: (draft: HabitDraft) => void;
  onSetCompleted: (habitId: string, date: string, completed: boolean) => void;
  onSetCompletedMany?: (updates: Array<{ habitId: string; date: string; completed: boolean }>) => void;
};

export function resolveFocusDate(prompt: string, focus: AssistantFocus): AssistantFocus {
  const lower = prompt.toLowerCase();
  const { today, yesterday, tomorrow } = getDeviceCalendarContext();
  if (/\byesterday\b/.test(lower)) {
    return { date: yesterday };
  }
  if (/\btomorrow\b/.test(lower)) {
    return { date: tomorrow };
  }
  if (/\btoday\b/.test(lower)) {
    return { date: today };
  }
  return focus;
}

function norm(value: string) {
  return value.trim().toLowerCase();
}

function cleanQuery(query: string) {
  return query.trim().replace(/^["']|["']$/g, '');
}

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) dp[i][0] = i;
  for (let j = 0; j < cols; j += 1) dp[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[a.length][b.length];
}

function nameSimilarity(query: string, candidate: string): number {
  const q = norm(query);
  const c = norm(candidate);
  if (!q || !c) return 0;
  if (q === c || c.includes(q) || q.includes(c)) return 1;
  const maxLen = Math.max(q.length, c.length);
  const whole = 1 - levenshtein(q, c) / maxLen;
  const qWords = q.split(/\s+/).filter(Boolean);
  const cWords = c.split(/\s+/).filter(Boolean);
  let bestWord = 0;
  for (const qw of qWords) {
    for (const cw of cWords) {
      const len = Math.max(qw.length, cw.length);
      bestWord = Math.max(bestWord, 1 - levenshtein(qw, cw) / len);
    }
  }
  if (qWords.length > 1 && qWords.every((word) => cWords.some((cw) => cw.includes(word) || levenshtein(word, cw) <= 1))) {
    return Math.max(whole, bestWord, 0.82);
  }
  return Math.max(whole, bestWord);
}

type FuzzyRank = { habit: Habit; score: number };

function rankFuzzyMatches(items: Habit[], query: string): FuzzyRank[] {
  const raw = cleanQuery(query);
  if (!raw) return [];
  return items
    .map((habit) => ({ habit, score: nameSimilarity(raw, habit.name) }))
    .filter((row) => row.score >= 0.52)
    .sort((a, b) => b.score - a.score);
}

function dayLabelForDate(date: string) {
  const cal = getDeviceCalendarContext();
  if (date === cal.yesterday) return ' from yesterday';
  if (date === cal.tomorrow) return ' for tomorrow';
  if (date === cal.today) return ' for today';
  return ` for ${date}`;
}

export type NaturalMarkResult =
  | { type: 'apply'; call: AssistantToolCall }
  | { type: 'confirm'; message: string };

/** Free-form mark/uncheck with typos, e.g. "unchect the mudy habit from yesterday". */
export function parseNaturalMarkIntent(
  text: string,
  habits: Habit[],
  focus: AssistantFocus,
): NaturalMarkResult | null {
  const line = text.trim();
  if (!line || line.length < 4) return null;
  if (looksLikeDeadlinePaste(line)) return null;

  const undone = /\b(un\s*mark|un\s*check|uncheck\w*|mark\s+incomplete|not\s+done|undo)\b/i.test(line);
  const done = /\b(mark\s+complete|check(?:\s*off)?|complete(?:d)?|done)\b/i.test(line)
    || (/\bmark\b/i.test(line) && !undone);
  if (!undone && !done) return null;
  if (/^(?:create|add|make|delete|remove|rename|edit|flag)\b/i.test(line)) return null;
  if (/\b(all|every|each|them)\b/i.test(line) && /\b(habits?|tasks?|to-?dos?)\b/i.test(line)) return null;

  const nums = parseNumberListFromText(line);
  if (nums.length >= 2) return null;

  const targetDone = !undone;
  const active = resolveFocusDate(line, focus);
  const kind = inferMarkKind(line, habits, active.date);
  const pool = (kind === 'todo' ? habits.filter(isTodo) : habits.filter((h) => !isTodo(h)));
  const searchPool = pool.length ? pool : habits;

  let nameQuery = line
    .replace(/\b(un\s*mark|un\s*check|uncheck\w*|mark\s+incomplete|mark\s+complete|check\s+off|completed?|done)\b/gi, ' ')
    .replace(/\b(from|on|for)\s+(yesterday|today|tomorrow)\b/gi, ' ')
    .replace(/\b(yesterday|today|tomorrow)\b/gi, ' ')
    .replace(/\b(the|a|an|my|that|this)\b/gi, ' ')
    .replace(/\b(habits?|tasks?|to-?dos?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (nums.length === 1 && (!nameQuery || nameQuery.length < 2)) {
    const indexed = resolveByListIndex(habits, nums[0], kind, active.date);
    if (indexed) {
      const tool = kind === 'todo' ? 'set_todo_done' : 'set_habit_done';
      return {
        type: 'apply',
        call: { name: tool, args: { name: indexed.name, done: targetDone, date: active.date } },
      };
    }
  }

  if (!nameQuery || nameQuery.length < 2) return null;

  const ranked = rankFuzzyMatches(searchPool, nameQuery);
  if (ranked.length === 0) {
    return {
      type: 'confirm',
      message: `I couldn't match "${nameQuery}" to a ${kind === 'todo' ? 'task' : 'habit'}. Say the exact name or a list number.`,
    };
  }

  const top = ranked[0];
  const second = ranked[1];
  const ambiguous = !!second && top.score - second.score < 0.14 && second.score >= 0.55;
  const lowConfidence = top.score < 0.68;

  const action = targetDone ? 'mark it complete' : 'uncheck it';
  const when = dayLabelForDate(active.date);

  if (ambiguous || lowConfidence) {
    const hint = ambiguous && second
      ? ` Or did you mean ${second.habit.name}?`
      : '';
    return {
      type: 'confirm',
      message: `Do you mean ${top.habit.name}${when}? I'll ${action}. Say yes to confirm${hint}`,
    };
  }

  const itemKind = isTodo(top.habit) ? 'todo' : 'habit';
  const tool = itemKind === 'todo' ? 'set_todo_done' : 'set_habit_done';
  return {
    type: 'apply',
    call: { name: tool, args: { name: top.habit.name, done: targetDone, date: active.date } },
  };
}

function match(items: Habit[], query: string): Habit | null {
  const raw = cleanQuery(query);
  const q = norm(raw);
  if (!q) return null;

  const byId = items.find((item) => item.id === raw);
  if (byId) return byId;

  const exact = items.find((item) => norm(item.name) === q);
  if (exact) return exact;

  const partial = items.filter((item) => {
    const name = norm(item.name);
    return name.includes(q) || q.includes(name);
  });
  if (partial.length === 1) return partial[0];

  const words = q.split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    const byWords = items.filter((item) => {
      const name = norm(item.name);
      return words.every((word) => name.includes(word));
    });
    if (byWords.length === 1) return byWords[0];
  }

  const ranked = rankFuzzyMatches(items, raw);
  if (ranked.length === 1 && ranked[0].score >= 0.68) return ranked[0].habit;
  if (
    ranked.length >= 2
    && ranked[0].score >= 0.72
    && ranked[0].score - ranked[1].score >= 0.14
  ) {
    return ranked[0].habit;
  }

  return null;
}

function findInPools(
  habits: Habit[],
  query: string,
  prefer: 'habit' | 'todo' | 'any',
): { item: Habit; kind: 'habit' | 'todo' } | null {
  const real = habits.filter((habit) => !isTodo(habit));
  const todos = habits.filter(isTodo);
  if (prefer === 'habit' || prefer === 'any') {
    const habit = match(real, query);
    if (habit) return { item: habit, kind: 'habit' };
  }
  if (prefer === 'todo' || prefer === 'any') {
    const todo = match(todos, query);
    if (todo) return { item: todo, kind: 'todo' };
  }
  return null;
}

function clock(value?: string) {
  if (!value) return undefined;
  const raw = value.trim().toLowerCase().replace(/\s+/g, '');
  const ampm = raw.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)$/);
  if (ampm) {
    let hours = Number(ampm[1]);
    const minutes = Number(ampm[2] || '0');
    if (ampm[3] === 'pm' && hours < 12) hours += 12;
    if (ampm[3] === 'am' && hours === 12) hours = 0;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
  const twenty = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!twenty) return undefined;
  return `${twenty[1].padStart(2, '0')}:${twenty[2]}`;
}

function due(value?: string) {
  if (!value) return undefined;
  const { today, yesterday, tomorrow } = getDeviceCalendarContext();
  const word = norm(value);
  if (word === 'today') return today;
  if (word === 'tomorrow') return tomorrow;
  if (word === 'yesterday') return yesterday;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  return undefined;
}

function scheduleDays(value?: string) {
  if (!value) return [getDayOfWeek()];
  const word = norm(value);
  if (word === 'daily' || word === 'every day' || word === 'everyday') return [0, 1, 2, 3, 4, 5, 6];
  if (word === 'weekdays') return [1, 2, 3, 4, 5];
  if (word === 'weekends') return [0, 6];
  return [getDayOfWeek()];
}

function completionDate(habit: Habit, explicit?: string) {
  if (explicit && /^\d{4}-\d{2}-\d{2}$/.test(explicit.trim())) return explicit.trim();
  const today = getTodayString();
  return habit.dueDate && habit.frequency !== 'weekly' ? habit.dueDate : today;
}

function withCompletion(habit: Habit, date: string, completed: boolean): Habit {
  return withHabitCompletion(habit, date, completed);
}

function sortByTimeForDay(a: Habit, b: Habit, dayOfWeek: number) {
  const ta = getHabitDayClock(a, dayOfWeek).time;
  const tb = getHabitDayClock(b, dayOfWeek).time;
  if (ta && tb) return getHabitStartMinutes(a, dayOfWeek) - getHabitStartMinutes(b, dayOfWeek);
  if (ta) return -1;
  if (tb) return 1;
  return a.name.localeCompare(b.name);
}

export function sortedHabitsForDate(habits: Habit[], dateStr: string) {
  const day = parseLocalDateString(dateStr).getDay();
  return filterHabitsForDay(habits, day).slice().sort((a, b) => sortByTimeForDay(a, b, day));
}

export function sortedTodayHabits(habits: Habit[]) {
  return sortedHabitsForDate(habits, getTodayString());
}

function sortedTodayTodos(habits: Habit[]) {
  return filterTodosForFlow(habits).slice().sort(compareTodosByUpcoming);
}

export function resolveByListIndex(
  habits: Habit[],
  index: number,
  kind: 'habit' | 'todo',
  listDate = getTodayString(),
) {
  if (index < 1) return null;
  const list = kind === 'habit' ? sortedHabitsForDate(habits, listDate) : sortedTodayTodos(habits);
  return list[index - 1] ?? null;
}

function parseIndexList(args: Record<string, string | boolean | undefined>) {
  const raw = str(args, 'indexes', 'index');
  if (!raw) return [];
  return raw
    .split(/[,\s]+/)
    .map((part) => parseInt(part.replace(/^#/, ''), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function parseNameList(args: Record<string, string | boolean | undefined>) {
  const raw = str(args, 'names');
  if (!raw) return [];
  return raw.split(',').map((part) => part.trim()).filter(Boolean);
}

export function catalog(habits: Habit[], listDate = getTodayString()) {
  const listJsDay = parseLocalDateString(listDate).getDay();
  const real = sortedHabitsForDate(habits, listDate);
  const todos = sortedTodayTodos(habits);
  const todoRows = todos.map((habit, index) => {
    const date = completionDate(habit);
    return {
      n: index + 1,
      id: habit.id,
      name: habit.name,
      due: habit.dueDate || '',
      time: habit.time || '',
      flagged: !!habit.flagged,
      done: isHabitCompleted(habit, date),
    };
  });
  const todosOpen = todoRows.filter((row) => !row.done).length;
  const calendar = getDeviceCalendarContext();
  return {
    /** Day habit rows (n) refer to — may differ from device today on List tab. */
    focus_date: listDate,
    date: listDate,
    calendar,
    summary: {
      habit_count: real.length,
      todo_count: todoRows.length,
      todos_open: todosOpen,
      todos_done: todoRows.length - todosOpen,
    },
    habits: real.map((habit, index) => {
      const clock = getHabitDayClock(habit, listJsDay);
      return {
        n: index + 1,
        id: habit.id,
        name: habit.name,
        time: clock.time || '',
        end_time: clock.endTime || '',
        color: habit.color,
        done_on_date: isHabitCompleted(habit, listDate),
      };
    }),
    habits_clock: buildHabitsClockSummary(habits, calendar.today, calendar.minutes_now),
    todos: todoRows,
  };
}

export const TOOL_SPECS = [
  {
    type: 'function' as const,
    function: {
      name: 'create_habit',
      description: 'Create a new recurring habit (not a to-do).',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          time: { type: 'string', description: 'Start time like 09:00 or 9am' },
          end_time: { type: 'string' },
          color: { type: 'string' },
          location: { type: 'string' },
          days: { type: 'string', description: 'daily, weekdays, weekends, or default today' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'edit_habit',
      description: 'Edit an existing habit (not a to-do) by its current name.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Current habit name' },
          new_name: { type: 'string' },
          time: { type: 'string', description: 'Start time like 09:00 or 9am' },
          end_time: { type: 'string' },
          color: { type: 'string' },
          location: { type: 'string' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'delete_habit',
      description: 'Delete a recurring habit by name (not a to-do).',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'create_todo',
      description: 'Create a single to-do (one-off task). Prefer create_todos_batch for multiple deadlines.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          due: { type: 'string', description: 'today, tomorrow, or YYYY-MM-DD' },
          time: { type: 'string' },
          flagged: { type: 'boolean' },
          color: { type: 'string' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'create_todos_batch',
      description:
        'Create multiple to-dos at once from deadlines the user listed (speech or short text). One object per assignment/quiz/lab.',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                due: { type: 'string', description: 'today, tomorrow, or YYYY-MM-DD' },
                time: { type: 'string', description: 'HH:MM optional' },
                description: { type: 'string', description: 'submission instructions' },
              },
              required: ['name', 'due'],
            },
          },
        },
        required: ['items'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'edit_todo',
      description: 'Edit an existing to-do by its current name.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          new_name: { type: 'string' },
          due: { type: 'string' },
          time: { type: 'string' },
          flagged: { type: 'boolean' },
          color: { type: 'string' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'delete_todo',
      description: 'Delete a single task by name.',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'delete_todos_batch',
      description:
        'Delete multiple tasks from the Flow list. Use all=true to remove every open task, and/or indexes (n from catalog.todos) and/or names.',
      parameters: {
        type: 'object',
        properties: {
          all: { type: 'boolean', description: 'Delete every task on Flow' },
          indexes: { type: 'array', items: { type: 'integer' } },
          names: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'delete_habits_batch',
      description:
        'Delete multiple habits for the list day. Use all=true and/or indexes (n from catalog.habits) and/or names.',
      parameters: {
        type: 'object',
        properties: {
          all: { type: 'boolean' },
          indexes: { type: 'array', items: { type: 'integer' } },
          names: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'set_habit_done',
      description: 'Mark or unmark a habit complete for today (or a given date).',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          done: { type: 'boolean', description: 'true to complete, false to unmark' },
          date: { type: 'string', description: 'YYYY-MM-DD, defaults to today' },
        },
        required: ['name', 'done'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'set_todo_done',
      description: 'Mark or unmark a to-do complete for its due day (or a given date).',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          done: { type: 'boolean', description: 'true to complete, false to unmark' },
          date: { type: 'string', description: 'YYYY-MM-DD, optional' },
        },
        required: ['name', 'done'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'set_habits_done',
      description:
        'Mark or unmark multiple habits at once. Use catalog field n in indexes (e.g. [1,2,3,4]) and/or habit names in names.',
      parameters: {
        type: 'object',
        properties: {
          indexes: { type: 'array', items: { type: 'integer' }, description: 'List positions n from catalog.habits' },
          names: { type: 'array', items: { type: 'string' } },
          done: { type: 'boolean' },
          date: { type: 'string' },
        },
        required: ['done'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'set_todos_done',
      description: 'Mark or unmark multiple to-dos at once using indexes (n) and/or names from catalog.todos.',
      parameters: {
        type: 'object',
        properties: {
          indexes: { type: 'array', items: { type: 'integer' } },
          names: { type: 'array', items: { type: 'string' } },
          done: { type: 'boolean' },
          date: { type: 'string' },
        },
        required: ['done'],
      },
    },
  },
];

export function normalizeToolName(name: string): AssistantToolName | null {
  const base = name.trim().split(/[/:]/).pop()?.replace(/-/g, '_') ?? '';
  const allowed: AssistantToolName[] = [
    'edit_habit',
    'delete_habit',
    'create_habit',
    'create_todo',
    'create_todos_batch',
    'edit_todo',
    'delete_todo',
    'delete_todos_batch',
    'delete_habits_batch',
    'set_habit_done',
    'set_todo_done',
    'set_habits_done',
    'set_todos_done',
  ];
  return allowed.find((tool) => tool === base) ?? null;
}

export function normalizeToolArgs(raw: Record<string, unknown>): Record<string, string | boolean | undefined> {
  const alias: Record<string, string> = {
    newName: 'new_name',
    endTime: 'end_time',
    dueDate: 'due',
    startTime: 'time',
    title: 'name',
    habit_name: 'name',
    todo_name: 'name',
    completed: 'done',
    is_done: 'done',
  };
  const mapped: Record<string, string | boolean | undefined> = {};
  for (const [key, value] of Object.entries(raw)) {
    const snake = key.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    const slot = alias[key] ?? alias[snake] ?? snake;
    if (Array.isArray(value)) {
      mapped[slot] = value.map((entry) => String(entry)).join(',');
      continue;
    }
    if (typeof value === 'boolean') mapped[slot] = value;
    else if (typeof value === 'string') mapped[slot] = value;
    else if (typeof value === 'number') mapped[slot] = String(value);
    else if (value != null) mapped[slot] = String(value);
  }
  for (const [key, value] of Object.entries(mapped)) {
    if (value === 'true') mapped[key] = true;
    if (value === 'false') mapped[key] = false;
  }
  return mapped;
}

function str(args: Record<string, string | boolean | undefined>, ...keys: string[]) {
  for (const key of keys) {
    const value = args[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function bool(args: Record<string, string | boolean | undefined>, key: string) {
  const value = args[key];
  if (typeof value === 'boolean') return value;
  return undefined;
}

function doneFlag(args: Record<string, string | boolean | undefined>) {
  const flag = bool(args, 'done') ?? bool(args, 'completed');
  if (flag != null) return flag;
  const word = norm(str(args, 'done', 'completed', 'status'));
  if (word === 'complete' || word === 'completed' || word === 'done' || word === 'true') return true;
  if (word === 'incomplete' || word === 'undone' || word === 'false' || word === 'open') return false;
  return undefined;
}

function resolveNamedTarget(
  habits: Habit[],
  query: string,
  prefer: 'habit' | 'todo',
  listDate = getTodayString(),
) {
  const raw = cleanQuery(query);
  if (/^#?\d+$/.test(raw)) {
    const index = parseInt(raw.replace('#', ''), 10);
    const habit = resolveByListIndex(habits, index, prefer, listDate);
    if (habit) return { item: habit, kind: prefer } as const;
    const alt = prefer === 'habit' ? 'todo' : 'habit';
    const other = resolveByListIndex(habits, index, alt, listDate);
    if (other) return { item: other, kind: alt } as const;
  }
  return findInPools(habits, query, prefer) ?? findInPools(habits, query, 'any');
}

function resolveDoneTarget(
  habits: Habit[],
  args: Record<string, string | boolean | undefined>,
  prefer: 'habit' | 'todo',
  listDate = getTodayString(),
) {
  const index = parseInt(str(args, 'index', 'n'), 10);
  if (index > 0) {
    const primary = resolveByListIndex(habits, index, prefer, listDate);
    if (primary) return { item: primary, kind: prefer } as const;
    const alt = prefer === 'habit' ? 'todo' : 'habit';
    const secondary = resolveByListIndex(habits, index, alt, listDate);
    if (secondary) return { item: secondary, kind: alt } as const;
  }
  const query = str(args, 'name', 'title');
  if (!query) return null;
  return resolveNamedTarget(habits, query, prefer, listDate);
}

function toolListDate(args: Record<string, string | boolean | undefined>, fallback: string) {
  const raw = str(args, 'date');
  return raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : fallback;
}

function applyDone(
  habits: Habit[],
  call: AssistantToolCall,
  actions: AssistantActions,
  prefer: 'habit' | 'todo',
  listDateDefault = getTodayString(),
): { message: string; habits: Habit[] } {
  const targetDone = doneFlag(call.args);
  if (targetDone == null) {
    return { message: 'Say whether to mark it done or not done.', habits };
  }
  const found = resolveDoneTarget(habits, call.args, prefer, listDateDefault);
  if (!found) {
    const label = prefer === 'todo' ? 'task' : 'habit';
    const hint = str(call.args, 'name', 'n', 'index') || '?';
    return { message: `I could not find a ${label} matching "${hint}".`, habits };
  }
  const date = completionDate(found.item, toolListDate(call.args, listDateDefault));
  const already = isHabitCompleted(found.item, date);
  if (already === targetDone) {
    return {
      message: targetDone ? 'Already done.' : 'Already not done.',
      habits,
    };
  }
  actions.onSetCompleted(found.item.id, date, targetDone);
  const next = withCompletion(found.item, date, targetDone);
  return {
    message: targetDone ? 'Done.' : 'Undone.',
    habits: habits.map((item) => (item.id === found!.item.id ? next : item)),
  };
}

function applyDoneBatch(
  habits: Habit[],
  call: AssistantToolCall,
  actions: AssistantActions,
  prefer: 'habit' | 'todo',
  listDateDefault = getTodayString(),
): { message: string; habits: Habit[] } {
  const targetDone = doneFlag(call.args);
  if (targetDone == null) {
    return { message: 'Say whether to mark them done or not done.', habits };
  }
  const listDate = toolListDate(call.args, listDateDefault);
  const targets = new Map<string, Habit>();
  for (const index of parseIndexList(call.args)) {
    const item = resolveByListIndex(habits, index, prefer, listDate);
    if (item) targets.set(item.id, item);
  }
  for (const name of parseNameList(call.args)) {
    const found = resolveNamedTarget(habits, name, prefer, listDate);
    if (found) targets.set(found.item.id, found.item);
  }
  if (targets.size === 0) {
    return { message: `I could not find those ${prefer === 'todo' ? 'tasks' : 'habits'}.`, habits };
  }

  const updates: Array<{ habitId: string; date: string; completed: boolean }> = [];
  let working = [...habits];
  for (const item of targets.values()) {
    const date = completionDate(item, listDate);
    if (isHabitCompleted(item, date) === targetDone) continue;
    updates.push({ habitId: item.id, date, completed: targetDone });
    const next = withCompletion(item, date, targetDone);
    working = working.map((row) => (row.id === item.id ? next : row));
  }

  if (updates.length > 0) {
    if (actions.onSetCompletedMany) actions.onSetCompletedMany(updates);
    else updates.forEach((row) => actions.onSetCompleted(row.habitId, row.date, row.completed));
  }

  const label = prefer === 'todo' ? 'tasks' : 'habits';
  if (updates.length === 0) {
    return {
      message: targetDone ? 'Already done.' : 'Already not done.',
      habits: working,
    };
  }
  if (updates.length === targets.size) {
    return {
      message: targetDone ? 'Done.' : 'Undone.',
      habits: working,
    };
  }
  return {
    message: `Updated ${updates.length} of ${targets.size} ${label} for ${listDate}.`,
    habits: working,
  };
}

function applyDeleteBatch(
  habits: Habit[],
  call: AssistantToolCall,
  actions: AssistantActions,
  prefer: 'habit' | 'todo',
  listDateDefault = getTodayString(),
): { message: string; habits: Habit[] } {
  const listDate = toolListDate(call.args, listDateDefault);
  const targets = new Map<string, Habit>();

  if (bool(call.args, 'all')) {
    const list = prefer === 'todo' ? sortedTodayTodos(habits) : sortedHabitsForDate(habits, listDate);
    for (const item of list) targets.set(item.id, item);
  }
  for (const index of parseIndexList(call.args)) {
    const item = resolveByListIndex(habits, index, prefer, listDate);
    if (item) targets.set(item.id, item);
  }
  for (const name of parseNameList(call.args)) {
    const found = resolveNamedTarget(habits, name, prefer, listDate);
    if (found) targets.set(found.item.id, found.item);
  }

  const label = prefer === 'todo' ? 'tasks' : 'habits';
  if (targets.size === 0) {
    return { message: `No ${label} to delete.`, habits };
  }

  const ids = [...targets.keys()];
  if (actions.onDeleteMany) {
    actions.onDeleteMany(ids);
  } else {
    for (const id of ids) actions.onDelete(id);
  }

  return {
    message: 'Done.',
    habits: habits.filter((h) => !targets.has(h.id)),
  };
}

export function applyToolState(
  habits: Habit[],
  call: AssistantToolCall,
  actions: AssistantActions,
  listDateDefault = getTodayString(),
): { message: string; habits: Habit[] } {
  if (call.name === 'set_habits_done') {
    return applyDoneBatch(habits, call, actions, 'habit', listDateDefault);
  }

  if (call.name === 'set_todos_done') {
    return applyDoneBatch(habits, call, actions, 'todo', listDateDefault);
  }

  if (call.name === 'delete_todos_batch') {
    return applyDeleteBatch(habits, call, actions, 'todo', listDateDefault);
  }

  if (call.name === 'delete_habits_batch') {
    return applyDeleteBatch(habits, call, actions, 'habit', listDateDefault);
  }

  if (call.name === 'set_habit_done') {
    return applyDone(habits, call, actions, 'habit', listDateDefault);
  }

  if (call.name === 'set_todo_done') {
    return applyDone(habits, call, actions, 'todo', listDateDefault);
  }

  if (call.name === 'delete_habit') {
    const found = findInPools(habits, str(call.args, 'name'), 'habit')
      ?? findInPools(habits, str(call.args, 'name'), 'any');
    if (!found) {
      return { message: `I could not find a habit named "${str(call.args, 'name')}".`, habits };
    }
    actions.onDelete(found.item.id);
    return {
      message: 'Done.',
      habits: habits.filter((h) => h.id !== found.item.id),
    };
  }

  if (call.name === 'delete_todo') {
    const found = findInPools(habits, str(call.args, 'name'), 'todo')
      ?? findInPools(habits, str(call.args, 'name'), 'habit');
    if (!found) {
      return { message: `I could not find a task named "${str(call.args, 'name')}".`, habits };
    }
    actions.onDelete(found.item.id);
    return { message: 'Done.', habits: habits.filter((h) => h.id !== found.item.id) };
  }

  if (call.name === 'edit_habit') {
    let found = findInPools(habits, str(call.args, 'name'), 'habit');
    if (!found) found = findInPools(habits, str(call.args, 'name'), 'todo');
    if (!found) return { message: `I could not find a habit named "${str(call.args, 'name')}".`, habits };
    const habit = found.item;
    const next: Habit = {
      ...habit,
      name: str(call.args, 'new_name') || habit.name,
      time: clock(str(call.args, 'time')) ?? habit.time,
      endTime: clock(str(call.args, 'end_time')) ?? habit.endTime,
      color: str(call.args, 'color') || habit.color,
      location: str(call.args, 'location') || habit.location,
    };
    actions.onUpdate(next);
    return {
      message: 'Done.',
      habits: habits.map((item) => (item.id === habit.id ? next : item)),
    };
  }

  if (call.name === 'create_habit') {
    const name = str(call.args, 'name');
    if (!name) return { message: 'A habit needs a name.', habits };
    const days = scheduleDays(str(call.args, 'days'));
    const draft: HabitDraft = {
      name,
      color: str(call.args, 'color') || '#2D6A4F',
      time: clock(str(call.args, 'time')) || '09:00',
      endTime: clock(str(call.args, 'end_time')) || '',
      location: str(call.args, 'location') || '',
      scheduleDays: days,
    };
    actions.onCreateHabit(draft);
    const created = normalizeHabit({
      id: `${Date.now()}`,
      name: draft.name,
      icon: 'fitness-outline',
      color: draft.color,
      time: draft.time,
      endTime: draft.endTime,
      location: draft.location,
      frequency: days.length === 7 ? 'daily' : 'weekly',
      scheduleDays: days,
      createdAt: new Date().toISOString(),
      hasSubTasks: false,
      requireAllSubTasks: true,
      notificationConfig: { mode: 'notification' },
      completions: {},
    });
    return { message: 'Done.', habits: [...habits, created] };
  }

  if (call.name === 'create_todos_batch') {
    const rawItems = call.raw?.items;
    let drafts: TodoDraft[] = [];
    if (Array.isArray(rawItems)) {
      drafts = itemsToTodoDrafts(rawItems as Array<Record<string, unknown>>);
    }
    if (!drafts.length) {
      return { message: 'I could not read any tasks in that list.', habits };
    }
    if (actions.onCreateTodos) actions.onCreateTodos(drafts);
    else drafts.forEach((draft) => actions.onCreateTodo(draft));
    const stamp = Date.now();
    let working = [...habits];
    drafts.forEach((draft, index) => {
      working.push(normalizeHabit({
        id: `${stamp}-batch-${index}`,
        name: draft.name,
        icon: 'checkmark-circle-outline',
        color: draft.color,
        flagged: draft.flagged,
        dueDate: draft.dueDate,
        time: draft.time || '',
        frequency: 'once',
        scheduleDays: draft.scheduleDays,
        kind: 'todo',
        description: draft.description,
        createdAt: new Date().toISOString(),
        hasSubTasks: false,
        requireAllSubTasks: true,
        notificationConfig: { mode: 'silent' },
        completions: {},
      }));
    });
    const message = drafts.length === 1
      ? 'Done.'
      : `Added ${drafts.length} tasks.`;
    return { message, habits: working };
  }

  if (call.name === 'create_todo') {
    const name = str(call.args, 'name');
    if (!name) return { message: 'A task needs a name.', habits };
    const draft: TodoDraft = {
      name,
      color: str(call.args, 'color') || '#54775b',
      flagged: bool(call.args, 'flagged') === true,
      dueDate: due(str(call.args, 'due')) || getTodayString(),
      time: clock(str(call.args, 'time')) || '',
      scheduleDays: [getDayOfWeek()],
      repeat: 'once',
      reminder: false,
      soundAlert: false,
    };
    actions.onCreateTodo(draft);
    const created = normalizeHabit({
      id: `${Date.now()}`,
      name: draft.name,
      icon: 'checkmark-circle-outline',
      color: draft.color,
      flagged: draft.flagged,
      dueDate: draft.dueDate,
      time: draft.time || '',
      frequency: 'once',
      scheduleDays: draft.scheduleDays,
      kind: 'todo',
      createdAt: new Date().toISOString(),
      hasSubTasks: false,
      requireAllSubTasks: true,
      notificationConfig: { mode: 'silent' },
      completions: {},
    });
    return { message: 'Done.', habits: [...habits, created] };
  }

  if (call.name === 'edit_todo') {
    let found = findInPools(habits, str(call.args, 'name'), 'todo');
    if (!found) found = findInPools(habits, str(call.args, 'name'), 'habit');
    if (!found) return { message: `I could not find a task named "${str(call.args, 'name')}".`, habits };
    const todo = found.item;
    const flagged = bool(call.args, 'flagged');
    const next: Habit = {
      ...todo,
      name: str(call.args, 'new_name') || todo.name,
      dueDate: due(str(call.args, 'due')) ?? todo.dueDate,
      time: clock(str(call.args, 'time')) ?? todo.time,
      color: str(call.args, 'color') || todo.color,
      flagged: flagged ?? todo.flagged,
      kind: 'todo',
    };
    actions.onUpdate(next);
    return {
      message: 'Done.',
      habits: habits.map((item) => (item.id === todo.id ? next : item)),
    };
  }

  return { message: 'I cannot do that yet.', habits };
}

const COMPACT_TOOL_REPLIES = new Set(['Done.', 'Undone.', 'Already done.', 'Already not done.']);

/** When every tool succeeded with a one-liner, skip an LLM paraphrase. */
export function compactAssistantToolReply(messages: string[]): string | null {
  if (!messages.length || !messages.every((m) => COMPACT_TOOL_REPLIES.has(m))) return null;
  if (messages.length === 1) return messages[0];
  if (messages.every((m) => m === 'Done.')) return 'Done.';
  if (messages.every((m) => m === 'Undone.')) return 'Undone.';
  return messages[0];
}

export function applyTool(
  habits: Habit[],
  call: AssistantToolCall,
  actions: AssistantActions,
  listDate = getTodayString(),
): string {
  return applyToolState(habits, call, actions, listDate).message;
}

export function applyToolCalls(
  habits: Habit[],
  calls: AssistantToolCall[],
  actions: AssistantActions,
  listDate = getTodayString(),
): { messages: string[]; habits: Habit[] } {
  let working = habits;
  const messages: string[] = [];
  for (const call of calls) {
    const result = applyToolState(working, call, actions, listDate);
    messages.push(result.message);
    working = result.habits;
  }
  return { messages, habits: working };
}

export function parseNumberListFromText(text: string) {
  const matches = text.match(/\d+/g);
  if (!matches) return [];
  return [...new Set(matches.map((part) => parseInt(part, 10)).filter((n) => n > 0))];
}

/** Flow to-do list vs today's recurring habits — matches what users mean by "the list". */
export function inferMarkKind(text: string, habits: Habit[], listDate = getTodayString()): 'habit' | 'todo' {
  const lower = text.trim().toLowerCase();
  const explicitTodos = /\b(to-?dos?)\b/i.test(lower);
  const explicitHabits = /\bhabits?\b/i.test(lower);
  if (explicitTodos && !explicitHabits) return 'todo';
  if (explicitHabits && !explicitTodos) return 'habit';
  const todos = sortedTodayTodos(habits);
  const real = sortedHabitsForDate(habits, listDate);
  if (todos.length > 0 && real.length === 0) return 'todo';
  if (real.length > 0 && todos.length === 0) return 'habit';
  if (todos.length >= real.length) return 'todo';
  return 'habit';
}

function withListDate(args: Record<string, string | boolean | undefined>, listDate: string) {
  return { ...args, date: listDate };
}

export function buildCompleteAllCalls(
  text: string,
  habits: Habit[],
  focus: AssistantFocus,
): AssistantToolCall[] | null {
  const line = text.trim();
  if (!/\b(mark|check|complete|done)\b/i.test(line)) return null;
  if (!/\b(all|every|each|them)\b/i.test(line)) return null;

  const lower = line.toLowerCase();
  const explicitTodos = /\b(to-?dos?)\b/i.test(lower);
  const explicitHabits = /\bhabits?\b/i.test(lower);
  const undone = /\b(unmark|uncheck|incomplete|not done|undo)\b/i.test(line);
  const targetDone = !undone;

  const listDate = focus.date;
  const real = sortedHabitsForDate(habits, listDate);
  const todos = sortedTodayTodos(habits);
  const calls: AssistantToolCall[] = [];

  if (explicitTodos && !explicitHabits) {
    if (todos.length === 0) return null;
    return [{
      name: 'set_todos_done',
      args: withListDate({
        indexes: todos.map((_, index) => index + 1).join(','),
        done: targetDone,
      }, listDate),
    }];
  }
  if (explicitHabits && !explicitTodos) {
    if (real.length === 0) return null;
    return [{
      name: 'set_habits_done',
      args: withListDate({
        indexes: real.map((_, index) => index + 1).join(','),
        done: targetDone,
      }, listDate),
    }];
  }

  if (todos.length > 0) {
    calls.push({
      name: 'set_todos_done',
      args: withListDate({
        indexes: todos.map((_, index) => index + 1).join(','),
        done: targetDone,
      }, listDate),
    });
  }
  if (real.length > 0) {
    calls.push({
      name: 'set_habits_done',
      args: withListDate({
        indexes: real.map((_, index) => index + 1).join(','),
        done: targetDone,
      }, listDate),
    });
  }
  return calls.length ? calls : null;
}

/** "Remove / delete / clear all tasks" — batch delete, not one item. */
export function buildDeleteAllCalls(
  text: string,
  habits: Habit[],
  focus: AssistantFocus,
): AssistantToolCall[] | null {
  const line = text.trim();
  if (!/\b(delete|remove|clear|wipe|trash)\b/i.test(line)) return null;
  if (!/\b(all|every|each)\b/i.test(line)) return null;

  const lower = line.toLowerCase();
  const explicitTodos = /\b(tasks?|to-?dos?|assignments?)\b/i.test(lower);
  const explicitHabits = /\bhabits?\b/i.test(lower);

  const listDate = focus.date;
  const todos = sortedTodayTodos(habits);
  const real = sortedHabitsForDate(habits, listDate);
  const calls: AssistantToolCall[] = [];

  if (explicitTodos && !explicitHabits) {
    if (todos.length === 0) return null;
    return [{ name: 'delete_todos_batch', args: { all: true } }];
  }
  if (explicitHabits && !explicitTodos) {
    if (real.length === 0) return null;
    return [{ name: 'delete_habits_batch', args: { all: true } }];
  }

  if (todos.length > 0) {
    calls.push({ name: 'delete_todos_batch', args: { all: true } });
  }
  if (real.length > 0 && explicitHabits) {
    calls.push({ name: 'delete_habits_batch', args: { all: true } });
  }

  if (calls.length) return calls;
  if (todos.length > 0) {
    return [{ name: 'delete_todos_batch', args: { all: true } }];
  }
  if (real.length > 0) {
    return [{ name: 'delete_habits_batch', args: { all: true } }];
  }
  return null;
}

export function parseConfirmFollowUp(
  text: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }>,
  habits: Habit[],
  focus: AssistantFocus,
): AssistantToolCall | null {
  const line = text.trim();
  if (!/^(yes|yeah|yep|yup|correct|that's right|that is right|do it|sure|ok|okay)\.?$/i.test(line)) {
    return null;
  }
  const last = [...history].reverse().find((turn) => turn.role === 'assistant');
  if (!last?.text.includes('Do you mean')) return null;

  const confirm = last.text.match(
    /Do you mean (.+?)(?: from yesterday| for today| for tomorrow| for \d{4}-\d{2}-\d{2})?\? I'll (mark it complete|uncheck it)/i,
  );
  if (!confirm) return null;

  const targetDone = confirm[2].toLowerCase().includes('mark');
  const active = resolveFocusDate(last.text, focus);
  const nameHint = confirm[1].trim();
  const ranked = rankFuzzyMatches(habits, nameHint);
  if (!ranked.length) return null;

  const habit = ranked[0].habit;
  const tool = isTodo(habit) ? 'set_todo_done' : 'set_habit_done';
  return { name: tool, args: { name: habit.name, done: targetDone, date: active.date } };
}

export function parseLocalIntents(
  text: string,
  habits: Habit[],
  focus: AssistantFocus = { date: getTodayString() },
): AssistantToolCall[] | null {
  const line = text.trim();
  const active = resolveFocusDate(line, focus);
  const completeAll = buildCompleteAllCalls(line, habits, active);
  if (completeAll?.length) return completeAll;

  const deleteAll = buildDeleteAllCalls(line, habits, active);
  if (deleteAll?.length) return deleteAll;

  const lower = line.toLowerCase();
  const undone = /\b(unmark|uncheck|incomplete|not done|undo)\b/i.test(line);
  const done = !undone;

  if (/\b(mark|check|complete|done)\b/i.test(line)) {
    const nums = parseNumberListFromText(line);
    if (nums.length >= 1 && (nums.length >= 2 || /^#?\d+$/.test(line.replace(/\s/g, '')) || /\b(habit|todo|mark|check|complete)\b/i.test(line))) {
      const kind = inferMarkKind(line, habits, active.date);
      const tool = kind === 'todo' ? 'set_todos_done' : 'set_habits_done';
      if (nums.length === 1 && !/\b(habits?|to-?dos?)\b/i.test(line)) {
        const single = parseLocalIntent(line);
        return single ? [single] : null;
      }
      return [{
        name: tool,
        args: withListDate({ indexes: nums.join(','), done }, active.date),
      }];
    }
  }

  const single = parseLocalIntent(line);
  return single ? [single] : null;
}

export function parseLocalIntent(text: string): AssistantToolCall | null {
  const line = text.trim();
  const createTodo = line.match(/^(?:create|add|make)\s+(?:a\s+)?(?:to-?do|todo)\s+(.+)$/i);
  if (createTodo) {
    const rest = createTodo[1].trim();
    const dueWord = rest.match(/\b(today|tomorrow)\b/i);
    const name = rest.replace(/\b(today|tomorrow)\b/gi, '').replace(/\s+/g, ' ').trim();
    return { name: 'create_todo', args: { name, due: dueWord?.[1] } };
  }
  const createHabit = line.match(/^(?:create|add|make)\s+(?:a\s+)?habit\s+(.+)$/i);
  if (createHabit) return { name: 'create_habit', args: { name: createHabit[1].trim() } };
  const delHabit = line.match(/^(?:delete|remove)\s+habit\s+(.+)$/i);
  if (delHabit) return { name: 'delete_habit', args: { name: delHabit[1] } };
  const delTodo = line.match(/^(?:delete|remove)\s+(?:to-?do|todo)\s+(.+)$/i);
  if (delTodo) return { name: 'delete_todo', args: { name: delTodo[1] } };
  const renameHabit = line.match(/^(?:rename|edit)\s+habit\s+(.+?)\s+to\s+(.+)$/i);
  if (renameHabit) return { name: 'edit_habit', args: { name: renameHabit[1], new_name: renameHabit[2] } };
  const timeHabit = line.match(/^(?:edit|set|change)\s+habit\s+(.+?)\s+(?:time|at|to)\s+(.+)$/i);
  if (timeHabit) return { name: 'edit_habit', args: { name: timeHabit[1], time: timeHabit[2] } };
  const renameTodo = line.match(/^(?:rename|edit)\s+(?:to-?do|todo)\s+(.+?)\s+to\s+(.+)$/i);
  if (renameTodo) return { name: 'edit_todo', args: { name: renameTodo[1], new_name: renameTodo[2] } };
  const flagTodo = line.match(/^(?:flag|priority)\s+(?:to-?do|todo)\s+(.+)$/i);
  if (flagTodo) return { name: 'edit_todo', args: { name: flagTodo[1], flagged: true } };
  const completeTodo = line.match(/^(?:mark|check(?:\s*off)?|complete)\s+(?:to-?do|todo)\s+(.+?)(?:\s+as\s+(?:done|complete[d]?))?\.?$/i);
  if (completeTodo) return { name: 'set_todo_done', args: { name: completeTodo[1].trim(), done: true } };
  const uncompleteTodo = line.match(/^(?:unmark|uncheck|mark\s+incomplete)\s+(?:to-?do|todo)\s+(.+?)\.?$/i);
  if (uncompleteTodo) return { name: 'set_todo_done', args: { name: uncompleteTodo[1].trim(), done: false } };
  const completeHabit = line.match(/^(?:mark|check(?:\s*off)?|complete)\s+(?:habit\s+)?(.+?)(?:\s+as\s+(?:done|complete[d]?))?\.?$/i);
  if (completeHabit) return { name: 'set_habit_done', args: { name: completeHabit[1].trim(), done: true } };
  const uncompleteHabit = line.match(/^(?:unmark|uncheck|mark\s+incomplete)\s+(?:habit\s+)?(.+?)\.?$/i);
  if (uncompleteHabit) return { name: 'set_habit_done', args: { name: uncompleteHabit[1].trim(), done: false } };
  return null;
}