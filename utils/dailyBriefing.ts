import { Habit } from '../types/habit';
import {
  compareTodosByUpcoming,
  filterHabitsForDay,
  filterTodosForFlow,
  getDayOfWeek,
  getDeviceCalendarContext,
  getHabitDayClock,
  getHabitEndMinutes,
  getHabitStartMinutes,
  isHabitCompleted,
} from './habitHelpers';

const MAX_SPOKEN_GROUPS = 3;

type DueWhen = 'overdue' | 'today' | 'tomorrow';

type ParsedCardTask = {
  subject: string;
  piece: string;
  hint: string;
};

type TaskSpeechGroup = {
  when: DueWhen;
  subject: string;
  pieces: string[];
  hint: string;
  taskIds: string[];
};

function todoMarkDate(habit: Habit, today: string) {
  return habit.dueDate && habit.frequency !== 'weekly' ? habit.dueDate : today;
}

/** Open to-dos on the Flow card — same filter as TodayHabits. */
export function flowOpenTodos(habits: Habit[], today: string, weekday: number): Habit[] {
  return filterTodosForFlow(habits, today, weekday)
    .filter((habit) => !isHabitCompleted(habit, todoMarkDate(habit, today)))
    .sort(compareTodosByUpcoming);
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function speakName(habit: Habit): string {
  const n = habit.name.trim();
  if (/^[A-Za-z]+$/.test(n)) return n.toLowerCase();
  return n;
}

function submissionHint(habit: Habit): string {
  const blob = `${habit.name} ${habit.description || ''}`.toLowerCase();
  const tags: string[] = [];
  if (/hand\s*written|handwritten/.test(blob)) tags.push('handwritten');
  if (/\blab\b/.test(blob)) tags.push('lab');
  if (/quiz/.test(blob)) tags.push('quiz');
  else if (/assignment/.test(blob)) tags.push('assignment');
  if (/portal/.test(blob)) tags.push('portal');
  return tags[0] ?? '';
}

/** Strip "deadline tomorrow" etc. from titles — due date lives on the card row, not in speech. */
function cleanCardTitle(raw: string): string {
  return raw
    .trim()
    .replace(/:+\s*$/, '')
    .replace(/\s+deadline\s+.*$/i, '')
    .replace(/\s+due\s+(?:on\s+)?(?:today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday).*$/i, '')
    .replace(/\s+due\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTaskType(raw: string): string {
  const type = raw.toLowerCase();
  if (type === 'hw') return 'homework';
  return type;
}

function hintForSpeech(hint: string, piece: string): string {
  if (!hint) return '';
  const h = hint.toLowerCase();
  const p = piece.toLowerCase();
  if (p.includes(h)) return '';
  if ((h === 'assignment' || h === 'quiz' || h === 'lab') && /\b(assignment|quiz|lab|homework|project)\b/.test(p)) {
    return '';
  }
  return hint;
}

/** Card titles like "Expository Writing (Assignment 4)" from deadline import. */
function parseCardTask(habit: Habit): ParsedCardTask {
  const cleaned = cleanCardTitle(habit.name);

  const parenNumbered = cleaned.match(
    /^(.*)\s*\(\s*(assignment|quiz|lab|project|homework|hw|exam|test|midterm|final)\s*#?\s*(\d+)\s*\)\s*$/i,
  );
  if (parenNumbered) {
    const subject = parenNumbered[1].trim();
    const type = normalizeTaskType(parenNumbered[2]);
    const piece = `${type} ${parenNumbered[3]}`;
    return { subject, piece, hint: hintForSpeech(submissionHint(habit), piece) };
  }

  const parenPlain = cleaned.match(
    /^(.*)\s*\(\s*(assignment|quiz|lab|project|homework|hw|exam|test|midterm|final)\s*\)\s*$/i,
  );
  if (parenPlain) {
    const subject = parenPlain[1].trim();
    const piece = normalizeTaskType(parenPlain[2]);
    return { subject, piece, hint: hintForSpeech(submissionHint(habit), piece) };
  }

  const numbered = cleaned.match(
    /^(.*)\s+(assignment|quiz|lab|project|homework|hw|exam|test|midterm|final)\s*#?(\d+)\s*$/i,
  );
  if (numbered) {
    const subject = numbered[1].trim();
    const type = normalizeTaskType(numbered[2]);
    const piece = `${type} ${numbered[3]}`;
    return { subject, piece, hint: hintForSpeech(submissionHint(habit), piece) };
  }

  const plain = cleaned.match(/^(.*)\s+(assignment|quiz|lab|project|homework|exam|test)\s*$/i);
  if (plain) {
    const piece = normalizeTaskType(plain[2]);
    return { subject: plain[1].trim(), piece, hint: hintForSpeech(submissionHint(habit), piece) };
  }

  const fallback = cleaned.toLowerCase() || speakName(habit);
  return { subject: '', piece: fallback, hint: hintForSpeech(submissionHint(habit), fallback) };
}

function subjectForSpeech(subject: string): string {
  const s = subject.trim();
  if (!s) return '';
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0];
  const tail = words[words.length - 1].toLowerCase();
  const genericTails = new Set(['writing', 'studies', 'science', 'engineering', 'literature', 'biology', 'chemistry']);
  if (genericTails.has(tail) && words.length === 2) return words[0];
  if (words.length === 2) return `${words[0]} ${words[1]}`;
  return words.slice(0, 2).join(' ');
}

function dueWhen(due: string | undefined, today: string, tomorrow: string): DueWhen | null {
  if (!due) return null;
  if (due < today) return 'overdue';
  if (due === today) return 'today';
  if (due === tomorrow) return 'tomorrow';
  return null;
}

function oxfordJoin(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function buildSpeechGroups(tasks: Habit[], today: string, tomorrow: string): TaskSpeechGroup[] {
  const order: DueWhen[] = ['overdue', 'today', 'tomorrow'];
  const map = new Map<string, TaskSpeechGroup>();

  for (const task of tasks) {
    const when = dueWhen(task.dueDate, today, tomorrow);
    if (!when) continue;

    const parsed = parseCardTask(task);
    const speechSubject = parsed.subject ? subjectForSpeech(parsed.subject) : '';
    const groupKey = `${when}|${(speechSubject || parsed.subject || parsed.piece).toLowerCase()}`;
    const existing = map.get(groupKey);
    const piece = parsed.piece;

    if (existing) {
      if (!existing.pieces.includes(piece)) existing.pieces.push(piece);
      if (!existing.hint && parsed.hint) existing.hint = parsed.hint;
      if (!existing.taskIds.includes(task.id)) existing.taskIds.push(task.id);
    } else {
      map.set(groupKey, {
        when,
        subject: speechSubject || parsed.subject || '',
        pieces: [piece],
        hint: parsed.hint,
        taskIds: [task.id],
      });
    }
  }

  const groups = [...map.values()];
  groups.sort((a, b) => order.indexOf(a.when) - order.indexOf(b.when));
  return groups;
}

function clauseForGroup(group: TaskSpeechGroup): string {
  const pieces = oxfordJoin(group.pieces);
  const subject = group.subject.trim();
  const hint = group.hint ? `, ${group.hint}` : '';
  const piecesLower = pieces.toLowerCase();
  const subjectLower = subject.toLowerCase();
  if (subject && !piecesLower.includes(subjectLower)) {
    return `${pieces} for ${subject}${hint}`;
  }
  return `${pieces}${hint}`;
}

function speakTasksForWhen(when: DueWhen, groups: TaskSpeechGroup[]): string {
  const body = oxfordJoin(groups.map(clauseForGroup));
  if (when === 'tomorrow') return `Tomorrow we have ${body}.`;
  if (when === 'today') return `Today you have ${body}.`;
  return `${body} are overdue.`;
}

function spokenClause(task: Habit): string {
  const parsed = parseCardTask(task);
  const subject = parsed.subject ? subjectForSpeech(parsed.subject) : '';
  const piece = parsed.piece;
  if (subject && !piece.toLowerCase().includes(subject.toLowerCase())) {
    return `${piece} for ${subject}`;
  }
  return piece;
}

function dueHintForSpeech(due: string | undefined, today: string, tomorrow: string): string {
  const when = dueWhen(due, today, tomorrow);
  if (when === 'today') return 'due today';
  if (when === 'tomorrow') return 'due tomorrow';
  if (when === 'overdue') return 'overdue';
  if (!due) return '';
  const parts = due.split('-');
  if (parts.length !== 3) return '';
  return `due ${parts[2]}/${parts[1]}`;
}

/** Flagged tasks not already named in the today/tomorrow/overdue lines. */
function speakFlaggedImportant(
  tasks: Habit[],
  today: string,
  tomorrow: string,
): string {
  if (!tasks.length) return '';
  const items = tasks.slice(0, 2).map((task) => {
    const label = spokenClause(task);
    const hint = dueHintForSpeech(task.dueDate, today, tomorrow);
    return hint ? `${label}, ${hint}` : label;
  });
  let line = `You flagged important: ${oxfordJoin(items)}.`;
  if (tasks.length > 2) {
    line += ` ${tasks.length - 2} more flagged on your task card.`;
  }
  return line;
}

function speakCardTasks(
  cardTodos: Habit[],
  today: string,
  tomorrow: string,
  afterHabit: boolean,
): string {
  if (!cardTodos.length) return '';

  const onCardSoon = cardTodos.filter((t) => dueWhen(t.dueDate, today, tomorrow) != null);
  const laterOnCard = cardTodos.length - onCardSoon.length;

  if (!onCardSoon.length) {
    if (cardTodos.length === 1) {
      const p = parseCardTask(cardTodos[0]);
      const speechSubj = p.subject ? subjectForSpeech(p.subject) : '';
      const subj =
        speechSubj && !p.piece.toLowerCase().includes(speechSubj.toLowerCase())
          ? ` for ${speechSubj}`
          : '';
      const line = `On your task card: ${p.piece}${subj}.`;
      return afterHabit ? `Also, ${line.charAt(0).toLowerCase()}${line.slice(1)}` : line;
    }
    const n = cardTodos.length;
    return afterHabit
      ? `You've got ${n} tasks on your card — check Flow for dates.`
      : `You've got ${n} tasks on your card — tap Flow when you're ready.`;
  }

  const groups = buildSpeechGroups(onCardSoon, today, tomorrow);
  const spokenGroups = groups.slice(0, MAX_SPOKEN_GROUPS);
  const hiddenGroups = Math.max(0, groups.length - MAX_SPOKEN_GROUPS);
  const spokenIds = new Set(spokenGroups.flatMap((group) => group.taskIds));
  const flaggedExtra = cardTodos.filter((task) => task.flagged && !spokenIds.has(task.id));
  const extra = laterOnCard + hiddenGroups;

  const whenOrder: DueWhen[] = ['overdue', 'today', 'tomorrow'];
  const byWhen = new Map<DueWhen, TaskSpeechGroup[]>();
  for (const group of spokenGroups) {
    const bucket = byWhen.get(group.when) ?? [];
    bucket.push(group);
    byWhen.set(group.when, bucket);
  }

  const sentences = whenOrder
    .map((when) => {
      const bucket = byWhen.get(when);
      return bucket?.length ? speakTasksForWhen(when, bucket) : '';
    })
    .filter(Boolean);

  let text = sentences.join(' ');
  const flaggedLine = speakFlaggedImportant(flaggedExtra, today, tomorrow);
  if (flaggedLine) {
    if (text) {
      text += ` ${flaggedLine}`;
    } else {
      text = flaggedLine;
    }
  }
  if (afterHabit && sentences.length) {
    const lead = sentences[0];
    const tail = sentences.slice(1).join(' ');
    text = `Oh, and ${lead.charAt(0).toLowerCase()}${lead.slice(1)}`;
    if (tail) text += ` ${tail}`;
  }

  if (extra > 0) {
    text += ` ${extra} more on your task card.`;
  }

  if (afterHabit) return text;

  return text.startsWith('Tomorrow') || text.startsWith('Today')
    ? text
    : text ? `Hey — ${text}` : text;
}

function sortHabitsForToday(openHabits: Habit[], weekday: number): Habit[] {
  return [...openHabits].sort((a, b) => {
    const ta = getHabitDayClock(a, weekday).time;
    const tb = getHabitDayClock(b, weekday).time;
    if (ta && tb) return getHabitStartMinutes(a, weekday) - getHabitStartMinutes(b, weekday);
    if (ta) return -1;
    if (tb) return 1;
    return a.name.localeCompare(b.name);
  });
}

function pickLeadHabit(openHabits: Habit[], weekday: number, now: number): Habit | null {
  if (!openHabits.length) return null;
  const sorted = sortHabitsForToday(openHabits, weekday);

  const inProgress = sorted.find((h) => {
    const clock = getHabitDayClock(h, weekday);
    if (!clock.time) return false;
    const start = getHabitStartMinutes(h, weekday);
    const end = getHabitEndMinutes(h, weekday);
    return now >= start && now < end;
  });
  if (inProgress) return inProgress;

  const upcoming = sorted.find((h) => {
    const clock = getHabitDayClock(h, weekday);
    if (!clock.time) return false;
    return getHabitStartMinutes(h, weekday) > now;
  });
  if (upcoming) return upcoming;

  return sorted[0] ?? null;
}

function habitLeadPhrase(habit: Habit, weekday: number, now: number): string {
  const focus = speakName(habit);
  const clock = getHabitDayClock(habit, weekday);
  if (!clock.time) {
    return `don't forget ${focus} today`;
  }
  const start = getHabitStartMinutes(habit, weekday);
  const end = getHabitEndMinutes(habit, weekday);
  if (now >= start && now < end) {
    return `it's time for you to ${focus}`;
  }
  if (start > now && start - now <= 90) {
    return `soon it's time for ${focus}`;
  }
  return `it's time for you to ${focus}`;
}

function speakExtraHabits(openHabits: Habit[], lead: Habit, weekday: number): string {
  if (openHabits.length <= 1) return '';
  const sorted = sortHabitsForToday(openHabits, weekday);
  const idx = sorted.findIndex((h) => h.id === lead.id);
  const next = sorted[idx + 1];
  if (openHabits.length === 2 && next) {
    return `When you wrap that up, ${speakName(next)} is still on the schedule.`;
  }
  if (openHabits.length > 2) {
    return `You've got ${openHabits.length - 1} other habits lined up for today too.`;
  }
  return '';
}

/** Short TTS day overview — only Flow card tasks, grouped like on-screen names. */
export function buildDailyBriefing(habits: Habit[]): string {
  const { today, tomorrow } = getDeviceCalendarContext();
  const weekday = getDayOfWeek();
  const now = nowMinutes();

  const cardTodos = flowOpenTodos(habits, today, weekday);

  const openHabits = filterHabitsForDay(habits, weekday)
    .filter((habit) => !isHabitCompleted(habit, today));

  if (cardTodos.length === 0 && openHabits.length === 0) {
    return "You're all caught up. Tap me anytime.";
  }

  const lead = pickLeadHabit(openHabits, weekday, now);
  const chunks: string[] = [];

  if (lead) {
    const leadLine = habitLeadPhrase(lead, weekday, now);
    chunks.push(`${leadLine.charAt(0).toUpperCase()}${leadLine.slice(1)}.`);
    const tasks = speakCardTasks(cardTodos, today, tomorrow, true);
    if (tasks) chunks.push(tasks);
    const moreHabits = speakExtraHabits(openHabits, lead, weekday);
    if (moreHabits) chunks.push(moreHabits);
  } else {
    chunks.push(speakCardTasks(cardTodos, today, tomorrow, false));
  }

  return chunks.filter(Boolean).join(' ');
}