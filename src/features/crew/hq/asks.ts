// Problems the owner actually sees, found with plain pattern matching on rows the app already has. No model calls, no network, no writes. Pure, so it is tested.
//  (a) asks that only a permission can fix, grouped so one fix clears many   (b) wasted runs per agent, with a rule-based suggestion
//  (c) a failed schedule explained in plain English                          (d) the same question asked again and again, oldest first
//  (e) hand-offs nobody picked up, and two agents doing the same work
import type { CrewRun } from '../crewDb';

const ms = (iso: string) => Date.parse(iso);
const DAY = 86_400_000;

// ── (a) Blocked by access ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ACCESS = [
  /\b(?:cannot|can't|can not|could not|couldn't|unable to|not able to|no way to|not allowed to|isn't allowed to|are not permitted to)\s+(?:write|edit|change|set|update|delete|insert|create|read|access)\b/i,
  /\bonly you can\b/i,
  /\b(?:permission|permissions|access)\s+(?:denied|is missing|missing|required|needed|is needed)\b/i,
  /\b(?:needs?|need|requires?|required|missing)\s+(?:a\s+)?(?:standing\s+)?permission\b/i,
  /\bread[- ]only\b/i,
  /\brow[- ]level security\b|\brls\b/i,
  /\bnot (?:allowed|authori[sz]ed|permitted)\b/i,
];
export const needsAccess = (text: string) => ACCESS.some((r) => r.test(text));

/** The thing that is locked, when the text says so ("write the people table"), so asks about the same thing sit together. */
export function accessTarget(text: string): string {
  const m = /\b(?:write|edit|change|set|update|delete|insert|create|read|access)\s+(?:to\s+)?(?:the\s+)?([a-z_ ]{3,24}?)\s+(?:table|sheet|source|data|screen|page)\b/i.exec(text);
  return m ? m[1].trim().toLowerCase() : 'other';
}
export interface AccessAsk { id: string; at: string; text: string; agentId: string | null }
export interface AccessGroup { target: string; items: AccessAsk[]; oldest: string }
export function accessGroups(asks: AccessAsk[]): AccessGroup[] {
  const by = new Map<string, AccessAsk[]>();
  for (const a of asks) if (needsAccess(a.text)) (by.get(accessTarget(a.text)) ?? by.set(accessTarget(a.text), []).get(accessTarget(a.text))!).push(a);
  return [...by].map(([target, items]) => ({ target, items: items.sort((x, y) => ms(x.at) - ms(y.at)), oldest: items.reduce((m, i) => (i.at < m ? i.at : m), items[0].at) }))
    .sort((a, b) => b.items.length - a.items.length || ms(a.oldest) - ms(b.oldest));
}

// ── (b) Wasted runs ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const WASTE_TIMEOUT = /timed out after \d+\s*s/i;
const WASTE_EMPTY = /\bno result\b|\bno output\b|\bempty result\b/i;
export interface WasteRow { agentId: string; timeouts: number; empty: number; total: number; wasted: number; suggestion: string }
/** Runs that ended in a timeout or with no result, per agent over the rows given. Suggests; the owner changes Model and Effort, never this code. */
export function wastedRuns(runs: Pick<CrewRun, 'agent_id' | 'ok' | 'summary'>[]): WasteRow[] {
  const by = new Map<string, WasteRow>();
  for (const r of runs) {
    const row = by.get(r.agent_id) ?? by.set(r.agent_id, { agentId: r.agent_id, timeouts: 0, empty: 0, total: 0, wasted: 0, suggestion: '' }).get(r.agent_id)!;
    row.total++;
    const s = r.summary ?? '';
    if (WASTE_TIMEOUT.test(s)) row.timeouts++;
    else if (r.ok === false && WASTE_EMPTY.test(s)) row.empty++;
  }
  return [...by.values()].map((r) => ({ ...r, wasted: r.timeouts + r.empty, suggestion: r.timeouts >= r.empty ? 'Runs hit the time limit. Give it smaller jobs, or lower Effort so it finishes inside the limit.' : 'Runs end with nothing written. Try a stronger model, or ask for one clear result per run.' }))
    .filter((r) => r.wasted >= 2).sort((a, b) => b.wasted - a.wasted);
}

