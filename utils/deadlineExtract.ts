import { TodoDraft } from '../components/TodoComposer';
import { getDeviceCalendarContext, parseLocalDateString } from './habitHelpers';
import { parsedToTodoDrafts, parseDeadlineList } from './deadlineImport';

const IMPORT_COLORS = ['#54775b', '#4f73c6', '#c9802a', '#cb4940', '#9a52c5', '#3b929f', '#E2A423'];

export function buildDeadlineExtractPrompt(todayYmd: string) {
  const cal = getDeviceCalendarContext(parseLocalDateString(todayYmd));
  return `You extract school/work deadlines from messy pasted text into structured to-dos.

The paste format varies every time. Examples:
- WhatsApp-style headers with emojis (⏰ Deadlines, 🗓️ 15 December, 11:59 PM)
- Asterisks, dashes, decorative lines (ignore those)
- Bullets •, -, *, numbered lists
- Tasks like "Course (Assignment 4):" or "Bioinformatics (Lab 9)" with instructions on following lines
- Section dates that apply to several tasks until the next date header
- Due times like 11:59 PM on the same line as the date

Device calendar (authoritative — do not guess):
- Today: ${cal.today} (${cal.weekday}, ${cal.label})
- Yesterday: ${cal.yesterday}
- Tomorrow: ${cal.tomorrow}

Return ONLY JSON:
{
  "items": [
    {
      "name": "short task title",
      "due": "YYYY-MM-DD",
      "time": "HH:MM in 24h or empty string",
      "description": "submission details, optional, combined from sub-bullets"
    }
  ]
}

Rules:
- One item per real assignment, quiz, lab, project, or deadline — not one row per decorative line.
- Fold sub-bullets and extra lines into description for the parent task.
- If the year is missing, pick the next future occurrence of that month/day from today.
- name should include course and task type when visible, e.g. "Expository Writing (Assignment 4)".
- Do not invent tasks that are not in the paste.`;
}

type ExtractItem = {
  name?: string;
  due?: string;
  time?: string;
  description?: string;
};

function normalizeDue(raw: string | undefined): string {
  const { today, yesterday, tomorrow } = getDeviceCalendarContext();
  const value = (raw || '').trim().toLowerCase();
  if (!value) return today;
  if (value === 'today') return today;
  if (value === 'tomorrow') return tomorrow;
  if (value === 'yesterday') return yesterday;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return today;
}

function normalizeTime(raw: string | undefined) {
  const value = (raw || '').trim();
  if (!value) return '';
  const m = value.match(/^(\d{1,2}):(\d{2})$/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return value;
}

export function itemsToTodoDrafts(items: ExtractItem[]): TodoDraft[] {
  return items
    .map((item, index) => {
      const name = (item.name || '').trim();
      if (!name) return null;
      const dueDate = normalizeDue(item.due);
      return {
        name,
        color: IMPORT_COLORS[index % IMPORT_COLORS.length],
        flagged: false,
        dueDate,
        time: normalizeTime(item.time),
        scheduleDays: [parseLocalDateString(dueDate).getDay()],
        repeat: 'once' as const,
        reminder: false,
        soundAlert: false,
        description: item.description?.trim() || undefined,
      } satisfies TodoDraft;
    })
    .filter((draft): draft is TodoDraft => draft != null);
}

export function parseDeadlineExtractJson(text: string): TodoDraft[] {
  try {
    const parsed = JSON.parse(text) as { items?: ExtractItem[] };
    if (!Array.isArray(parsed.items)) return [];
    return itemsToTodoDrafts(parsed.items);
  } catch {
    return [];
  }
}

/** Local parse first, then optional AI drafts; picks the richer result. */
export function mergeDeadlineDrafts(localText: string, aiDrafts: TodoDraft[]): TodoDraft[] {
  const local = parsedToTodoDrafts(parseDeadlineList(localText));
  if (!aiDrafts.length) return local;
  if (!local.length) return aiDrafts;
  return aiDrafts.length >= local.length ? aiDrafts : local;
}