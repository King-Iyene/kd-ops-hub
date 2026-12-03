import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrewAgent, CrewMessage, CrewProposal } from '../../crewDb';

const NOW = Date.now();
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();
const agent = (id: string, slug: string, name: string): CrewAgent => ({ id, slug, name, title: 'Head of ' + slug, role: slug, department: 'People', company: 'All', reports_to: null, status: 'idle', activity: '', last_seen_at: null, office_x: null, office_y: null, color: '#6366f1', active: true });
const team = [agent('a1', 'cfo', 'Hale Stone'), agent('a2', 'people_head', 'Margaret Doyle')];
const proposal = (id: string, agent_id = 'a2', minutesAgo = 120): CrewProposal => ({
  id, agent_id, action: 'advice.finance', base_id: null, table_id: null, summary: `Move payroll to the 25th (${id})`, rationale: 'Staff asked.', evidence: {}, payload: {}, risk: 'medium', status: 'pending', requires_approver: 'owner', endorsements: [],
  decision_note: null, result: {}, error: null, remind_count: 0, created_at: at(minutesAgo), decided_at: null, executed_at: null,
});
const msg = (o: Partial<CrewMessage> & { id: string }): CrewMessage => ({ thread_id: 't', from_agent: null, to_agent: null, to_owner: false, kind: 'message', body: '', ref_proposal: null, ref_order: null, created_at: at(10), read_at: null, ...o });
const challengeMsg = (p: CrewProposal, text: string, minutesAgo: number, id = 'c-' + minutesAgo) => msg({ id, from_agent: null, to_agent: p.agent_id, body: `About your proposal "${p.summary.slice(0, 80)}": ${text}`, created_at: at(minutesAgo) });
const agentWrites = (id: string, from: string, minutesAgo: number, body = 'Here is why.') => msg({ id, from_agent: from, to_owner: true, kind: 'reply', body, created_at: at(minutesAgo) });

import { buildDecisions, buildLanes, challengeState, challengeText } from '../logic';

describe('challenge state (derived from the messages)', () => {
  const p = proposal('p1');

  it('is with the agent once the owner challenged it and the agent has not written back', () => {
    const c = challengeMsg(p, 'Why the 25th?', 30);
    const s = challengeState(p, [c]);
    expect(s.state).toBe('with_agent');
    expect(challengeText(c, p.summary)).toBe('Why the 25th?');
  });

  it('comes back, with the reply, as soon as the agent writes to the owner after the challenge', () => {
    const c = challengeMsg(p, 'Why the 25th?', 30);
    const reply = agentWrites('r1', 'a2', 10, 'Because salaries are due then.');
    const s = challengeState(p, [reply, c]);
    expect(s.state).toBe('answered');
    expect(s.state === 'answered' && s.reply.body).toBe('Because salaries are due then.');
  });

  it('a message the agent wrote BEFORE the challenge is not an answer, nor is one to someone else or from someone else', () => {
    const c = challengeMsg(p, 'Why?', 30);
    const before = agentWrites('r0', 'a2', 60);
    const toAgent = msg({ id: 'x1', from_agent: 'a2', to_agent: 'a1', created_at: at(5) });   // to a colleague, not to the owner
    const other = agentWrites('x2', 'a1', 5);   // a different agent
    expect(challengeState(p, [before, toAgent, other, c]).state).toBe('with_agent');
  });

  it('two challenges: the newest counts, so a second challenge after an answer puts it with the agent again', () => {
    const first = challengeMsg(p, 'First question', 90, 'c1');
    const answer = agentWrites('r1', 'a2', 60);
    const second = challengeMsg(p, 'Second question', 20, 'c2');
    const s = challengeState(p, [first, answer, second]);
    expect(s.state).toBe('with_agent');
    expect(s.state === 'with_agent' && s.challenge.id).toBe('c2');
    expect(challengeState(p, [first, answer]).state).toBe('answered');
  });

  it('an unrelated message to the agent, a challenge for another proposal, or one from before the proposal is not a challenge', () => {
    const plain = msg({ id: 'u1', from_agent: null, to_agent: 'a2', body: 'Please send the report.', created_at: at(20) });
    const other = challengeMsg(proposal('p9'), 'Why?', 20, 'u2');   // other summary
    const old = challengeMsg(p, 'Why?', 500, 'u3');   // sent before the proposal was created (120 min ago)
    expect(challengeState(p, [plain, other, old]).state).toBe('none');
    expect(challengeState({ ...p, status: 'approved' }, [challengeMsg(p, 'Why?', 30)]).state).toBe('none');
  });

  it('keeps a challenged proposal out of the stack and the count, and lists it as with the agent', () => {
    const p2 = proposal('p2', 'a1', 100);
    const c = challengeMsg(p, 'Why?', 30);
    const built = buildDecisions({ proposals: [p, p2], messages: [c], orders: [], dismissed: new Set(), snoozed: {}, now: NOW });
    expect(built.items.map((i) => i.id)).toEqual(['p2']);
    expect(built.withAgent.map((w) => w.proposal.id)).toEqual(['p1']);
    // once the agent answers it is back in the stack
    const back = buildDecisions({ proposals: [p, p2], messages: [c, agentWrites('r', 'a2', 5)], orders: [], dismissed: new Set(), snoozed: {}, now: NOW });
    expect(back.items.map((i) => i.id).sort()).toEqual(['p1', 'p2']);
    expect(back.withAgent).toEqual([]);
  });

  it('shows on the work board under In progress, not Waiting for you', () => {
    const lanes = buildLanes({ orders: [], proposals: [p, proposal('p2', 'a1')], meetings: [], handoffs: [], ideas: [], now: NOW, withAgent: new Set(['p1']) });
    expect(lanes.progress.map((c) => c.id)).toEqual(['proposal:p1']);
    expect(lanes.progress[0].badge).toBe('Challenged: waiting for the agent');
    expect(lanes.waiting.map((c) => c.id)).toEqual(['proposal:p2']);
  });
});

