// Notes check: finds notes that repeat each other, may contradict each other, are old facts nobody refreshed, or are promises ("OPEN ITEM:") nobody cleared.
// It only SUGGESTS: the owner decides what to retire. Pure (rows in, issues out), so it can be tested.
import type { CrewNote } from '../crewDb';

export type IssueType = 'duplicate' | 'contradiction' | 'stale' | 'open_item';
export interface NoteIssue { type: IssueType; agentId: string; notes: CrewNote[]; reason: string; /** the note to retire if the owner agrees */ suggestRetire: string }

const STOP = new Set(['that', 'this', 'with', 'from', 'have', 'will', 'your', 'they', 'them', 'then', 'than', 'when', 'what', 'which', 'were', 'been', 'into', 'also', 'only', 'each', 'about', 'should', 'would', 'could', 'there', 'their', 'because']);
const NEG = /\b(never|do not|don't|dont|stop|must not|should not|no longer|not)\b/i;
const POS = /\b(always|must|should|do|every)\b/i;
const NEG_WORDS = new Set(['never', 'not', 'dont', "don't", 'stop', 'must', 'should', 'always', 'every', 'longer']);

export function tokens(body: string): Set<string> {
  const out = new Set<string>();
  for (const w of String(body ?? '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/)) if (w.length >= 4 && !STOP.has(w)) out.add(w);
  return out;
}
const stripPolarity = (t: Set<string>) => new Set([...t].filter((w) => !NEG_WORDS.has(w)));
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
const OPEN = /^\s*OPEN ITEM:/i;
const DAY = 86_400_000;
const older = (a: CrewNote, b: CrewNote) => (a.created_at <= b.created_at ? a : b);

export const STALE_FACT_DAYS = 120;
export const OPEN_ITEM_DAYS = 7;

export function checkNotes(notes: CrewNote[], now = Date.now()): NoteIssue[] {
  const issues: NoteIssue[] = [];
  const byAgent = new Map<string, CrewNote[]>();
  for (const n of notes) { if (n.status !== 'active') continue; (byAgent.get(n.agent_id) ?? byAgent.set(n.agent_id, []).get(n.agent_id)!).push(n); }
  for (const [agentId, list] of byAgent) {
    const tk = list.map((n) => tokens(n.body));
    const flagged = new Set<string>();   // a note appears once as a duplicate/contradiction, never twice
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (tk[i].size < 4 || tk[j].size < 4) continue;
        const a = list[i], b = list[j];
        if (OPEN.test(a.body) || OPEN.test(b.body)) continue;   // promises are checked on their own below
        const sim = jaccard(tk[i], tk[j]);
        const simCore = jaccard(stripPolarity(tk[i]), stripPolarity(tk[j]));
        const opposite = (NEG.test(a.body) && !NEG.test(b.body) && POS.test(b.body)) || (NEG.test(b.body) && !NEG.test(a.body) && POS.test(a.body));
        if (simCore >= 0.5 && opposite) { issues.push({ type: 'contradiction', agentId, notes: [a, b], reason: 'About the same thing but one says do it and the other says do not. The newer one is probably right.', suggestRetire: older(a, b).id }); flagged.add(a.id).add(b.id); continue; }
        if (sim >= 0.7) { issues.push({ type: 'duplicate', agentId, notes: [a, b], reason: `Say almost the same thing (${Math.round(sim * 100)}% alike).`, suggestRetire: older(a, b).id }); flagged.add(a.id).add(b.id); }
      }
    }
    for (const n of list) {
      const age = (now - Date.parse(n.created_at)) / DAY;
      if (OPEN.test(n.body) && age >= OPEN_ITEM_DAYS) { issues.push({ type: 'open_item', agentId, notes: [n], reason: `A promise written down ${Math.floor(age)} days ago and never cleared.`, suggestRetire: n.id }); continue; }
      if (!flagged.has(n.id) && n.kind === 'fact' && age >= STALE_FACT_DAYS) issues.push({ type: 'stale', agentId, notes: [n], reason: `A fact written ${Math.floor(age)} days ago. Is it still true?`, suggestRetire: n.id });
    }
  }
  const rank: Record<IssueType, number> = { contradiction: 0, duplicate: 1, open_item: 2, stale: 3 };
  return issues.sort((x, y) => rank[x.type] - rank[y.type]);
}
