// Three read-only summaries, token-free, from rows the app already loads: what happened while the owner was away, how healthy each agent is (always with the
// reason), and what the tokens bought. No model calls, no network, no writes; the last-visit time lives in the browser, not the database. Pure, so it is tested.
import type { CrewRun } from '../crewDb';
import { mentionsMoney } from './insights';

const ms = (iso: string) => Date.parse(iso);
const DAY = 86_400_000;

// ── 1. Since you were away ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface AwayInput {
  lastVisit: number | null; now: number;
  runs: Pick<CrewRun, 'agent_id' | 'started_at' | 'ok' | 'summary' | 'finished_at'>[];
  /** everything waiting on the owner */
  needs: { id: string; at: string; text: string; agentId: string | null }[];
  /** schedules whose last run failed, with when */
  failedSchedules: { name: string; at: string | null }[];
}
export interface Away { show: boolean; hoursAway: number; finished: number; failed: { agentId: string; summary: string }[]; needsYou: AwayInput['needs']; money: AwayInput['needs']; failedSchedules: AwayInput['failedSchedules'] }
export const AWAY_MIN_MS = 3 * 3_600_000;

export function sinceAway(i: AwayInput): Away {
  const since = i.lastVisit ?? i.now - DAY;
  const away = i.now - since;
  const mine = i.runs.filter((r) => r.finished_at && ms(r.finished_at) > since);
  const needsYou = [...i.needs].sort((a, b) => ms(a.at) - ms(b.at));
  return {
    show: i.lastVisit !== null && away >= AWAY_MIN_MS,
    hoursAway: Math.floor(away / 3_600_000),
    finished: mine.filter((r) => r.ok === true).length,
    failed: mine.filter((r) => r.ok === false).map((r) => ({ agentId: r.agent_id, summary: r.summary })).slice(0, 5),
    needsYou,
    money: needsYou.filter((n) => mentionsMoney(n.text)),
    failedSchedules: i.failedSchedules.filter((s) => !s.at || ms(s.at) > since),
  };
}
const VISIT_KEY = 'crew-hq-last-visit';
/** The owner's last visit, kept in this browser only. Reading never writes; the screen calls markVisit once, when it is left or closed. */
export function readLastVisit(store: Pick<Storage, 'getItem'> = localStorage): number | null {
  try { const v = Number(store.getItem(VISIT_KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; }
}
export function markVisit(now = Date.now(), store: Pick<Storage, 'setItem'> = localStorage) { try { store.setItem(VISIT_KEY, String(now)); } catch { /* private mode: no digest next time */ } }

// ── 2. Agent health, with the reason ─────────────────────────────────────────────────────────────────────────────────────────────────────
export type Health = 'ok' | 'watch' | 'bad';
export interface HealthLine { agentId: string; health: Health; reason: string }
export interface HealthInput {
  agentId: string;
  runs: Pick<CrewRun, 'started_at' | 'ok' | 'summary' | 'finished_at'>[];
  /** things waiting on the owner because of this agent (their questions and proposals) */
  waiting: { at: string }[];
  /** the owner's verdicts on this agent's proposals */
  verdicts: { approved: number; rejected: number };
}
const BAD_RUN = /timed out after \d+\s*s|\bno result\b|\bno output\b/i;

export function agentHealth(i: HealthInput, now: number): HealthLine {
  const done = [...i.runs].filter((r) => r.finished_at).sort((a, b) => ms(b.started_at) - ms(a.started_at)).slice(0, 10);
  const bad = done.filter((r) => r.ok === false || BAD_RUN.test(r.summary ?? '')).length;
  const oldest = i.waiting.length ? Math.floor((now - Math.min(...i.waiting.map((w) => ms(w.at)))) / DAY) : 0;
  const decided = i.verdicts.approved + i.verdicts.rejected;
  const overrideRate = decided >= 4 ? i.verdicts.rejected / decided : 0;
  const reasons: [Health, string][] = [];
  if (done.length >= 3 && bad / done.length >= 0.5) reasons.push(['bad', `${bad} of the last ${done.length} runs failed, timed out or wrote nothing`]);
  else if (done.length >= 3 && bad >= 2) reasons.push(['watch', `${bad} of the last ${done.length} runs failed, timed out or wrote nothing`]);
  if (oldest >= 3) reasons.push(['watch', `${i.waiting.length} item${i.waiting.length === 1 ? '' : 's'} waiting on you, the oldest ${oldest} days`]);
  if (overrideRate >= 0.5) reasons.push(['bad', `you rejected ${i.verdicts.rejected} of ${decided} of its proposals`]);
  else if (overrideRate >= 0.3) reasons.push(['watch', `you rejected ${i.verdicts.rejected} of ${decided} of its proposals`]);
  if (reasons.length === 0) return { agentId: i.agentId, health: 'ok', reason: done.length ? 'Recent runs are fine and nothing is stuck.' : 'No recent runs to judge.' };
  const health: Health = reasons.some((r) => r[0] === 'bad') ? 'bad' : 'watch';
  return { agentId: i.agentId, health, reason: reasons.map((r) => r[1]).join('; ') + '.' };
}

// ── 3. What the tokens bought ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface CostRow { agentId: string; tokens: number; runs: number; outcomes: number; perOutcome: number | null; verdict: 'cheap' | 'fair' | 'costly' | 'nothing' }
/** Tokens used against finished outcomes (a to-do done, a decision carried out) in the same window. "Costly" = well above the team's typical tokens per outcome. */
export function costPerOutcome(usage: { agent_id: string; runs: number; tokens: number }[], outcomes: { agentId: string }[]): CostRow[] {
  const by = new Map<string, CostRow>();
  const row = (id: string) => by.get(id) ?? by.set(id, { agentId: id, tokens: 0, runs: 0, outcomes: 0, perOutcome: null, verdict: 'fair' }).get(id)!;
  for (const u of usage) { const r = row(u.agent_id); r.tokens += u.tokens; r.runs += u.runs; }
  for (const o of outcomes) row(o.agentId).outcomes++;
  const rows = [...by.values()].filter((r) => r.tokens > 0 || r.outcomes > 0);
  const ratios = rows.filter((r) => r.outcomes > 0).map((r) => r.tokens / r.outcomes).sort((a, b) => a - b);
  const typical = ratios.length ? ratios[ratios.length >> 1] : 0;
  for (const r of rows) {
    r.perOutcome = r.outcomes ? Math.round(r.tokens / r.outcomes) : null;
    r.verdict = r.outcomes === 0 ? (r.tokens >= 50_000 ? 'nothing' : 'fair') : typical && r.perOutcome! > typical * 2.5 ? 'costly' : typical && r.perOutcome! < typical * 0.6 ? 'cheap' : 'fair';
  }
  return rows.sort((a, b) => (b.verdict === 'nothing' ? 1e12 : 0) + b.tokens - ((a.verdict === 'nothing' ? 1e12 : 0) + a.tokens));
}
