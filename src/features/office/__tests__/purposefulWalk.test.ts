import { describe, expect, it } from 'vitest';
import type { CrewMessage, CrewProposal } from '@/features/crew/crewDb';
import { buildHQ } from '../world/templates';
import { buildSolid } from '../world/world';
import { MAX_AWAY, SIT_SECONDS, IDLE_CHECK_SECONDS, deskStand, deskWalkable, initAgentSim, meetingSpots, modeFor, stepAgent, visitTarget, type AgentCtx, type AgentSim } from '../world/agents';
import { buildIntents, VISIT_WINDOW_MS } from '../world/intents';

const NOW = Date.parse('2026-11-29T12:00:00Z');
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();
const msg = (o: Partial<CrewMessage> & { id: string }): CrewMessage => ({ thread_id: 't', from_agent: null, to_agent: null, to_owner: false, kind: 'message', body: '', ref_proposal: null, ref_order: null, created_at: at(5), read_at: null, ...o });
const proposal = (id: string, agent_id: string): CrewProposal => ({ id, agent_id, action: 'advice.finance', base_id: null, table_id: null, summary: `Summary ${id}`, rationale: '', evidence: {}, payload: {}, risk: 'low', status: 'pending', requires_approver: 'owner', endorsements: [], decision_note: null, result: {}, error: null, remind_count: 0, created_at: at(60), decided_at: null, executed_at: null });
const base = { proposals: [] as CrewProposal[], inbox: [] as CrewMessage[], agentMessages: [] as Pick<CrewMessage, 'id' | 'from_agent' | 'to_agent' | 'created_at'>[], dismissed: new Set<string>(), activeIds: new Set(['a', 'b', 'c']), now: NOW };

describe('who needs the owner', () => {
  it('an agent with a pending decision, an open question or an unread update wants him', () => {
    const r = buildIntents({ ...base, proposals: [proposal('p', 'a')], inbox: [msg({ id: 'q', from_agent: 'b', to_owner: true, kind: 'question', created_at: at(30) }), msg({ id: 'u', from_agent: 'c', to_owner: true, kind: 'report' })] });
    expect(r.a.wantsOwner && r.b.wantsOwner && r.c.wantsOwner).toBe(true);
  });

  it('stops wanting him once it is handled: a read update, an answered or dismissed question, a challenged proposal, an agent who left', () => {
    const answered = [msg({ id: 'q1', from_agent: 'a', to_owner: true, kind: 'question', created_at: at(30) }), msg({ id: 'r1', from_agent: null, to_agent: 'a', created_at: at(10) })];
    const dismissedQ = msg({ id: 'q2', from_agent: 'b', to_owner: true, kind: 'question', created_at: at(30) });
    const read = msg({ id: 'u', from_agent: 'c', to_owner: true, kind: 'report', read_at: at(1), created_at: at(40) });
    const p = proposal('p', 'c');
    const challenge = msg({ id: 'ch', from_agent: null, to_agent: 'c', body: `About your proposal "${p.summary}": why?`, created_at: at(20) });
    const gone = msg({ id: 'g', from_agent: 'old', to_owner: true, kind: 'question', created_at: at(30) });
    const r = buildIntents({ ...base, proposals: [p], inbox: [...answered, dismissedQ, read, challenge, gone], dismissed: new Set(['q2']) });
    expect(r).toEqual({});
    expect(r.old).toBeUndefined();
  });
});

describe('who needs a colleague', () => {
  const m = (id: string, from: string, to: string, minutesAgo: number) => ({ id, from_agent: from, to_agent: to, created_at: at(minutesAgo) });

  it('walks to the colleague it wrote to in the last 15 minutes, newest message first, once per message', () => {
    const r = buildIntents({ ...base, agentMessages: [m('m1', 'a', 'b', 10), m('m2', 'a', 'c', 3)] });
    expect(r.a.visit).toEqual({ to: 'c', key: 'm2' });
    expect(r.b).toBeUndefined();
  });

  it('ignores old messages, messages to oneself, and people who left', () => {
    const r = buildIntents({ ...base, agentMessages: [m('old', 'a', 'b', VISIT_WINDOW_MS / 60_000 + 1), m('self', 'b', 'b', 1), m('left', 'c', 'gone', 1), m('from-left', 'gone', 'a', 1)] });
    expect(r).toEqual({});
  });

  it('visitTarget needs the colleague to be in the office and the message not to have had its trip yet', () => {
    const intent = { visit: { to: 'b', key: 'm1' } };
    const others = [{ id: 'b', x: 5, y: 5 }];
    expect(visitTarget({ id: 'a' }, intent, { others })?.id).toBe('b');
    expect(visitTarget({ id: 'a', trip: { key: 'm1', to: 'b' } }, intent, { others })).toBeUndefined();   // already went for this message
    expect(visitTarget({ id: 'a', trip: { key: 'older', to: 'b' } }, intent, { others })?.id).toBe('b');   // a newer message earns a new trip
    expect(visitTarget({ id: 'a' }, intent, { others: [] })).toBeUndefined();
    expect(visitTarget({ id: 'b' }, { visit: { to: 'b', key: 'x' } }, { others })).toBeUndefined();
  });
});