// ── on screen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const state = vi.hoisted(() => ({ proposals: [] as unknown[], messages: [] as unknown[], decide: vi.fn(), say: vi.fn() }));
vi.mock('../../useCrew', () => {
  const q = (data: unknown) => ({ data, isLoading: false, error: null });
  const noServerDismissals = { server: undefined, ready: false, save: vi.fn(), restore: vi.fn() };
  return {
    useServerDismissals: () => noServerDismissals, useCrewAgents: () => q(team), useCrewInbox: () => q(state.messages), useCrewProposals: () => q(state.proposals), useCrewOrders: () => q([]),
    useDecideProposal: () => ({ mutate: state.decide, isPending: false }), useSay: () => ({ mutate: state.say, isPending: false }), useMarkRead: () => ({ mutate: vi.fn(), isPending: false }),
    useResolveOrder: () => ({ mutate: vi.fn(), isPending: false }), useGiveOrder: () => ({ mutate: vi.fn(), isPending: false }),
  };
});
vi.mock('../../components/PauseToggle', () => ({ usePausedAgents: () => ({ data: [] }), PauseToggle: () => null }));
vi.mock('../hooks', () => ({ useCrewAllAgents: () => ({ data: team }), useWakeQueue: () => ({ data: [{ id: 'w', agent_id: 'a2', status: 'pending', created_at: new Date().toISOString(), fired_at: null, error: null }] }) }));
vi.mock('@/features/office/AvatarFace', () => ({ AvatarFace: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../../components/ApprovalsTab', () => ({ ApprovalsTab: () => null }));
vi.mock('../../components/MistakeFlagsPanel', () => ({ MistakeFlagsPanel: () => null }));

import { DecisionsView } from '../DecisionsView';
import { dismissedStore, snoozeStore } from '../store';

beforeEach(() => { state.proposals = []; state.messages = []; state.decide.mockReset(); state.say.mockReset(); localStorage.clear(); dismissedStore.reset(); snoozeStore.reset(); });

describe('challenged proposals on screen', () => {
  const p = proposal('p1');

  it('leave the stack and wait in their own group, with the owner\'s words, when asked, a wake status, and Accept / Reject / Nudge', () => {
    state.proposals = [p];
    state.messages = [challengeMsg(p, 'Why the 25th?', 3)];
    render(<DecisionsView />);
    expect(screen.getByText('Nothing waiting for you')).toBeTruthy();
    expect(screen.getByText("Waiting for Margaret's answer (1)")).toBeTruthy();
    fireEvent.click(screen.getByText("Waiting for Margaret's answer (1)"));
    expect(screen.getByText('Challenged: waiting for Margaret')).toBeTruthy();
    expect(screen.getByText('Why the 25th?')).toBeTruthy();
    expect(document.body.textContent).toMatch(/asked (just now|\d+ min ago)/);
    expect(screen.getByText('Queued: waking up')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Accept/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reject/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Nudge/ }));
    const sent = state.say.mock.calls[0][0] as { agentId: string; body: string };
    expect(sent.agentId).toBe('a2');
    expect(sent.body.startsWith(`About your proposal "${p.summary}":`)).toBe(true);   // still recognised as a challenge
    expect(sent.body).toContain('Why the 25th?');
    act(() => { fireEvent.click(screen.getByRole('button', { name: /Accept/ })); });
    expect(state.decide.mock.calls[0][0]).toEqual({ id: 'p1', decision: 'approve' });
  });

  it('come back to the stack with "<Agent> answered your challenge" and the reply above the decision', () => {
    state.proposals = [p];
    state.messages = [challengeMsg(p, 'Why the 25th?', 30), agentWrites('r1', 'a2', 5, 'Salaries are due on the 25th.')];
    render(<DecisionsView />);
    expect(screen.getByText('Decision 1 of 1')).toBeTruthy();
    expect(screen.getByText('Margaret answered your challenge')).toBeTruthy();
    expect(screen.getByText('Salaries are due on the 25th.')).toBeTruthy();
    expect(screen.queryByText(/Waiting for Margaret/)).toBeNull();
  });
});

describe('challenges together with people who left the team', () => {
  it('both are kept out of the stack: a question from someone who left, and a proposal that is with the agent', () => {
    const p = proposal('p1');
    const p3 = proposal('p3', 'a1', 100);
    const oldQuestion = msg({ id: 'old', from_agent: 'gone', to_owner: true, kind: 'question', body: 'Old?', created_at: at(500) });
    const built = buildDecisions({ activeIds: new Set(['a1', 'a2']), proposals: [p, p3], messages: [oldQuestion, challengeMsg(p, 'Why?', 30)], orders: [], dismissed: new Set(), snoozed: {}, now: NOW });
    expect(built.items.map((i) => i.id)).toEqual(['p3']);
    expect(built.withAgent.map((w) => w.proposal.id)).toEqual(['p1']);
  });
});
