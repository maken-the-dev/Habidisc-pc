import AsyncStorage from '@react-native-async-storage/async-storage';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';
import { GEMINI_API_KEY } from './assistant.secret';
import { Habit } from '../types/habit';
import {
  applyTool,
  applyToolCalls,
  AssistantActions,
  AssistantFocus,
  AssistantToolCall,
  buildCompleteAllCalls,
  buildDeleteAllCalls,
  catalog,
  compactAssistantToolReply,
  inferMarkKind,
  normalizeToolArgs,
  normalizeToolName,
  parseConfirmFollowUp,
  parseLocalIntent,
  parseLocalIntents,
  parseNaturalMarkIntent,
  parseNumberListFromText,
  resolveFocusDate,
  TOOL_SPECS,
} from './assistantTools';
import { TodoDraft } from '../components/TodoComposer';
import { buildTimeAndHabitsReply, getDeviceCalendarContext, getTodayString } from './habitHelpers';
import { buildAssistantInstruction } from './assistantInstructions';
import {
  buildDeadlineExtractPrompt,
  mergeDeadlineDrafts,
  parseDeadlineExtractJson,
} from './deadlineExtract';
import {
  assertWithinTokenBudget,
  AssistantSubscription,
  AssistantTokenLimitError,
  recordGeminiTokenUsage,
} from './assistantTokenBudget';

export type { AssistantSubscription } from './assistantTokenBudget';
export { AssistantTokenLimitError, getTokenUsage, coachFeatureLabel } from './assistantTokenBudget';

const KEY = 'habidisc_ai_key';
/** Primary model; older names are retried in order when the API returns model errors. */
const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.5-flash-lite',
] as const;

function logAssistant(level: 'log' | 'warn' | 'error', message: string, detail?: unknown) {
  const line = `[Habidisc AI] ${message}`;
  if (detail === undefined) {
    console[level](line);
    return;
  }
  console[level](line, detail);
}

/** Metro / logcat — tune prompts and tool routing in dev. */
function logAiTurn(
  path: string,
  userText: string,
  reply: string,
  extra?: {
    tools?: string[];
    toolResults?: string[];
    modelText?: string;
  },
) {
  if (!__DEV__) return;
  const user = userText.replace(/\s+/g, ' ').trim();
  const out = reply.replace(/\s+/g, ' ').trim();
  logAssistant('log', `turn · ${path}`);
  logAssistant('log', `  user → ${user}`);
  if (extra?.modelText) {
    logAssistant('log', `  model (1st) → ${extra.modelText.replace(/\s+/g, ' ').trim()}`);
  }
  if (extra?.tools?.length) {
    logAssistant('log', `  tools → ${extra.tools.join(', ')}`);
  }
  if (extra?.toolResults?.length) {
    extra.toolResults.forEach((result, index) => {
      logAssistant('log', `  tool[${index}] → ${result}`);
    });
  }
  logAssistant('log', `  reply → ${out}`);
}

function deliver(
  path: string,
  userText: string,
  reply: string,
  extra?: Parameters<typeof logAiTurn>[3],
): string {
  logAiTurn(path, userText, reply, extra);
  return reply;
}

function isModelUnavailable(message: string, status: number) {
  const lower = message.toLowerCase();
  return (
    status === 404
    || lower.includes('no longer available')
    || lower.includes('not found')
    || lower.includes('is not supported')
    || lower.includes('does not exist')
    || lower.includes('was not found')
    || lower.includes('deprecated')
  );
}

function isTransientCapacity(message: string, status: number) {
  const lower = message.toLowerCase();
  return (
    status === 429
    || status === 503
    || status === 500
    || lower.includes('high demand')
    || lower.includes('overloaded')
    || lower.includes('resource exhausted')
    || lower.includes('try again later')
    || lower.includes('rate limit')
    || lower.includes('too many requests')
    || (lower.includes('unavailable') && !isModelUnavailable(message, status))
  );
}

export const ASSISTANT_BUMP_MESSAGE =
  'Sorry — I hit a bump on my side. Give me a sec and try again.';

/** Plain-language error for chat bubbles and the voice FAB (not raw API text). */
/** Opens pricing when the user has exhausted their Habi token allowance. */
export function notifyAssistantTokenLimit(error: unknown, openPricing?: () => void): boolean {
  if (!(error instanceof AssistantTokenLimitError)) return false;
  openPricing?.();
  return true;
}

