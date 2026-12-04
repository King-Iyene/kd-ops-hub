// Token-free helpers for the owner and the agents: fuzzy matching, "Needs you" ordering with a reason, stale and stuck detection, a notes-budget
// warning, and a one-line "today" per agent. Plain rules on rows the app already has: no model calls, no network, no writes. Pure, so it is tested.
import type { CrewNote, CrewProposal, CrewRun } from '../crewDb';

const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(iso);

// ── Fuzzy match ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Score of `query` against `text` (0 = no match). The query letters must appear in order; a plain substring, a word start and runs of letters score higher. */
export function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase().replace(/\s+/g, '');
  const t = text.toLowerCase();
  if (!q) return 0;
  const at = t.indexOf(q);
  if (at >= 0) return 100 + q.length * 2 - Math.min(at, 40) + (at === 0 || /\W/.test(t[at - 1]) ? 20 : 0);
  let ti = 0, score = 0, run = 0;
  for (const c of q) {
    const f = t.indexOf(c, ti);
    if (f < 0) return 0;
    run = f === ti ? run + 1 : 0;
    score += 1 + run * 2 + (f === 0 || /\W/.test(t[f - 1]) ? 4 : 0) - Math.min(f - ti, 6) * 0.2;
    ti = f + 1;
  }
  return Math.max(score, 1);
}
export function fuzzyRank<T>(query: string, items: T[], text: (t: T) => string, limit = 8): T[] {
  return items.map((it) => ({ it, s: fuzzyScore(query, text(it)) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.it);
}

// ── Needs you: why this one is first ─────────────────────────────────────────────────────────────────────────────────────────────────────
export interface NeedInput { id: string; at: string; risk?: 'low' | 'medium' | 'high'; text: string; /** an agent is blocked until the owner answers */ blocksAgent?: boolean; waitingAgents?: number }
export interface NeedRanked extends NeedInput { score: number; reason: string }
const MONEY = /(?:[$£€]\s?\d|\b\d[\d,.]*\s?(?:k|usd|gbp|eur|dollars|pounds)\b|\bpay(?:ment|ing)?\b|\brefund\b|\binvoice\b|\bbudget\b)/i;
export const mentionsMoney = (t: string) => MONEY.test(t);

/** Highest score first. The reason is the strongest single rule that applied, shown to the owner as a chip. */
export function rankNeeds(items: NeedInput[], now: number): NeedRanked[] {
  return items.map((i) => {
    const days = Math.max(0, (now - ms(i.at)) / DAY);
    const rules: [number, string][] = [];
    if (i.blocksAgent) rules.push([50, i.waitingAgents && i.waitingAgents > 1 ? `${i.waitingAgents} agents waiting` : 'blocks an agent']);
    if (i.risk === 'high') rules.push([35, 'high risk']);
    if (mentionsMoney(i.text)) rules.push([30, 'money involved']);
    if (days >= 2) rules.push([Math.min(days * 4, 45), `waiting ${Math.floor(days)} days`]);
    if (i.risk === 'medium') rules.push([12, 'medium risk']);
    rules.sort((a, b) => b[0] - a[0]);
    return { ...i, score: rules.reduce((s, r) => s + r[0], 0), reason: rules[0]?.[1] ?? 'new' };
  }).sort((a, b) => b.score - a.score || ms(a.at) - ms(b.at));
}

// ── Stale and stuck ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const STALE_PROPOSAL_DAYS = 3;
export const FAILED_RUNS_STUCK = 3;
export interface StaleFlag { id: string; kind: 'stale_proposal'; text: string }

export function staleProposals(proposals: Pick<CrewProposal, 'id' | 'status' | 'created_at' | 'summary'>[], now: number, days = STALE_PROPOSAL_DAYS): StaleFlag[] {
  return proposals.filter((p) => p.status === 'pending' && now - ms(p.created_at) > days * DAY)
    .map((p) => ({ id: p.id, kind: 'stale_proposal' as const, text: `Waiting ${Math.floor((now - ms(p.created_at)) / DAY)} days: ${p.summary}` }));
}
/** An agent whose last N finished runs all failed is stuck, not just unlucky. */
export function failingAgents(runs: Pick<CrewRun, 'agent_id' | 'started_at' | 'ok' | 'finished_at'>[], n = FAILED_RUNS_STUCK): { agentId: string; failures: number }[] {
  const by = new Map<string, typeof runs>();
  for (const r of runs) if (r.finished_at && r.ok !== null) (by.get(r.agent_id) ?? by.set(r.agent_id, []).get(r.agent_id)!).push(r);
  const out: { agentId: string; failures: number }[] = [];
  for (const [agentId, list] of by) {
    list.sort((a, b) => ms(b.started_at) - ms(a.started_at));
    let k = 0;
    while (k < list.length && list[k].ok === false) k++;
    if (k >= n) out.push({ agentId, failures: k });
  }
  return out;
}

// ── Notes budget: which lessons to retire first ──────────────────────────────────────────────────────────────────────────────────────────
export const NOTES_BUDGET_CHARS = 8000;
export interface NotesBudget { used: number; budget: number; pct: number; level: 'ok' | 'near' | 'full'; retireFirst: CrewNote[] }
/** Active notes only. Near at 80%, full at 100%. Lessons go before facts and open promises, then lowest confidence, then oldest. */
export function notesBudget(notes: CrewNote[], budget = NOTES_BUDGET_CHARS): NotesBudget {
  const active = notes.filter((n) => n.status === 'active');
  const used = active.reduce((s, n) => s + n.body.length, 0);
  const pct = Math.round((used / budget) * 100);
  const keep = (n: CrewNote) => (n.kind === 'fact' ? 1 : 0) + (/^\s*OPEN ITEM:/i.test(n.body) ? 1 : 0);
  const retireFirst = pct >= 80 ? [...active].sort((a, b) => keep(a) - keep(b) || a.confidence - b.confidence || ms(a.created_at) - ms(b.created_at)).slice(0, 5) : [];
  return { used, budget, pct, level: pct >= 100 ? 'full' : pct >= 80 ? 'near' : 'ok', retireFirst };
}

// ── "Today" in one line per agent, from data ─────────────────────────────────────────────────────────────────────────────────────────────
export function todayLine(a: { id: string; name: string; status: string }, runs: Pick<CrewRun, 'agent_id' | 'started_at' | 'ok' | 'summary'>[], waiting: number, now: number): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const mine = runs.filter((r) => r.agent_id === a.id && ms(r.started_at) >= start.getTime());
  const ok = mine.filter((r) => r.ok === true).length, bad = mine.filter((r) => r.ok === false).length;
  const parts = [mine.length ? `${ok} run${ok === 1 ? '' : 's'} done${bad ? `, ${bad} failed` : ''}` : 'no runs yet'];
  if (waiting) parts.push(`${waiting} waiting on you`);
  if (a.status === 'offline') parts.push('offline');
  return parts.join(' · ');
}
