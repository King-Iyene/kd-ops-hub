// Why an executive walks: not at random, but because it needs the owner, or needs a colleague. Pure rules, no React and no network, so they are tested on their own.
import type { CrewMessage, CrewProposal } from '@/features/crew/crewDb';
import { challengeState, isQuestion, questionState } from '@/features/crew/hq/logic';

export interface AgentIntent {
  /** has something waiting for the owner: a decision, an open question or an unread update */
  wantsOwner: boolean;
  /** wrote to this colleague in the last 15 minutes: walks over to talk (one trip per message, `key` is that message) */
  visit?: { to: string; key: string };
}

export const VISIT_WINDOW_MS = 15 * 60_000;

export function buildIntents(i: {
  proposals: CrewProposal[];
  /** the owner's inbox (messages to him and his own) */
  inbox: CrewMessage[];
  /** messages between agents, newest first or any order */
  agentMessages: Pick<CrewMessage, 'id' | 'from_agent' | 'to_agent' | 'created_at'>[];
  dismissed: ReadonlySet<string>;
  /** agents on the team now: someone who left neither wants the owner nor gets visited */
  activeIds: ReadonlySet<string>;
  now: number;
}): Record<string, AgentIntent> {
  const out: Record<string, AgentIntent> = {};
  const get = (id: string) => (out[id] ??= { wantsOwner: false });
  for (const p of i.proposals) {
    // a challenged proposal is with the agent, not waiting for the owner
    if (p.status === 'pending' && i.activeIds.has(p.agent_id) && challengeState(p, i.inbox).state !== 'with_agent') get(p.agent_id).wantsOwner = true;
  }
  for (const m of i.inbox) {
    if (!m.to_owner || !m.from_agent || !i.activeIds.has(m.from_agent)) continue;
    const waiting = isQuestion(m) ? questionState(m, i.inbox, i.dismissed).state === 'open' : !m.read_at;
    if (waiting) get(m.from_agent).wantsOwner = true;
  }
  const newest = new Map<string, Pick<CrewMessage, 'id' | 'to_agent' | 'created_at'>>();
  for (const m of i.agentMessages) {
    if (!m.from_agent || !m.to_agent || m.from_agent === m.to_agent || !i.activeIds.has(m.from_agent) || !i.activeIds.has(m.to_agent)) continue;
    const at = Date.parse(m.created_at);
    if (i.now - at > VISIT_WINDOW_MS || at > i.now + 60_000) continue;
    const prev = newest.get(m.from_agent);
    if (!prev || at > Date.parse(prev.created_at)) newest.set(m.from_agent, m);
  }
  for (const [from, m] of newest) get(from).visit = { to: m.to_agent!, key: m.id };
  return out;
}