export function messageForAssistantFailure(error: unknown): string {
  if (error instanceof AssistantTokenLimitError) {
    return error.message;
  }
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  if (isTransientCapacity(raw, 0)) {
    return ASSISTANT_BUMP_MESSAGE;
  }
  if (
    lower.includes('network')
    || lower.includes('failed to fetch')
    || lower.includes('network request failed')
  ) {
    return "Sorry — I couldn't get through. Check your connection and try again.";
  }
  if (raw.length > 100 || lower.includes('generativelanguage.googleapis.com')) {
    return ASSISTANT_BUMP_MESSAGE;
  }
  return raw.trim() || 'Something went wrong.';
}

export type ChatTurn = { role: 'user' | 'assistant'; text: string };

export async function getAssistantKey() {
  const stored = (await AsyncStorage.getItem(KEY))?.trim();
  return stored || GEMINI_API_KEY.trim();
}

export async function setAssistantKey(value: string) {
  const next = value.trim();
  if (!next) {
    await AsyncStorage.removeItem(KEY);
    return;
  }
  await AsyncStorage.setItem(KEY, next);
}

function asCall(name: string, args: unknown): AssistantToolCall | null {
  const tool = normalizeToolName(name);
  if (!tool) {
    logAssistant('warn', `unknown tool name: ${name}`);
    return null;
  }
  const raw = args && typeof args === 'object' ? (args as Record<string, unknown>) : {};
  return { name: tool, args: normalizeToolArgs(raw), raw };
}

function geminiTools() {
  return [{
    functionDeclarations: TOOL_SPECS.map((spec) => ({
      name: spec.function.name,
      description: spec.function.description,
      parameters: spec.function.parameters,
    })),
  }];
}

async function generate(
  key: string,
  body: object,
  context: string,
  billing?: AssistantSubscription,
) {
  if (billing) {
    await assertWithinTokenBudget(billing);
  }
  let lastMessage = 'The assistant could not reply.';
  for (const model of MODEL_CANDIDATES) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify(body),
      });
    } catch (error) {
      logAssistant('error', `${context}: network error (model=${model})`, error);
      throw error instanceof Error ? error : new Error(lastMessage);
    }
    const json = await response.json();
    if (response.ok) {
      if (model !== MODEL_CANDIDATES[0]) {
        logAssistant('warn', `${context}: using fallback model ${model}`);
      }
      if (billing) {
        await recordGeminiTokenUsage(billing, json);
      }
      return json;
    }
    lastMessage = json?.error?.message || lastMessage;
    const detail = {
      status: response.status,
      model,
      message: lastMessage,
      code: json?.error?.code,
      statusText: json?.error?.status,
    };
    logAssistant('error', `${context}: Gemini request failed`, detail);
    if (isModelUnavailable(lastMessage, response.status)) {
      logAssistant('warn', `${context}: retrying with next model after: ${lastMessage}`);
      continue;
    }
    if (isTransientCapacity(lastMessage, response.status)) {
      logAssistant('warn', `${context}: capacity spike — trying next model`);
      continue;
    }
    throw new Error(messageForAssistantFailure(new Error(lastMessage)));
  }
  throw new Error(messageForAssistantFailure(new Error(lastMessage)));
}

type GeminiPart = Record<string, unknown> & {
  text?: string;
  functionCall?: { name: string; args?: unknown };
};

function cloneModelParts(parts: GeminiPart[] | undefined) {
  return (parts ?? []).map((part) => ({ ...part }));
}

function textParts(parts: GeminiPart[] | undefined) {
  return (parts ?? [])
    .map((part) => part.text)
    .filter((value): value is string => !!value && value.trim().length > 0)
    .join('\n')
    .trim();
}

function toolSummary(results: Array<{ name: string; result: string }>) {
  return results.map((item) => item.result).join(' ');
}

