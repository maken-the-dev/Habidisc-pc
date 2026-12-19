import AsyncStorage from '@react-native-async-storage/async-storage';

export const TOKEN_LIMIT_FREE = 50_000;
export const TOKEN_LIMIT_PRO_MONTHLY = 500_000;
export const TOKEN_LIMIT_PRO_YEARLY = 3_000_000;

const STORAGE_KEY = 'habidisc_ai_token_usage';

export type AssistantSubscription = {
  isPro: boolean;
  productId?: string;
};

export class AssistantTokenLimitError extends Error {
  readonly used: number;
  readonly limit: number;
  readonly subscription: AssistantSubscription;

  constructor(subscription: AssistantSubscription, used: number, limit: number) {
    const userMessage = subscription.isPro
      ? "You've hit your Habi token limit for this billing period. It resets when the period rolls over."
      : "You've used your free Habi tokens for this month. Upgrade to Pro for 500k tokens a month, or 3 million on the yearly plan.";
    super(userMessage);
    this.name = 'AssistantTokenLimitError';
    this.subscription = subscription;
    this.used = used;
    this.limit = limit;
  }
}

export function proPlanKind(productId?: string): 'monthly' | 'yearly' {
  const id = (productId || '').toLowerCase();
  if (id.includes('year') || id.includes('annual')) return 'yearly';
  return 'monthly';
}

export function tokenLimitFor(subscription: AssistantSubscription): number {
  if (!subscription.isPro) return TOKEN_LIMIT_FREE;
  return proPlanKind(subscription.productId) === 'yearly'
    ? TOKEN_LIMIT_PRO_YEARLY
    : TOKEN_LIMIT_PRO_MONTHLY;
}

function periodKey(subscription: AssistantSubscription): string {
  const now = new Date();
  if (subscription.isPro && proPlanKind(subscription.productId) === 'yearly') {
    return `y${now.getFullYear()}`;
  }
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}`;
}

type UsageRecord = { period: string; used: number };

async function loadUsage(): Promise<UsageRecord> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return { period: '', used: 0 };
    const parsed = JSON.parse(raw) as UsageRecord;
    if (typeof parsed.used !== 'number' || typeof parsed.period !== 'string') {
      return { period: '', used: 0 };
    }
    return parsed;
  } catch {
    return { period: '', used: 0 };
  }
}

async function saveUsage(record: UsageRecord): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(record));
}

export async function getTokenUsage(
  subscription: AssistantSubscription,
): Promise<{ used: number; limit: number; remaining: number; period: string }> {
  const limit = tokenLimitFor(subscription);
  const period = periodKey(subscription);
  const record = await loadUsage();
  const used = record.period === period ? record.used : 0;
  return { used, limit, remaining: Math.max(0, limit - used), period };
}

const PREFLIGHT_ESTIMATE = 1_200;

export async function assertWithinTokenBudget(subscription: AssistantSubscription): Promise<void> {
  const { remaining, used, limit } = await getTokenUsage(subscription);
  if (remaining < PREFLIGHT_ESTIMATE) {
    throw new AssistantTokenLimitError(subscription, used, limit);
  }
}

export function tokensFromGeminiResponse(json: unknown): number {
  const meta = (json as { usageMetadata?: Record<string, number> } | undefined)?.usageMetadata;
  if (!meta) return 0;
  if (typeof meta.totalTokenCount === 'number' && meta.totalTokenCount > 0) {
    return meta.totalTokenCount;
  }
  const prompt = meta.promptTokenCount ?? 0;
  const candidates = meta.candidatesTokenCount ?? 0;
  const sum = prompt + candidates;
  return sum > 0 ? sum : 0;
}

export async function recordGeminiTokenUsage(
  subscription: AssistantSubscription,
  json: unknown,
): Promise<void> {
  const tokens = tokensFromGeminiResponse(json);
  if (tokens <= 0) return;
  await addTokenUsage(subscription, tokens);
}

export async function addTokenUsage(
  subscription: AssistantSubscription,
  tokens: number,
): Promise<void> {
  if (tokens <= 0) return;
  const period = periodKey(subscription);
  const record = await loadUsage();
  const used = (record.period === period ? record.used : 0) + tokens;
  await saveUsage({ period, used });
}

export function coachFeatureLabel(plan: 'free' | 'monthly' | 'yearly'): string {
  if (plan === 'free') return 'Habi voice & chat · 50k tokens / month';
  if (plan === 'yearly') return 'Habi coach premium · 3M tokens / year';
  return 'Habi coach premium · 500k tokens / month';
}