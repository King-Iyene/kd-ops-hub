import { describe, expect, it } from 'vitest';
import { buildHQ } from '../world/templates';
import { buildSolid, collides } from '../world/world';
import { MAX_NEAR_OWNER, REVISIT_SECONDS, SLOT_GAP, STAY_SECONDS, deskStand, deskWalkable, idSeed, initAgentSim, meetingSpots, pickSlot, stepAgent, wantsOwnerNow, type AgentCtx, type AgentSim } from '../world/agents';
import { buildIntents, shortTitle } from '../world/intents';

const map = buildHQ();
const solid = buildSolid(map, map.items);
const walk = deskWalkable(solid);
const owner = { x: 45.5, y: 18.5 };   // in the middle aisle of the open floor
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('slots round a target', () => {
  it('picks open floor off the target, 1.5 tiles from everyone, and skips taken places', () => {
    const taken: { x: number; y: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const slot = pickSlot(walk, owner, taken, 2, idSeed('agent-' + i));
      expect(slot).toBeTruthy();
      expect(collides(walk, slot!.x, slot!.y)).toBe(false);
      expect(dist(slot!, owner)).toBeGreaterThanOrEqual(1.2);
      for (const t of taken) expect(dist(slot!, t)).toBeGreaterThanOrEqual(SLOT_GAP);
      taken.push(slot!);
    }
  });
});

describe('several agents walking to the owner', () => {
  const ids = ['hale', 'edmund', 'henry', 'margaret', 'charles'];
  const intents = Object.fromEntries(ids.map((id) => [id, { wantsOwner: true, itemIds: ['i-' + id], title: 'Something' }]));
  const sims = ids.map((id, i) => { const a = initAgentSim(id, deskStand(i), 0); a.thinkAt = 0; return a; });
  const mk = (): AgentCtx => ({ solid: walk, owner, meetingSpot: meetingSpots(solid, 1)[0], rand: () => 0.4, intents, others: sims.map((o) => ({ id: o.id, x: o.x, y: o.y, dest: o.dest })) });

  it('never stand on top of each other, at most three near him, the rest queue further out', () => {
    let t = 0;
    for (let i = 0; i < 50 * 30; i++) {
      t += 1 / 30;
      const c = mk();
      for (const s of sims) stepAgent(s, 1 / 30, t, 'idle', c);
    }
    const still = sims.filter((s) => !s.moving);
    for (let i = 0; i < still.length; i++) for (let j = i + 1; j < still.length; j++) expect(dist(still[i], still[j])).toBeGreaterThanOrEqual(SLOT_GAP - 0.25);
    const near = sims.filter((s) => dist(s, owner) < 3.2);
    expect(near.length).toBeLessThanOrEqual(MAX_NEAR_OWNER);
    expect(near.length).toBeGreaterThanOrEqual(1);
    for (const s of sims) expect(dist(s, owner)).toBeGreaterThan(1.1);   // never on his own tile
  });

  it('they leave after 60 to 90 seconds, go back to their chairs, and do not come back for the same items for 15 minutes', () => {
    let t = 0;
    const step = (secs: number) => { for (let i = 0; i < secs * 30; i++) { t += 1 / 30; const c = mk(); for (const s of sims) stepAgent(s, 1 / 30, t, 'idle', c); } };
    step(40);
    expect(sims.some((s) => s.mode === 'owner')).toBe(true);
    step(STAY_SECONDS.min + STAY_SECONDS.spread + 40);   // everyone has said their piece, and the queue has had its turn
    step(90);
    for (const s of sims) expect(dist(s, s.home), s.id).toBeLessThan(0.4);
    // still the same unread items 10 minutes later: nobody walks over again
    let moved = false;
    for (let i = 0; i < 10 * 60 * 30; i++) { t += 1 / 30; const c = mk(); for (const s of sims) { stepAgent(s, 1 / 30, t, 'idle', c); if (s.mode === 'owner') moved = true; } }
    expect(moved).toBe(false);
  });
});

describe('the cooldown, as a rule', () => {
  const intent = { wantsOwner: true, itemIds: ['a', 'b'] };
  it('the same items do not call an agent back for 15 minutes; a new item does; after 15 minutes they do', () => {
    const visited = { ids: ['a', 'b'], until: 1000 + REVISIT_SECONDS };
    expect(wantsOwnerNow(intent, undefined, 1000)).toBe(true);
    expect(wantsOwnerNow(intent, visited, 1100)).toBe(false);
    expect(wantsOwnerNow({ ...intent, itemIds: ['a', 'b', 'c'] }, visited, 1100)).toBe(true);
    expect(wantsOwnerNow(intent, visited, 1000 + REVISIT_SECONDS)).toBe(true);
    expect(wantsOwnerNow({ wantsOwner: false }, undefined, 1000)).toBe(false);
  });
});

describe('what the bubble says', () => {
  it('intents carry the waiting items and the newest one as a short title', () => {
    const NOW = Date.parse('2026-11-29T12:00:00Z');
    const p = (id: string, mins: number, summary: string) => ({ id, agent_id: 'a', action: 'x', base_id: null, table_id: null, summary, rationale: '', evidence: {}, payload: {}, risk: 'low', status: 'pending', requires_approver: 'owner', endorsements: [], decision_note: null, result: {}, error: null, remind_count: 0, created_at: new Date(NOW - mins * 60_000).toISOString(), decided_at: null, executed_at: null }) as never;
    const r = buildIntents({ proposals: [p('p1', 60, 'Older decision'), p('p2', 5, 'Update the Vercel subscription to 50,000 NGN a month and tell finance about it today please')], inbox: [], agentMessages: [], dismissed: new Set(), activeIds: new Set(['a']), now: NOW });
    expect(r.a.itemIds?.sort()).toEqual(['p1', 'p2']);
    expect(r.a.title?.length).toBeLessThanOrEqual(60);
    expect(r.a.title?.startsWith('Update the Vercel')).toBe(true);
    expect(shortTitle('First line\nsecond line')).toBe('First line');
  });
});

// keep the type import used
export type _Unused = AgentSim;
