// The flow of a request: who handed to whom. Starts from one message (usually the owner's) and follows the chain through agent-to-agent
// messages and wakes that an engaged agent requested, in the minutes after it. Pure: no React, no network, so it can be tested on its own.
//
//   owner -> Hale (asked)  ->  Hale -> Margaret (asked)  ->  Margaret -> Charles (asked)  ->  Charles -> Hale (answered)  ->  Hale -> owner (answered)
//
// An agent joins the chain when the request reaches it (a message or a wake aimed at it). From then on what it sends or wakes counts, until a quiet
// gap: that keeps one request's trail apart from unrelated chatter that happens to be close in time.
import type { CrewMessage } from '../crewDb';

export const OWNER = 'owner';
const MIN = 60_000;
const ms = (iso: string) => Date.parse(iso);

export type FlowMessage = Pick<CrewMessage, 'id' | 'from_agent' | 'to_agent' | 'to_owner' | 'kind' | 'body' | 'created_at'> & { meeting_id?: string | null; viewer_chat?: boolean };
export interface FlowWake { id: string; agent_id: string; reason: string; source: 'owner' | 'agent' | 'event'; requested_by_agent: string | null; depth: number; created_at: string; status: 'pending' | 'fired' | 'failed' | 'skipped' }

export type StepKind = 'asked' | 'answered' | 'handed' | 'woken';
/** What happened to the wake that came with a step: waiting in the queue, the agent started, it failed, or it was dropped (paused agent, duplicate). */
export type WakeState = 'queued' | 'picked_up' | 'failed' | 'skipped';

export interface FlowStep {
  id: string;
  /** an agent id, or 'owner' */
  from: string;
  /** an agent id, 'owner', or 'team' for a message with no one named */
  to: string;
  kind: StepKind;
  /** the message kind (message, reply, report, question...); empty for a bare wake */
  messageKind: string;
  text: string;
  at: string;
  wake?: WakeState;
  /** for an 'asked' step: the one asked has since answered the asker */
  answered?: boolean;
}

export interface Flow {
  rootId: string;
  steps: FlowStep[];
  /** the ids that took part, in the order they first appear */
  participants: string[];
  /** the chain ended with something said to the owner */
  reachedOwner: boolean;
  /** the last step is still waiting: its wake is queued, or it asked and nobody has answered yet */
  waiting: boolean;
}

export interface FlowOptions {
  /** a quiet gap longer than this ends the chain (default 20 minutes) */
  gapMs?: number;
  /** nothing later than this after the first message belongs to it (default 3 hours) */
  horizonMs?: number;
  maxSteps?: number;
}