describe('the mode of an agent', () => {
  it('wanting the owner brings it to him while he is in the office, whatever its status; otherwise nothing changes', () => {
    expect(modeFor('idle', true, true)).toBe('owner');
    expect(modeFor('working', true, true)).toBe('owner');
    expect(modeFor('idle', false, true)).toBe('wander');
    expect(modeFor('idle', true, false)).toBe('wander');
    expect(modeFor('meeting', true, true)).toBe('meeting');
  });
});

describe('in the office', () => {
  const map = buildHQ();
  const solid = buildSolid(map, map.items);
  const walk = deskWalkable(solid);
  const ctx = (over: Partial<AgentCtx> = {}): AgentCtx => ({ solid: walk, owner: null, meetingSpot: meetingSpots(solid, 1)[0], rand: () => 0.5, ...over });
  const run = (a: AgentSim, seconds: number, c: AgentCtx, start = 0) => { let t = start; for (let i = 0; i < seconds * 30; i++) { t += 1 / 30; stepAgent(a, 1 / 30, t, 'idle', c); } return t; };

  it('an idle agent with something for the owner walks up to him, waits, then goes back to its chair when it is handled', () => {
    const owner = { x: deskStand(5).x, y: deskStand(5).y + 3 };
    const a = initAgentSim('exec-a', deskStand(0), 0);
    const t = run(a, 40, ctx({ owner, intents: { 'exec-a': { wantsOwner: true } } }));
    expect(a.mode).toBe('owner');
    expect(Math.hypot(a.x - owner.x, a.y - owner.y)).toBeLessThan(2.6);
    expect(a.moving).toBe(false);
    run(a, 120, ctx({ owner, intents: { 'exec-a': { wantsOwner: false } } }), t);
    expect(Math.hypot(a.x - a.home.x, a.y - a.home.y)).toBeLessThan(0.4);
  });

  it('an agent that wrote to a colleague walks over to them once, even when the limit on people away is reached', () => {
    const pal = deskStand(6);
    const a = initAgentSim('exec-b', deskStand(0), 0);
    a.thinkAt = 0;
    const c = ctx({ away: MAX_AWAY, others: [{ id: 'pal', x: pal.x, y: pal.y }], intents: { 'exec-b': { wantsOwner: false, visit: { to: 'pal', key: 'm1' } } } });
    let closest = Infinity, t = 0;
    for (let i = 0; i < 90 * 30; i++) { t += 1 / 30; stepAgent(a, 1 / 30, t, 'idle', c); closest = Math.min(closest, Math.hypot(a.x - pal.x, a.y - pal.y)); }
    expect(a.trip).toEqual({ key: 'm1', to: 'pal' });
    expect(closest).toBeLessThan(3.2);   // it got there (and, being done talking, went back: one trip per message)
    expect(Math.hypot(a.x - a.home.x, a.y - a.home.y)).toBeLessThan(0.4);
  });

  it('the idle timings are shorter and three may be away at once', () => {
    expect(SIT_SECONDS.min).toBeGreaterThanOrEqual(120);
    expect(SIT_SECONDS.min + SIT_SECONDS.spread).toBeLessThanOrEqual(300);
    expect(IDLE_CHECK_SECONDS.min).toBeGreaterThanOrEqual(40);
    expect(IDLE_CHECK_SECONDS.min + IDLE_CHECK_SECONDS.spread).toBeLessThanOrEqual(120);
    expect(MAX_AWAY).toBe(3);
  });
});