// ── (c) A failed schedule, in plain English ──────────────────────────────────────────────────────────────────────────────────────────────
export interface FailureCause { cause: string; stops: string }
const CAUSES: [RegExp, FailureCause][] = [
  [/malformed array literal/i, { cause: 'A step in the job adds a name to a list the wrong way (a database typing slip), so it stops partway.', stops: 'Event wake-ups: the team is not woken for new expenses, invoices, payments and the daily stand-up.' }],
  [/permission denied|row-level security|not allowed|\brls\b/i, { cause: 'The job tried to write something it has no permission to write.', stops: 'Whatever the job writes, until the permission is given.' }],
  [/timed out|timeout|statement timeout/i, { cause: 'The job took longer than the time limit.', stops: 'That run only; the next one tries again. If it repeats, the job is too big.' }],
  [/does not exist|undefined (?:function|table)/i, { cause: 'The job refers to something that is not in the database (a missing table or function).', stops: 'The job, until the missing piece is added.' }],
  [/network|fetch failed|econn|enotfound|502|503|504/i, { cause: 'The job could not reach another service.', stops: 'That run only; it usually clears by itself.' }],
];
export function scheduleCause(message: string): FailureCause {
  for (const [re, c] of CAUSES) if (re.test(message)) return c;
  return { cause: 'The job failed and did not say why in plain words.', stops: 'That job, until it is fixed. The message below is what it reported.' };
}

// ── (d) The same question again and again ────────────────────────────────────────────────────────────────────────────────────────────────
const STOP = new Set(['that', 'this', 'with', 'from', 'have', 'will', 'your', 'they', 'them', 'then', 'than', 'when', 'what', 'which', 'were', 'been', 'into', 'also', 'only', 'each', 'about', 'should', 'would', 'could', 'there', 'their', 'because', 'please', 'need', 'want']);
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)));
export function similarity(a: string, b: string): number {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return 0;
  let n = 0;
  for (const w of x) if (y.has(w)) n++;
  return n / (x.size + y.size - n);
}
export interface Ask { id: string; at: string; text: string; agentId: string | null }
export interface AskGroup { agentId: string | null; items: Ask[]; oldest: string }
/** Questions from the same agent about the same thing (alike by their words), so one answer can clear them. Groups of two or more, oldest wait first. */
export function repeatedAsks(asks: Ask[], threshold = 0.4): AskGroup[] {
  const groups: Ask[][] = [];
  for (const a of [...asks].sort((x, y) => ms(x.at) - ms(y.at))) {
    const g = groups.find((g) => g[0].agentId === a.agentId && similarity(g[0].text, a.text) >= threshold);
    if (g) g.push(a); else groups.push([a]);
  }
  return groups.filter((g) => g.length >= 2).map((items) => ({ agentId: items[0].agentId, items, oldest: items[0].at })).sort((a, b) => ms(a.oldest) - ms(b.oldest));
}

// ── (e) Hand-off dead ends and duplicate work ────────────────────────────────────────────────────────────────────────────────────────────
export interface DeadEnd { id: string; from: string; to: string; ageDays: number; text: string }
/** A hand-off that asked for something and was never answered or picked up for `days` days. */
export function deadEnds(handoffs: { id: string; from: string; to: string; at: string; text: string; needsAnswer: boolean; answered: boolean }[], now: number, days = 2): DeadEnd[] {
  return handoffs.filter((h) => h.needsAnswer && !h.answered && now - ms(h.at) > days * DAY)
    .map((h) => ({ id: h.id, from: h.from, to: h.to, ageDays: Math.floor((now - ms(h.at)) / DAY), text: h.text })).sort((a, b) => b.ageDays - a.ageDays);
}
export interface DuplicateWork { a: { id: string; agentId: string; title: string }; b: { id: string; agentId: string; title: string }; score: number }
/** Two open items with alike titles that belong to different agents: probably the same job done twice. */
export function duplicateWork(items: { id: string; agentId: string; title: string }[], threshold = 0.6): DuplicateWork[] {
  const out: DuplicateWork[] = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    if (items[i].agentId === items[j].agentId) continue;
    const score = similarity(items[i].title, items[j].title);
    if (score >= threshold) out.push({ a: items[i], b: items[j], score });
  }
  return out.sort((x, y) => y.score - x.score);
}
