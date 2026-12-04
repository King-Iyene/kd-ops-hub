// Day Replay: one day of crew work, rebuilt from what the database already holds (messages, wakes, runs, proposals, orders, meetings).
// No new recording is needed. Pure: the screen gives it rows and a way to turn an agent id into a name.
import type { CrewMeeting, CrewMessage, CrewOrder, CrewProposal } from '../crewDb';
import type { FlowWakeRow } from './queries';

export type ReplayKind = 'message' | 'wake' | 'run' | 'proposal' | 'decision' | 'order' | 'meeting';
export type ReplayTone = 'neutral' | 'ok' | 'warn' | 'risk' | 'signal';
export interface ReplayEvent { id: string; at: number; kind: ReplayKind; agentId: string | null; text: string; tone: ReplayTone }
export interface ReplayRun { id: string; agent_id: string; kind: string; started_at: string; finished_at: string | null; ok: boolean | null; summary: string }
export interface ReplayInput {
  day: string;   // YYYY-MM-DD in the viewer's own time zone
  messages: CrewMessage[]; wakes: FlowWakeRow[]; runs: ReplayRun[]; proposals: CrewProposal[]; orders: CrewOrder[]; meetings: CrewMeeting[];
  nameOf: (agentId: string | null | undefined) => string;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** The local calendar day of a moment as YYYY-MM-DD. */
export const localDay = (t: number | Date): string => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** Start (inclusive) and end (exclusive) of a local day, in ms. */
export function dayBounds(day: string): [number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
}
export function shiftDay(day: string, by: number): string { const [s] = dayBounds(day); const d = new Date(s); d.setDate(d.getDate() + by); return localDay(d); }
const excerpt = (s: string, n = 140) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

export function buildReplay(i: ReplayInput): ReplayEvent[] {
  const [from, to] = dayBounds(i.day);
  const inDay = (iso: string | null | undefined): number | null => { if (!iso) return null; const t = Date.parse(iso); return Number.isFinite(t) && t >= from && t < to ? t : null; };
  const out: ReplayEvent[] = [];
  for (const m of i.messages) {
    const at = inDay(m.created_at); if (at === null || m.meeting_id) continue;
    const who = m.from_agent ? i.nameOf(m.from_agent) : 'You';
    const dest = m.to_owner ? 'you' : m.to_agent ? i.nameOf(m.to_agent) : 'the team';
    out.push({ id: 'm' + m.id, at, kind: 'message', agentId: m.from_agent ?? m.to_agent, text: `${who} to ${dest}: ${excerpt(m.body)}`, tone: m.kind === 'alert' || m.kind === 'challenge' ? 'warn' : 'neutral' });
  }
  for (const w of i.wakes) {
    const at = inDay(w.created_at); if (at === null) continue;
    const by = w.source === 'owner' ? 'You' : w.requested_by_agent ? i.nameOf(w.requested_by_agent) : 'An event';
    out.push({ id: 'w' + w.id, at, kind: 'wake', agentId: w.agent_id, text: `${by} woke ${i.nameOf(w.agent_id)}${w.status === 'failed' ? ' (it failed)' : w.status === 'skipped' ? ' (skipped)' : ''}`, tone: w.status === 'failed' ? 'risk' : 'signal' });
  }
  for (const r of i.runs) {
    const at = inDay(r.started_at); if (at === null) continue;
    out.push({ id: 'r' + r.id, at, kind: 'run', agentId: r.agent_id, text: `${i.nameOf(r.agent_id)} ${r.ok === false ? 'had a run that failed' : 'did a run'}${r.summary ? `: ${excerpt(r.summary)}` : ''}`, tone: r.ok === false ? 'risk' : 'ok' });
  }
  for (const p of i.proposals) {
    const made = inDay(p.created_at);
    if (made !== null) out.push({ id: 'p' + p.id, at: made, kind: 'proposal', agentId: p.agent_id, text: `${i.nameOf(p.agent_id)} proposed: ${excerpt(p.summary)}`, tone: p.risk === 'high' ? 'risk' : p.risk === 'medium' ? 'warn' : 'signal' });
    const decided = inDay(p.decided_at);
    if (decided !== null) out.push({ id: 'd' + p.id, at: decided, kind: 'decision', agentId: p.agent_id, text: `${p.status === 'rejected' ? 'Rejected' : p.status === 'withdrawn' ? 'Withdrawn' : p.status === 'failed' ? 'Failed to apply' : 'Approved or applied'}: ${excerpt(p.summary)}`, tone: p.status === 'rejected' || p.status === 'failed' ? 'risk' : 'ok' });
  }
  for (const o of i.orders) {
    const at = inDay(o.created_at); if (at === null) continue;
    out.push({ id: 'o' + o.id, at, kind: 'order', agentId: o.agent_id, text: `You ordered ${i.nameOf(o.agent_id)}: ${excerpt(o.text)}`, tone: o.status === 'challenged' ? 'warn' : 'neutral' });
  }
  for (const m of i.meetings) {
    const at = inDay(m.created_at); if (at !== null) out.push({ id: 'mo' + m.id, at, kind: 'meeting', agentId: m.chair_agent, text: `Meeting opened: ${excerpt(m.topic)}`, tone: 'signal' });
    const end = inDay(m.closed_at);
    if (end !== null) out.push({ id: 'mc' + m.id, at: end, kind: 'meeting', agentId: m.chair_agent, text: `Meeting closed: ${excerpt(m.topic)}`, tone: 'ok' });
  }
  return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

/** How long each event stays on screen while playing: a whole day plays in about a minute, but never faster than 120 ms or slower than 1.5 s per event. */
export function perEventMs(n: number, total = 60_000): number { return n <= 0 ? 0 : Math.min(1500, Math.max(120, Math.round(total / n))); }
/** How many events are showing after `elapsedMs` of playing. */
export function revealed(n: number, elapsedMs: number, per: number): number { return per <= 0 ? 0 : Math.max(0, Math.min(n, Math.floor(elapsedMs / per) + 1)); }

export interface ReplayChapter { index: number; start: number; end: number; title: string }
const KIND_PLURAL: Record<ReplayKind, string> = { message: 'Messages', wake: 'Wake-ups', run: 'Runs', proposal: 'Proposals', decision: 'Decisions', order: 'Orders', meeting: 'Meetings' };
/** Splits a day into at most `max` chapters at its longest quiet gaps (never inside a burst), each named for what it mostly holds. */
export function chaptersOf(events: ReplayEvent[], max = 6): ReplayChapter[] {
  if (events.length === 0) return [];
  const gaps = events.slice(1).map((e, i) => ({ at: i + 1, gap: e.at - events[i].at })).filter((g) => g.gap >= 20 * 60_000).sort((a, b) => b.gap - a.gap).slice(0, max - 1).map((g) => g.at).sort((a, b) => a - b);
  const starts = [0, ...gaps];
  return starts.map((start, index) => {
    const end = (starts[index + 1] ?? events.length) - 1;
    const count = new Map<ReplayKind, number>();
    for (const e of events.slice(start, end + 1)) count.set(e.kind, (count.get(e.kind) ?? 0) + 1);
    const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return { index, start, end, title: KIND_PLURAL[top] };
  });
}
