// One composed view of everything that waits on the owner, shared by Today, Decisions, the command bar and the quick inbox, so they can never disagree.
import { useMemo } from 'react';
import type { CrewAgent, CrewMessage, CrewProposal } from '../crewDb';
import { useCrewAgents, useCrewInbox, useCrewOrders, useCrewProposals } from '../useCrew';
import { useCrewAllAgents } from './hooks';
import { buildDecisions, challengeState, isQuestion, questionState, retiredMail, successorOf, type ChallengeState, type DecisionItem, type QuestionState } from './logic';
import { useDismissed, useSnoozed } from './store';

export interface HqData {
  loading: boolean;
  error: string | null;
  /** The team now (active agents only). */
  agents: CrewAgent[];
  /** Everyone, including people who have left the team, so old messages and proposals still show a real name. */
  byId: Map<string, CrewAgent>;
  activeIds: ReadonlySet<string>;
  /** Mail from people who have left: kept out of everything that counts as waiting. */
  retired: CrewMessage[];
  /** The colleague who now handles a retired agent's work. */
  successor: (a: CrewAgent | undefined) => CrewAgent | undefined;
  messages: CrewMessage[];
  items: DecisionItem[];
  snoozedCount: number;
  proposalsWaiting: number;
  questionsOpen: number;
  ordersChallenged: number;
  /** Unread notes that are not questions: alerts, briefs, reports, reminders, challenges. They are read-and-forget, not decisions. */
  updates: CrewMessage[];
  /** Questions the owner has dealt with (answered or dismissed), newest first. */
  closedQuestions: { message: CrewMessage; state: QuestionState }[];
  stateOf: (q: CrewMessage) => QuestionState;
  /** Pending proposals the owner challenged and the agent has not answered: with the agent, not waiting for the owner. */
  withAgent: { proposal: CrewProposal; challenge: CrewMessage }[];
  challengeOf: (p: CrewProposal) => ChallengeState;
}

export function useHqData(includeSnoozed = false): HqData {
  const agentsQ = useCrewAgents();
  const allQ = useCrewAllAgents();
  const inbox = useCrewInbox(true);
  const waiting = useCrewProposals('waiting');
  const orders = useCrewOrders();
  const { dismissed } = useDismissed();
  const { snoozed } = useSnoozed();

  const agents = useMemo(() => (agentsQ.data ?? []).filter((a) => a.active), [agentsQ.data]);
  const activeIds = useMemo(() => new Set(agents.map((a) => a.id)), [agents]);
  // everyone, active first: if the wider list cannot be read, the active team still resolves
  const byId = useMemo(() => new Map<string, CrewAgent>([...(allQ.data ?? []), ...agents].map((a) => [a.id, a])), [allQ.data, agents]);
  const messages = useMemo(() => inbox.data ?? [], [inbox.data]);

  return useMemo(() => {
    const known = !agentsQ.isLoading && agents.length > 0;
    const built = buildDecisions({ activeIds: known ? activeIds : undefined, proposals: waiting.data ?? [], messages, orders: orders.data ?? [], dismissed, snoozed, now: Date.now(), includeSnoozed });
    const stateOf = (q: CrewMessage) => questionState(q, messages, dismissed);
    const qs = messages.filter(isQuestion);
    const closed = qs.map((m) => ({ message: m, state: stateOf(m) })).filter((x) => x.state.state !== 'open').sort((a, b) => b.message.created_at.localeCompare(a.message.created_at)).slice(0, 30);
    return {
      loading: agentsQ.isLoading || inbox.isLoading || waiting.isLoading,
      error: (agentsQ.error ?? inbox.error ?? waiting.error ?? orders.error)?.message ?? null,
      agents, byId, activeIds, messages,
      retired: known ? retiredMail(messages, activeIds, dismissed) : [],
      successor: (a) => successorOf(a, byId) as CrewAgent | undefined, items: built.items, snoozedCount: built.snoozedCount,
      proposalsWaiting: (waiting.data ?? []).length - built.withAgent.length,
      withAgent: built.withAgent, challengeOf: (p) => challengeState(p, messages),
      questionsOpen: qs.filter((m) => (!known || activeIds.has(m.from_agent!)) && stateOf(m).state === 'open').length,
      ordersChallenged: (orders.data ?? []).filter((o) => o.status === 'challenged').length,
      updates: messages.filter((m) => m.to_owner && m.from_agent && !m.read_at && m.kind !== 'question' && (!known || activeIds.has(m.from_agent))),
      closedQuestions: closed, stateOf,
    };
  }, [agents, activeIds, byId, messages, waiting.data, waiting.isLoading, waiting.error, orders.data, orders.error, dismissed, snoozed, includeSnoozed, agentsQ.isLoading, agentsQ.error, inbox.isLoading, inbox.error]);
}

/** What the badge on the Command Center button counts: decisions, open questions and unread updates. A question read by the old inbox still counts. */
export function useHqAttention(enabled: boolean) {
  const inbox = useCrewInbox(enabled);
  const waiting = useCrewProposals('waiting');
  const team = useCrewAgents();
  const { dismissed } = useDismissed();
  return useMemo(() => {
    const msgs = inbox.data ?? [];
    const active = new Set((team.data ?? []).filter((a) => a.active).map((a) => a.id));
    const current = (m: CrewMessage) => active.size === 0 || (m.from_agent !== null && active.has(m.from_agent));   // people who have left do not count as waiting
    const open = msgs.filter((m) => isQuestion(m) && current(m) && questionState(m, msgs, dismissed).state === 'open').length;
    const updates = msgs.filter((m) => m.to_owner && m.from_agent && !m.read_at && m.kind !== 'question' && current(m)).length;
    const decisions = (waiting.data ?? []).filter((p) => challengeState(p, msgs).state !== 'with_agent').length;   // a challenged one is with the agent
    return { questions: open, updates, decisions, total: open + updates + decisions };
  }, [inbox.data, waiting.data, team.data, dismissed]);
}
