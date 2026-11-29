// Token usage of the agents: the pure aggregation behind the Usage view and the little chips on the agent cards. No React, no network.
// The rows are what the database function crew_usage_summary returns: one row per day and agent, days already cut in the viewer's time zone.

export interface UsageRow {
  day: string;                 // YYYY-MM-DD
  agent_id: string;
  runs: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  /** null when none of that day's runs reported a cost */
  cost_usd: number | null;
}

export interface Totals {
  runs: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** input + output: the tokens the model read fresh and wrote. Cached tokens are counted apart (they are cheap and large). */
  tokens: number;
  /** the API-equivalent cost of the runs that reported one; null when none did */
  cost: number | null;
}

const num = (v: unknown): number => { const n = typeof v === 'string' ? Number(v) : (v as number); return typeof n === 'number' && Number.isFinite(n) ? n : 0; };

/** Rows from the database (bigint and numeric can arrive as text) into plain numbers. Rows without a day or an agent are dropped. */
export function normalizeRows(raw: unknown): UsageRow[] {
  if (!Array.isArray(raw)) return [];
  const out: UsageRow[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    if (!r || typeof r.day !== 'string' || typeof r.agent_id !== 'string') continue;
    out.push({
      day: r.day.slice(0, 10), agent_id: r.agent_id, runs: num(r.runs), input_tokens: num(r.input_tokens), output_tokens: num(r.output_tokens),
      cache_read_tokens: num(r.cache_read_tokens), cache_write_tokens: num(r.cache_write_tokens), cost_usd: r.cost_usd === null || r.cost_usd === undefined ? null : num(r.cost_usd),
    });
  }
  return out;
}

// ── Days ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0');
/** The calendar day of a moment in the viewer's own time zone, as YYYY-MM-DD. */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const utc = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const keyOf = (t: number) => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const addDays = (key: string, n: number): string => keyOf(utc(key) + n * 86_400_000);
/** The Monday of the week a day belongs to (weeks run Monday to Sunday). */
export const weekStart = (key: string): string => { const dow = new Date(utc(key)).getUTCDay(); return addDays(key, -((dow + 6) % 7)); };
export const monthStart = (key: string): string => `${key.slice(0, 7)}-01`;
export const SHORT_DAY = (key: string): string => new Date(utc(key)).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
export const LONG_DAY = (key: string): string => new Date(utc(key)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

// ── Totals ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const emptyTotals = (): Totals => ({ runs: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, tokens: 0, cost: null });

export function sum(rows: readonly UsageRow[]): Totals {
  const t = emptyTotals();
  for (const r of rows) {
    t.runs += r.runs; t.input += r.input_tokens; t.output += r.output_tokens; t.cacheRead += r.cache_read_tokens; t.cacheWrite += r.cache_write_tokens;
    if (r.cost_usd !== null) t.cost = (t.cost ?? 0) + r.cost_usd;
  }
  t.tokens = t.input + t.output;
  return t;
}

/** Totals for the days from..to inclusive, optionally for one agent. */
export function totalsBetween(rows: readonly UsageRow[], from: string, to: string, agentId?: string): Totals {
  return sum(rows.filter((r) => r.day >= from && r.day <= to && (!agentId || r.agent_id === agentId)));
}

/** Today, this week (Monday to now) and this month: what the owner has spent so far. `today` is the viewer's current day key. */
export function periodTotals(rows: readonly UsageRow[], today: string): { today: Totals; week: Totals; month: Totals } {
  return {
    today: totalsBetween(rows, today, today),
    week: totalsBetween(rows, weekStart(today), today),
    month: totalsBetween(rows, monthStart(today), today),
  };
}

export interface AgentUsage { agentId: string; totals: Totals }
/** One line per agent over a period, most tokens first (ties by runs, then by id so the order never jumps about). */
export function perAgent(rows: readonly UsageRow[], from: string, to: string): AgentUsage[] {
  const ids = [...new Set(rows.filter((r) => r.day >= from && r.day <= to).map((r) => r.agent_id))];
  return ids
    .map((agentId) => ({ agentId, totals: totalsBetween(rows, from, to, agentId) }))
    .sort((a, b) => b.totals.tokens - a.totals.tokens || b.totals.runs - a.totals.runs || a.agentId.localeCompare(b.agentId));
}

export interface DayBar { day: string; tokens: number; runs: number; cost: number | null; byAgent: { agentId: string; tokens: number }[] }
/** The last `days` days ending today, oldest first, each split by agent (biggest agent at the bottom of the stack). Days with no runs are zero, not missing. */
export function dailySeries(rows: readonly UsageRow[], today: string, days = 14): DayBar[] {
  const out: DayBar[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const mine = rows.filter((r) => r.day === day);
    const t = sum(mine);
    out.push({ day, tokens: t.tokens, runs: t.runs, cost: t.cost, byAgent: mine.map((r) => ({ agentId: r.agent_id, tokens: r.input_tokens + r.output_tokens })).filter((x) => x.tokens > 0).sort((a, b) => b.tokens - a.tokens || a.agentId.localeCompare(b.agentId)) });
  }
  return out;
}

export interface WeekBar { start: string; end: string; totals: Totals; /** change in tokens against the week before, as a fraction (0.25 = 25% more); null when there is nothing to compare */ change: number | null; /** the week is not over: it is compared with a full week before it */ partial: boolean }
/** The last `weeks` weeks (Monday to Sunday), this one first. The current week is partial: say so rather than call it a drop. */
export function weeklySeries(rows: readonly UsageRow[], today: string, weeks = 4): WeekBar[] {
  const thisWeek = weekStart(today);
  const bars: WeekBar[] = [];
  for (let i = 0; i < weeks; i++) {
    const start = addDays(thisWeek, -7 * i);
    const end = addDays(start, 6);
    bars.push({ start, end, totals: totalsBetween(rows, start, end), change: null, partial: i === 0 });
  }
  return bars.map((b, i) => {
    const prev = bars[i + 1];
    return { ...b, change: prev && prev.totals.tokens > 0 ? (b.totals.tokens - prev.totals.tokens) / prev.totals.tokens : null };
  });
}

/** The chip on an agent's card and drawer: tokens today and over the last 7 days (today included). */
export function agentChip(rows: readonly UsageRow[], agentId: string, today: string): { today: Totals; week: Totals } {
  return { today: totalsBetween(rows, today, today, agentId), week: totalsBetween(rows, addDays(today, -6), today, agentId) };
}

// ── Words ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 950 -> "950", 12,340 -> "12.3k", 4,560,000 -> "4.56M". Always the same width of thought, never a long string of digits. */
export function fmtTokens(n: number): string {
  const v = Math.max(0, Math.round(n));
  if (v < 1000) return String(v);
  if (v < 10_000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (v < 1_000_000) return `${Math.round(v / 1000)}k`;
  if (v < 10_000_000) return `${(v / 1_000_000).toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}M`;
  return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

/** "$0.42", "$12.30", or "n/a" when no run reported a cost. */
export function fmtCost(c: number | null): string {
  if (c === null) return 'n/a';
  return c > 0 && c < 0.01 ? '<$0.01' : `$${c.toFixed(2)}`;
}

/** "+25%", "-10%", "about the same", or "" when there is nothing to compare. */
export function fmtChange(change: number | null): string {
  if (change === null) return '';
  const pct = Math.round(change * 100);
  return pct === 0 ? 'about the same' : `${pct > 0 ? '+' : ''}${pct}%`;
}

/** True when any run in the rows reported a cost (so the cost columns mean something). */
export const hasCost = (rows: readonly UsageRow[]): boolean => rows.some((r) => r.cost_usd !== null);
