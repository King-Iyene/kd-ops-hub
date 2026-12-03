import { describe, expect, it } from 'vitest';
import { statusLights } from '../statusLights';
import type { DaemonHealth } from '../../useCrew';

const ok = { reported: true, seconds_ago: 30, agents: [], pcs: [] } as unknown as DaemonHealth;
const by = (l: ReturnType<typeof statusLights>, k: string) => l.find((x) => x.key === k)!;

describe('statusLights', () => {
  it('is all green when everything is fine', () => {
    const l = statusLights({ health: ok, loads: new Map(), schedules: [], openAccess: 0 });
    expect(l.map((x) => x.tone)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
  });
  it('shows unknown before the report arrives', () => {
    const l = statusLights({ health: undefined, loads: new Map(), schedules: undefined, openAccess: 0 });
    expect(by(l, 'computer').tone).toBe('unknown'); expect(by(l, 'timers').tone).toBe('unknown');
  });
  it('goes red when the computer is silent, and amber for stuck work and access asks', () => {
    const l = statusLights({ health: { ...ok, seconds_ago: 5000 } as DaemonHealth, loads: new Map([['a', { queued: 2, oldestMinutes: 40, stuck: true }]]), schedules: [{ jobname: 'x', schedule: '* * * * *', active: true, last_run: '2026-12-03T00:00:00Z', last_status: 'failed', last_message: null }], openAccess: 3 });
    expect(by(l, 'computer').tone).toBe('risk');
    expect(by(l, 'queue').tone).toBe('warn');
    expect(by(l, 'timers').tone).toBe('risk');
    expect(by(l, 'asks')).toMatchObject({ tone: 'warn', detail: '3 waiting for you' });
  });
});
