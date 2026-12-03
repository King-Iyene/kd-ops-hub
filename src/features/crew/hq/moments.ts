// Moments: the few things worth a bell. A new decision, a note for you, a change an agent made on its own, an access ask, a run that failed.
// Pure: the screen passes in what it already holds. "Unread" is anything newer than the time you last opened the bell on this browser.
import type { DecisionItem } from './logic';
import type { AutoChange } from './autoLog';
import type { AccessRequest } from './dataSheets';

export type MomentKind = 'decision' | 'note' | 'auto' | 'access' | 'failed';
export interface Moment { id: string; kind: MomentKind; text: string; at: string; view: 'decisions' | 'today' | 'work'; agentId?: string }

export const MOMENT_KIND_LABEL: Record<MomentKind, string> = { decision: 'Needs you', note: 'For you', auto: 'Changed', access: 'Access', failed: 'Failed run' };

const clip = (s: string, n = 110) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

export function buildMoments(input: {
  items: DecisionItem[];
  updates: { id: string; body: string; created_at: string; from_agent: string | null }[];
  auto: AutoChange[];
  access: AccessRequest[];
  runs: { agent_id: string; started_at: string; ok: boolean | null; summary: string | null }[];
}, limit = 30): Moment[] {
  const out: Moment[] = [];
  for (const i of input.items) {
    const text = i.kind === 'proposal' ? i.proposal.summary : i.kind === 'question' ? i.message.body : i.order.text;
    out.push({ id: `d:${i.id}`, kind: 'decision', text: clip(text), at: i.at, view: 'decisions' });
  }
  for (const u of input.updates) out.push({ id: `n:${u.id}`, kind: 'note', text: clip(u.body), at: u.created_at, view: 'today', agentId: u.from_agent ?? undefined });
  for (const c of input.auto) out.push({ id: `a:${c.id}`, kind: 'auto', text: clip(`${c.what}: ${c.summary}`), at: c.at, view: 'today', agentId: c.agentId });
  for (const r of input.access) if (r.status === 'open') out.push({ id: `x:${r.id}`, kind: 'access', text: clip(`Asks for ${r.what}`), at: r.created_at, view: 'today', agentId: r.agent_id });
  for (const r of input.runs) if (r.ok === false) out.push({ id: `f:${r.agent_id}:${r.started_at}`, kind: 'failed', text: clip(r.summary || 'A run failed'), at: r.started_at, view: 'work', agentId: r.agent_id });
  return out.filter((m) => Number.isFinite(Date.parse(m.at))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}

/** How many are newer than the time the bell was last opened. */
export const unreadCount = (list: Moment[], seenAt: number) => list.filter((m) => Date.parse(m.at) > seenAt).length;
