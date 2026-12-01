import { describe, expect, it } from 'vitest';
import { restAtIdle } from '../crewDb';

describe('restAtIdle: an agent that is waiting for work rests at Idle, never Offline', () => {
  it('shows an active agent that has not run lately as Idle', () => {
    expect(restAtIdle([{ status: 'offline', active: true }])[0].status).toBe('idle');
  });
  it('leaves working, thinking and the other live states alone', () => {
    expect(restAtIdle([{ status: 'working' }, { status: 'thinking' }, { status: 'meeting' }].map((x) => ({ ...x, active: true }))).map((x) => x.status)).toEqual(['working', 'thinking', 'meeting']);
  });
  it('keeps a paused or retired agent offline', () => {
    expect(restAtIdle([{ status: 'offline', active: true, paused: true }])[0].status).toBe('offline');
    expect(restAtIdle([{ status: 'offline', active: false }])[0].status).toBe('offline');
  });
  it('copes with no rows', () => { expect(restAtIdle(null)).toEqual([]); });
});
