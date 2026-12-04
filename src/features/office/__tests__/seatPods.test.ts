import { describe, expect, it } from 'vitest';
import { seatPods } from '../world/scifi';
import { agentWingState } from '../world/wingGlow';
import { SEAT_AT } from '../world/wing';

describe('agentWingState', () => {
  it('is away, needs you, working or standing by', () => {
    expect(agentWingState({ status: 'offline' })).toBe('offline');
    expect(agentWingState({ status: 'idle' }, { wantsOwner: true })).toBe('needs');
    expect(agentWingState({ status: 'waiting_approval' })).toBe('needs');
    expect(agentWingState({ status: 'thinking' })).toBe('working');
    expect(agentWingState({ status: 'meeting' })).toBe('working');
    expect(agentWingState({ status: 'idle' })).toBe('idle');
  });
  it('away wins over a standing request', () => {
    expect(agentWingState({ status: 'offline' }, { wantsOwner: true })).toBe('offline');
  });
});

describe('seatPods', () => {
  it('gives every seated executive a pod in their own state, at their seat', () => {
    const pods = seatPods([
      { id: 'a1', slug: 'cfo', status: 'working' },
      { id: 'a2', slug: 'finance_head', status: 'idle' },
      { id: 'a3', slug: 'people_head', status: 'offline' },
    ], { a2: { wantsOwner: true } });
    expect(pods).toEqual([
      { x: SEAT_AT.cfo.x, y: SEAT_AT.cfo.y, state: 'working' },
      { x: SEAT_AT.finance_head.x, y: SEAT_AT.finance_head.y, state: 'needs' },
      { x: SEAT_AT.people_head.x, y: SEAT_AT.people_head.y, state: 'offline' },
    ]);
  });
  it('skips someone with no planned seat', () => {
    expect(seatPods([{ id: 'x', slug: 'new_hire', status: 'idle' }])).toEqual([]);
  });
});