export async function extractDeadlineTodosFromPaste(
  raw: string,
  billing?: AssistantSubscription,
): Promise<TodoDraft[]> {
  const key = await getAssistantKey();
  if (!key) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const json = await generate(key, {
      systemInstruction: {
        parts: [{ text: buildDeadlineExtractPrompt(getTodayString()) }],
      },
      generationConfig: { responseMimeType: 'application/json' },
      contents: [{ role: 'user', parts: [{ text: trimmed.slice(0, 32000) }] }],
    }, 'deadline-extract', billing);
    const text = textParts(json?.candidates?.[0]?.content?.parts as GeminiPart[] | undefined);
    const aiDrafts = parseDeadlineExtractJson(text);
    const merged = mergeDeadlineDrafts(trimmed, aiDrafts);
    if (__DEV__) {
      logAssistant('log', 'deadline extract', {
        pastedChars: trimmed.length,
        aiRows: aiDrafts.length,
        mergedRows: merged.length,
        sample: merged.slice(0, 4).map((row) => row.title),
      });
    }
    return merged;
  } catch (error) {
    if (error instanceof AssistantTokenLimitError) throw error;
    logAssistant('error', 'deadline extract failed', error);
    return mergeDeadlineDrafts(trimmed, []);
  }
}

async function blobUriToBase64(uri: string): Promise<string> {
  const response = await fetch(uri);
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export async function transcribeSpeech(uri: string, billing?: AssistantSubscription) {
  const key = await getAssistantKey();
  if (!key) return '';
  try {
    const data = uri.startsWith('blob:') || uri.startsWith('data:')
      ? await blobUriToBase64(uri)
      : await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
    const json = await generate(key, {
      contents: [{
        role: 'user',
        parts: [
          { inline_data: { mime_type: 'audio/mp4', data } },
          { text: 'Transcribe this spoken message exactly. Return only the words.' },
        ],
      }],
    }, 'transcribe', billing);
    const transcript = textParts(json?.candidates?.[0]?.content?.parts) || '';
    if (__DEV__ && transcript) {
      logAssistant('log', `transcribe → ${transcript.replace(/\s+/g, ' ').trim()}`);
    }
    return transcript;
  } catch (error) {
    logAssistant('error', 'transcribe failed', error);
    throw error;
  }
}

export async function runAssistant(
  history: ChatTurn[],
  prompt: string,
  habits: Habit[],
  actions: AssistantActions,
  focus: AssistantFocus = { date: getTodayString() },
  billing?: AssistantSubscription,
): Promise<string> {
  const activeFocus = resolveFocusDate(prompt, focus);
  const listDate = activeFocus.date;

  const confirmed = parseConfirmFollowUp(prompt, history, habits, focus);
  if (confirmed) {
    return deliver('confirm-follow-up', prompt, applyTool(habits, confirmed, actions, listDate), {
      tools: [confirmed.name],
    });
  }

  const natural = parseNaturalMarkIntent(prompt, habits, focus);
  if (natural?.type === 'confirm') {
    return deliver('natural-confirm', prompt, natural.message);
  }
  if (natural?.type === 'apply') {
    return deliver('natural-apply', prompt, applyTool(habits, natural.call, actions, listDate), {
      tools: [natural.call.name],
    });
  }

  const localBatch = parseLocalIntents(prompt, habits, activeFocus);
  if (localBatch?.length) {
    const batchMsg = applyToolCalls(habits, localBatch, actions, listDate).messages.join(' ');
    return deliver('local-batch', prompt, batchMsg, {
      tools: localBatch.map((call) => call.name),
    });
  }
  const local = parseLocalIntent(prompt);
  if (local) {
    return deliver('local-intent', prompt, applyTool(habits, local, actions, listDate), {
      tools: [local.name],
    });
  }

  if (/\bwhat(?:'s| is) (?:the )?time\b|\bwhat time is it\b/i.test(prompt)) {
    return deliver('local-time-habits', prompt, buildTimeAndHabitsReply(habits));
  }

  const key = await getAssistantKey();
  if (!key) {
    return deliver(
      'no-api-key',
      prompt,
      'I can already edit or delete habits and create or edit tasks. Say something like “create a task buy milk tomorrow”. Paste an API key when you have one so I can listen and talk more freely.',
    );
  }

  const snapshot = catalog(habits, listDate);
  const catalogJson = JSON.stringify(snapshot);
  const cal = getDeviceCalendarContext();
  const datedPrompt = `[Device clock: ${cal.now_label} (${cal.now}, ${cal.timezone}). Calendar: ${cal.label}. today=${cal.today}, yesterday=${cal.yesterday}, tomorrow=${cal.tomorrow}]\n\n${prompt}`;
  const contents = [
    ...history.slice(-8).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    })),
    { role: 'user', parts: [{ text: datedPrompt }] },
  ];
  const base = {
    systemInstruction: {
      parts: [{ text: buildAssistantInstruction(catalogJson) }],
    },
    tools: geminiTools(),
    contents,
  };

  let first;
  try {
    first = await generate(key, base, 'chat', billing);
  } catch (error) {
    logAssistant('error', 'chat failed (first turn)', error);
    throw error;
  }
  const modelParts = cloneModelParts(first?.candidates?.[0]?.content?.parts as GeminiPart[] | undefined);
  const firstModelText = textParts(modelParts);
  const calls = modelParts.filter((part) => part.functionCall);
  if (!calls.length) {
    return deliver('gemini-text', prompt, firstModelText || 'Done.', {
      modelText: firstModelText || undefined,
    });
  }

  let parsedCalls = calls
    .map((part) => asCall(part.functionCall!.name, part.functionCall!.args))
    .filter((call): call is AssistantToolCall => call != null);

  const completeAll = buildCompleteAllCalls(prompt, habits, activeFocus);
  if (completeAll?.length) {
    parsedCalls = completeAll;
  }

  const deleteAll = buildDeleteAllCalls(prompt, habits, activeFocus);
  if (deleteAll?.length) {
    parsedCalls = deleteAll;
  }

  const spokenNums = parseNumberListFromText(prompt);
  const usedBatch = parsedCalls.some((call) => call.name === 'set_habits_done' || call.name === 'set_todos_done');
  if (
    spokenNums.length > 1
    && !usedBatch
    && /\b(mark|check|complete|done)\b/i.test(prompt)
    && parsedCalls.length < spokenNums.length
  ) {
    const kind = inferMarkKind(prompt, habits, listDate);
    parsedCalls = [{
      name: kind === 'todo' ? 'set_todos_done' : 'set_habits_done',
      args: {
        indexes: spokenNums.join(','),
        done: !/\b(unmark|uncheck|incomplete|not done)\b/i.test(prompt),
        date: listDate,
      },
    }];
  }

  const batch = parsedCalls.length ? applyToolCalls(habits, parsedCalls, actions, listDate) : null;
  const toolNames = parsedCalls.map((call) => call.name);
  if (batch?.messages.some((message) => /could not find/i.test(message))) {
    const notFoundMsg = batch.messages.join(' ');
    return deliver('gemini-tools-not-found', prompt, notFoundMsg, {
      tools: toolNames,
      toolResults: batch.messages,
      modelText: firstModelText || undefined,
    });
  }
  const results = batch
    ? parsedCalls.map((call, index) => ({
        name: call.name,
        result: batch.messages[index] ?? 'Done.',
      }))
    : [{ name: 'unknown', result: 'Unknown action.' }];

  const compactReply = batch ? compactAssistantToolReply(batch.messages) : null;
  if (compactReply) {
    return deliver('tool-compact', prompt, compactReply, {
      tools: toolNames,
      toolResults: results.map((item) => item.result),
      modelText: firstModelText || undefined,
    });
  }

  let second;
  try {
    second = await generate(key, {
      ...base,
      contents: [
        ...contents,
        // Gemini 3.x requires thought_signature and any sibling parts unchanged.
        { role: 'model', parts: modelParts },
        {
          role: 'user',
          parts: results.map((item) => ({
            functionResponse: { name: item.name, response: { result: item.result } },
          })),
        },
      ],
    }, 'chat-tools', billing);
  } catch (error) {
    logAssistant('error', 'chat failed (tool follow-up) — using tool result text', error);
    const fallback = batch ? batch.messages.join(' ') : 'Unknown action.';
    return deliver('gemini-tools-fallback', prompt, fallback, {
      tools: toolNames,
      toolResults: results.map((item) => item.result),
      modelText: firstModelText || undefined,
    });
  }
  const reply = textParts(second?.candidates?.[0]?.content?.parts as GeminiPart[] | undefined);
  const finalReply = reply || (batch ? batch.messages.join(' ') : 'Done.');
  return deliver('gemini-tools', prompt, finalReply, {
    tools: toolNames,
    toolResults: results.map((item) => item.result),
    modelText: firstModelText || undefined,
  });
}
