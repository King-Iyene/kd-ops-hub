// The daily limit on token use: the pure rules behind the "Daily limit" card and the banner. No React, no network.
// The database enforces the limit (the wake trigger crew_wake_limits); these helpers only describe it in plain words, so they mirror its thresholds:
// 100% of the budget stops anything that starts on its own; the owner's own messages still go through until 125%.

export interface LimitsStatus {
  daily_token_budget: number;
  warn_percent: number;
  per_agent_daily_runs: number;
  enabled: boolean;
  timezone: string;
  day_start: string;
  tokens_today: number;
  agents: { agent_id: string; runs_today: number; run_limit: number }[];
}

export interface LimitHit { id: string; agent_id: string; reason: 'agent_runs' | 'budget' | 'budget_hard'; source: string; detail: string; at: string }

/** off: limits are switched off. ok / warning (past the warning level) / reached (100%: agents stop starting on their own) / over (125%: your messages wait too). */
export type LimitState = 'off' | 'ok' | 'warning' | 'reached' | 'over';

export const OVER_PERCENT = 125;
const n = (v: unknown): number => { const x = typeof v === 'string' ? Number(v) : (v as number); return typeof x === 'number' && Number.isFinite(x) ? x : 0; };

/** The status as the database function returns it (numbers can arrive as text), or null when it is not a status. */
export function normalizeStatus(raw: unknown): LimitsStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.daily_token_budget === undefined) return null;
  const agents = Array.isArray(r.agents) ? (r.agents as Record<string, unknown>[]).filter((a) => typeof a?.agent_id === 'string').map((a) => ({ agent_id: a.agent_id as string, runs_today: n(a.runs_today), run_limit: n(a.run_limit) })) : [];
  return {
    daily_token_budget: Math.max(1, n(r.daily_token_budget)), warn_percent: n(r.warn_percent) || 80, per_agent_daily_runs: n(r.per_agent_daily_runs) || 12, enabled: r.enabled !== false,
    timezone: typeof r.timezone === 'string' ? r.timezone : 'UTC', day_start: typeof r.day_start === 'string' ? r.day_start : '', tokens_today: Math.max(0, n(r.tokens_today)), agents,
  };
}

/** Today's tokens as a percentage of the budget (not capped: 130 means 130%). */
export const percentUsed = (tokens: number, budget: number): number => (budget > 0 ? (tokens / budget) * 100 : 0);

export function limitState(s: Pick<LimitsStatus, 'tokens_today' | 'daily_token_budget' | 'warn_percent' | 'enabled'>): LimitState {
  if (!s.enabled) return 'off';
  const used = s.tokens_today * 100, budget = s.daily_token_budget;   // integers, so 100% and 125% are exact
  if (used >= budget * OVER_PERCENT) return 'over';
  if (used >= budget * 100) return 'reached';
  if (used >= budget * s.warn_percent) return 'warning';
  return 'ok';
}

/** One plain sentence about what is happening now. */
export function limitWords(state: LimitState, s: Pick<LimitsStatus, 'warn_percent'>): string {
  switch (state) {
    case 'off': return 'Limits are off: nothing is held back, however much is used.';
    case 'ok': return `Under the limit. At ${s.warn_percent}% you will see a warning.`;
    case 'warning': return `Past ${s.warn_percent}% of today's budget. Nothing is held back yet.`;
    case 'reached': return 'The budget is used up. Agents will not start new work on their own until midnight; your own messages still go through until 125%.';
    default: return 'Over 125% of the budget. Everything waits until midnight, including your own messages.';
  }
}

/** Banner text for the shell, or null when there is nothing to say. */
export function bannerWords(state: LimitState, percent: number): { tone: 'warn' | 'risk'; text: string } | null {
  const p = Math.round(percent);
  if (state === 'warning') return { tone: 'warn', text: `Token budget at ${p}% for today. Nothing is held back yet.` };
  if (state === 'reached') return { tone: 'risk', text: `Daily token budget reached (${p}%). Agents will not start new work on their own until midnight; your messages still go through.` };
  if (state === 'over') return { tone: 'risk', text: `Over 125% of the daily token budget (${p}%). Everything waits until midnight, including your messages.` };
  return null;
}

export const STATE_TONE: Record<LimitState, 'neutral' | 'ok' | 'warn' | 'risk'> = { off: 'neutral', ok: 'ok', warning: 'warn', reached: 'risk', over: 'risk' };
export const STATE_LABEL: Record<LimitState, string> = { off: 'Off', ok: 'Under the limit', warning: 'Warning', reached: 'Limit reached', over: 'Over 125%' };

/** An agent's runs today against its cap: how close it is. */
export function runsState(runs: number, limit: number): 'ok' | 'near' | 'full' {
  if (limit <= 0 || runs >= limit) return 'full';
  return runs * 100 >= limit * 80 ? 'near' : 'ok';
}

/** "4" or "4.5" million tokens as typed by the owner, into tokens; null when it is not a sensible number (the database allows 10,000 to 1,000,000,000,000). */
export function budgetFromMillions(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  const tokens = Math.round(Number(t) * 1_000_000);
  return tokens >= 10_000 && tokens <= 1_000_000_000_000 ? tokens : null;
}
export const toMillions = (tokens: number): string => String(Math.round((tokens / 1_000_000) * 1000) / 1000);

/** Runs per agent per day as typed; null when it is not a whole number from 1 to 1000. */
export function runsFromText(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const v = Number(t);
  return v >= 1 && v <= 1000 ? v : null;
}

export const HIT_WORDS: Record<LimitHit['reason'], string> = {
  agent_runs: 'Already started its runs for today',
  budget: 'Held back: the daily budget is used up',
  budget_hard: 'Held back: over 125% of the daily budget',
};

/** What an agent's daily run limit really is today: the database's own per-agent number (default for everyone, higher for the CFO), not the old per-agent setting. */
export interface AgentLimitView {
  /** limit: a cap applies; off: limits are switched off; unknown: the status could not be read. */
  kind: 'limit' | 'off' | 'unknown';
  runs: number;
  limit: number | null;
  state: 'ok' | 'near' | 'full';
  /** "Runs today 3 of 12", or the plain fallback. */
  headline: string;
  /** "Daily limit not reached" / "Held back: daily limit reached". */
  line: string;
}

export function agentLimitView(status: LimitsStatus | null, agentId: string, privateMax: number | null = null): AgentLimitView {
  if (!status) {
    // the live status cannot be read: say only what is known, never "No run limit"
    return { kind: 'unknown', runs: 0, limit: privateMax, state: 'ok', headline: privateMax === null ? 'Run limit unknown' : `Up to ${privateMax} runs a day`, line: 'The live count could not be read' };
  }
  const mine = status.agents.find((a) => a.agent_id === agentId);
  const runs = mine?.runs_today ?? 0;
  if (!status.enabled) return { kind: 'off', runs, limit: null, state: 'ok', headline: `Runs today ${runs}`, line: 'Limits are off: nothing is held back' };
  const limit = mine && mine.run_limit > 0 ? mine.run_limit : status.per_agent_daily_runs;
  const state = runsState(runs, limit);
  return { kind: 'limit', runs, limit, state, headline: `Runs today ${runs} of ${limit}`, line: state === 'full' ? 'Held back: daily limit reached' : 'Daily limit not reached' };
}
