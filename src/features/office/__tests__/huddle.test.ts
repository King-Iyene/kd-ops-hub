import { describe, expect, it } from 'vitest';
import { buildHQ } from '../world/templates';
import { buildSolid, collides } from '../world/world';
import { deskStand, deskWalkable, initAgentSim, meetingSpots, stepAgent } from '../world/agents';
import { BELL, HUDDLE, huddleDue, zonedParts } from '../world/huddle';

// Lagos is UTC+1 all year, so 09:00 there is 08:00 UTC
const at = (iso: string) => new Date(iso);

describe('the huddle clock', () => {
  it('reads the date, weekday and time in the company time zone', () => {
    expect(zonedParts(at('2026-11-30T08:05:00Z'))).toEqual({ date: '2026-11-30', weekday: 1, minutes: 9 * 60 + 5 });
    expect(zonedParts(at('2026-11-30T23:30:00Z')).date).toBe('2026-12-01');   // already tomorrow in Lagos
  });

  it('is due from 09:00 for the grace period on a working day, once', () => {
    expect(huddleDue(at('2026-11-30T07:59:00Z'), null)).toBeNull();   // 08:59 in Lagos
    expect(huddleDue(at('2026-11-30T08:00:00Z'), null)).toBe('2026-11-30');
    expect(huddleDue(at('2026-11-30T08:09:00Z'), null)).toBe('2026-11-30');
    expect(huddleDue(at('2026-11-30T08:10:00Z'), null)).toBeNull();   // too late
    expect(huddleDue(at('2026-11-30T08:02:00Z'), '2026-11-30')).toBeNull();   // already rung today
    expect(huddleDue(at('2026-12-01T08:02:00Z'), '2026-11-30')).toBe('2026-12-01');   // a new day
  });

  it('is not due at the weekend', () => {
    expect(huddleDue(at('2026-11-28T08:02:00Z'), null)).toBeNull();   // Saturday
    expect(huddleDue(at('2026-11-29T08:02:00Z'), null)).toBeNull();   // Sunday
    expect(HUDDLE.ringerSlug).toBe('people_head');
  });
});

describe('the bell in the office', () => {
  const map = buildHQ();
  const solid = buildSolid(map, map.items);
  const walk = deskWalkable(solid);

  it('stands on open floor', () => {
    expect(collides(walk, BELL.x, BELL.y)).toBe(false);
  });

  it('the head of people walks to the bell, rings it once, and goes back to her chair', () => {
    const a = initAgentSim('margaret', deskStand(4), 0);
    a.thinkAt = 0;
    const ctx = { solid: walk, owner: null, meetingSpot: meetingSpots(solid, 1)[0], rand: () => 0.5, bell: BELL, huddle: { key: '2026-11-30' } };
    let t = 0, closest = Infinity;
    for (let i = 0; i < 120 * 30; i++) { t += 1 / 30; stepAgent(a, 1 / 30, t, 'idle', ctx); closest = Math.min(closest, Math.hypot(a.x - BELL.x, a.y - BELL.y)); }
    expect(a.trip).toEqual({ key: 'bell:2026-11-30', to: 'bell' });
    expect(closest).toBeLessThan(2.6);
    expect(Math.hypot(a.x - a.home.x, a.y - a.home.y)).toBeLessThan(0.4);   // back in her chair, and no second trip for the same day
  });
});