/** A one-line excerpt: markdown marks and line breaks removed, cut at a word with an ellipsis. */
export function excerpt(body: string, max = 110): string {
  const t = String(body ?? '').replace(/[`*_#>]+/g, '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.-]+$/, '')}…`;
}

const isUsable = (m: FlowMessage) => !m.meeting_id && !m.viewer_chat;
const toOf = (m: FlowMessage): string => (m.to_owner ? OWNER : m.to_agent ?? 'team');
const WAKE_STATE: Record<FlowWake['status'], WakeState> = { pending: 'queued', fired: 'picked_up', failed: 'failed', skipped: 'skipped' };
const MATCH_MS = 3 * MIN;

/** The wake that came with a message: the one asked for by the sender, aimed at the recipient, within a few minutes of it (the nearest one). */
function wakeFor(m: FlowMessage, wakes: readonly FlowWake[]): FlowWake | undefined {
  const target = toOf(m);
  if (target === OWNER || target === 'team') return undefined;
  const fromOwner = m.from_agent === null;
  let best: FlowWake | undefined;
  for (const w of wakes) {
    if (w.agent_id !== target) continue;
    if (fromOwner ? w.source !== 'owner' : w.requested_by_agent !== m.from_agent) continue;
    const d = Math.abs(ms(w.created_at) - ms(m.created_at));
    if (d > MATCH_MS) continue;
    if (!best || d < Math.abs(ms(best.created_at) - ms(m.created_at))) best = w;
  }
  return best;
}

type Ev = { at: number; order: number; msg?: FlowMessage; wake?: FlowWake };

/** The trail that starts at `root`: the message itself, then each hand-off an engaged agent made after it. */
export function buildFlow(root: FlowMessage, messages: readonly FlowMessage[], wakes: readonly FlowWake[], opts: FlowOptions = {}): Flow {
  const gap = opts.gapMs ?? 20 * MIN;
  const horizon = opts.horizonMs ?? 3 * 60 * MIN;
  const cap = opts.maxSteps ?? 14;
  const t0 = ms(root.created_at);
  const pool = messages.filter((m) => isUsable(m) && m.id !== root.id);
  const steps: FlowStep[] = [];
  const active = new Set<string>();
  const engage = (id: string) => { if (id !== OWNER && id !== 'team') active.add(id); };

  const stepOfMessage = (m: FlowMessage): FlowStep => {
    const from = m.from_agent ?? OWNER;
    const to = toOf(m);
    const earlierBack = steps.some((s) => s.from === to && s.to === from);
    const kind: StepKind = m.kind === 'reply' ? 'answered' : earlierBack && m.kind !== 'question' ? 'answered' : m.kind === 'report' || m.kind === 'brief' || m.kind === 'alert' ? 'handed' : 'asked';
    const w = wakeFor(m, wakes);
    return { id: m.id, from, to, kind, messageKind: m.kind, text: excerpt(m.body), at: m.created_at, ...(w ? { wake: WAKE_STATE[w.status] } : {}) };
  };

  const first = stepOfMessage(root);
  steps.push(first);
  engage(first.to);
  if (first.from !== OWNER) engage(first.from);

  const events: Ev[] = [
    ...pool.filter((m) => ms(m.created_at) >= t0).map((m): Ev => ({ at: ms(m.created_at), order: 0, msg: m })),
    ...wakes.filter((w) => w.requested_by_agent && ms(w.created_at) >= t0).map((w): Ev => ({ at: ms(w.created_at), order: 1, wake: w })),
  ].sort((a, b) => a.at - b.at || a.order - b.order);

  let last = t0;
  for (const ev of events) {
    if (steps.length >= cap || ev.at - t0 > horizon || ev.at - last > gap) break;
    if (ev.msg) {
      const m = ev.msg;
      if (m.from_agent === null || !active.has(m.from_agent)) continue;
      const s = stepOfMessage(m);
      steps.push(s); engage(s.to); last = ev.at;
    } else if (ev.wake) {
      const w = ev.wake;
      if (!w.requested_by_agent || !active.has(w.requested_by_agent)) continue;
      // a wake that came with a message is shown on that message: only a wake on its own is a step of its own
      const carried = pool.some((m) => m.from_agent === w.requested_by_agent && m.to_agent === w.agent_id && Math.abs(ms(m.created_at) - ev.at) <= MATCH_MS) || (root.from_agent === w.requested_by_agent && root.to_agent === w.agent_id && Math.abs(ms(root.created_at) - ev.at) <= MATCH_MS);
      if (carried) continue;
      steps.push({ id: w.id, from: w.requested_by_agent, to: w.agent_id, kind: 'woken', messageKind: '', text: excerpt(w.reason), at: w.created_at, wake: WAKE_STATE[w.status] });
      engage(w.agent_id); last = ev.at;
    }
  }

  // an asked step is answered once the one asked has said something back to the asker later on
  const out = steps.map((s, i) => (s.kind === 'asked' ? { ...s, answered: steps.slice(i + 1).some((x) => x.from === s.to && x.to === s.from) } : s));
  const lastStep = out[out.length - 1];
  const participants: string[] = [];
  for (const s of out) for (const id of [s.from, s.to]) if (!participants.includes(id)) participants.push(id);
  const waiting = lastStep.wake === 'queued' || (lastStep.kind === 'asked' && lastStep.answered === false && lastStep.to !== OWNER && lastStep.to !== 'team');
  return { rootId: root.id, steps: out, participants, reachedOwner: lastStep.to === OWNER && lastStep.from !== OWNER, waiting };
}

/** The owner's own requests to agents, newest first (not meeting lines or visitor chats): each one starts a flow. */
export function ownerRequests(messages: readonly FlowMessage[], limit = 20): FlowMessage[] {
  return messages
    .filter((m) => m.from_agent === null && !m.to_owner && !!m.to_agent && isUsable(m))
    .sort((a, b) => ms(b.created_at) - ms(a.created_at))
    .slice(0, limit);
}

/** The message a "Sent: ... is on it" receipt belongs to: the owner's message to that agent nearest to the moment of sending (within two minutes). */
export function rootForReceipt(messages: readonly FlowMessage[], agentId: string, sentAt: string): FlowMessage | undefined {
  const t = ms(sentAt);
  let best: FlowMessage | undefined;
  for (const m of messages) {
    if (m.from_agent !== null || m.to_owner || m.to_agent !== agentId || !isUsable(m)) continue;
    const d = Math.abs(ms(m.created_at) - t);
    if (d > 2 * MIN) continue;
    if (!best || d < Math.abs(ms(best.created_at) - t)) best = m;
  }
  return best;
}

/** The plain-words label of a step, for the trail and for a screen reader. */
export const STEP_WORD: Record<StepKind, string> = { asked: 'asked', answered: 'answered', handed: 'handed over to', woken: 'woke' };
export const WAKE_WORD: Record<WakeState, string> = { queued: 'waiting to start', picked_up: 'picked up', failed: 'could not start', skipped: 'not started (paused or merged)' };

/**
 * The trail an agent's message belongs to. An owner request earlier on whose chain reaches this message wins (so a question for the owner shows
 * who had to be asked to produce it); otherwise the trail simply starts at the message itself.
 */
export function flowContaining(message: FlowMessage, messages: readonly FlowMessage[], wakes: readonly FlowWake[], opts: FlowOptions = {}): Flow {
  const t = ms(message.created_at);
  const horizon = opts.horizonMs ?? 3 * 60 * MIN;
  for (const r of ownerRequests(messages, 200)) {
    const rt = ms(r.created_at);
    if (rt > t || t - rt > horizon || r.id === message.id) continue;
    const f = buildFlow(r, messages, wakes, opts);
    if (f.steps.some((s) => s.id === message.id)) return f;
  }
  return buildFlow(message, messages, wakes, opts);
}
