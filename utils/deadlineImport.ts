import { getDateString, parseLocalDateString } from './habitHelpers';
import { TodoDraft } from '../components/TodoComposer';

export type ParsedDeadline = {
  name: string;
  dueDate: string;
  time?: string;
  notes: string;
};

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function strip(line: string) {
  return line.replace(/\*/g, '').replace(/[•·]/g, '•').trim();
}

function parseClock(raw: string): string | undefined {
  const m = raw.trim().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return undefined;
  let hours = Number(m[1]);
  const minutes = Number(m[2] || '0');
  const meridian = m[3]?.toLowerCase();
  if (meridian === 'pm' && hours < 12) hours += 12;
  if (meridian === 'am' && hours === 12) hours = 0;
  if (!meridian && hours <= 12 && raw.toLowerCase().includes('pm')) hours = hours === 12 ? 12 : hours + 12;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function inferYear(month: number, day: number, anchor = new Date()) {
  const year = anchor.getFullYear();
  const candidate = new Date(year, month, day);
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  if (candidate < start) return year + 1;
  return year;
}

function parseDateChunk(chunk: string): { dueDate: string; time?: string } | null {
  const clean = strip(chunk).replace(/🗓️/g, '').replace(/⏰/g, '').trim();
  if (!clean) return null;

  const timeMatch = clean.match(/,\s*([^,]+)$/);
  let time: string | undefined;
  let datePart = clean;
  if (timeMatch && /\d/.test(timeMatch[1])) {
    time = parseClock(timeMatch[1]);
    datePart = clean.slice(0, timeMatch.index).trim();
  }

  const dm = datePart.match(/(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?/);
  if (dm) {
    const day = Number(dm[1]);
    const month = MONTHS[dm[2].toLowerCase()];
    if (month == null) return null;
    const year = dm[3] ? Number(dm[3]) : inferYear(month, day);
    const d = new Date(year, month, day);
    return { dueDate: getDateString(d), time };
  }

  const md = datePart.match(/([A-Za-z]+)\s+(\d{1,2})(?:\s*,\s*(\d{4}))?/);
  if (md) {
    const month = MONTHS[md[1].toLowerCase()];
    const day = Number(md[2]);
    if (month == null) return null;
    const year = md[3] ? Number(md[3]) : inferYear(month, day);
    return { dueDate: getDateString(new Date(year, month, day)), time };
  }

  return null;
}

function isSeparator(line: string) {
  const s = strip(line);
  return /^-+$/.test(s.replace(/\s/g, '')) || /^Deadlines?$/i.test(s) || /^⏰/.test(line) && s.length < 4;
}

function isDateLine(line: string) {
  if (/🗓️/.test(line)) return true;
  const s = strip(line);
  return /^-{2,}/.test(s);
}

function taskTitle(line: string): string | null {
  const s = strip(line);
  if (!s.startsWith('•')) return null;
  const body = s.replace(/^•\s*/, '').trim();
  if (!body) return null;
  const colon = body.indexOf(':');
  if (colon <= 0) return null;
  return body.slice(0, colon).trim();
}

function subBulletLine(line: string) {
  const s = strip(line);
  return s.startsWith('•') && s.indexOf(':') <= 0;
}

export function parseDeadlineList(text: string): ParsedDeadline[] {
  const lines = text.split(/\r?\n/).map(strip).filter(Boolean);
  const items: ParsedDeadline[] = [];
  let dueDate = getDateString(new Date());
  let dueTime: string | undefined;
  let current: ParsedDeadline | null = null;

  const flush = () => {
    if (current && current.name) items.push(current);
    current = null;
  };

  for (const line of lines) {
    if (isSeparator(line)) continue;

    if (isDateLine(line)) {
      flush();
      const parsed = parseDateChunk(line);
      if (parsed) {
        dueDate = parsed.dueDate;
        dueTime = parsed.time;
      }
      continue;
    }

    const title = taskTitle(line);
    if (title) {
      flush();
      current = { name: title, dueDate, time: dueTime, notes: '' };
      const s = strip(line);
      const colon = s.indexOf(':');
      if (colon > 0) {
        const after = s.slice(colon + 1).trim();
        if (after) current.notes = after;
      }
      continue;
    }

    if (current && subBulletLine(line)) {
      const extra = strip(line).replace(/^•\s*/, '').trim();
      if (extra) {
        current.notes = current.notes ? `${current.notes}\n• ${extra}` : `• ${extra}`;
      }
      continue;
    }

    if (current) {
      const extra = strip(line);
      if (extra) {
        current.notes = current.notes ? `${current.notes}\n${extra}` : extra;
      }
    }
  }

  flush();
  return items;
}

const IMPORT_COLORS = ['#54775b', '#4f73c6', '#c9802a', '#cb4940', '#9a52c5', '#3b929f', '#E2A423'];

export function parsedToTodoDrafts(parsed: ParsedDeadline[]): TodoDraft[] {
  return parsed.map((item, index) => ({
    name: item.name,
    color: IMPORT_COLORS[index % IMPORT_COLORS.length],
    flagged: false,
    dueDate: item.dueDate,
    time: item.time || '',
    scheduleDays: [parseLocalDateString(item.dueDate).getDay()],
    repeat: 'once' as const,
    reminder: false,
    soundAlert: false,
    description: item.notes || undefined,
  }));
}

export function looksLikeDeadlinePaste(text: string) {
  const trimmed = text.trim();
  if (trimmed.length < 60) return false;
  if (/🗓️|Deadlines?|⏰/i.test(trimmed)) return true;
  if (/\b(assignment|quiz|lab|deadline|submit|portal|ms teams)\b/i.test(trimmed) && trimmed.length >= 120) return true;
  const bullets = trimmed.match(/•/g)?.length ?? 0;
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
  return bullets >= 3 || (lines >= 8 && bullets >= 1);
}

export function buildDeadlineImportPreview(parsed: ParsedDeadline[]) {
  const lines = parsed.slice(0, 12).map((item, i) => {
    const when = item.time ? `${item.dueDate} ${item.time}` : item.dueDate;
    return `${i + 1}. ${item.name} — ${when}`;
  });
  if (parsed.length > 12) lines.push(`…and ${parsed.length - 12} more`);
  return lines.join('\n');
}

export function buildDeadlineImportPreviewFromDrafts(drafts: TodoDraft[]) {
  const lines = drafts.slice(0, 12).map((item, i) => {
    const when = item.time ? `${item.dueDate} ${item.time}` : item.dueDate;
    return `${i + 1}. ${item.name} — ${when}`;
  });
  if (drafts.length > 12) lines.push(`…and ${drafts.length - 12} more`);
  return lines.join('\n');
}

export function deadlinePasteToDrafts(text: string): TodoDraft[] | null {
  if (!looksLikeDeadlinePaste(text)) return null;
  const parsed = parseDeadlineList(text);
  if (parsed.length < 2) return null;
  return parsedToTodoDrafts(parsed);
}