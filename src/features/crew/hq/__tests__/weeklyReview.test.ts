import { describe, expect, it } from 'vitest';
import { safeCleanup, weekNumbers } from '../weeklyReview';
import type { CrewNote } from '../../crewDb';

const now = Date.parse('2026-12-03T12:00:00Z');
const note = (id: string, body: string, days: number, kind = 'fact'): CrewNote => ({ id, agent_id: 'a', kind, body, source: 'x', status: 'active', confidence: 3, created_at: new Date(now - days * 86_400_000).toISOString() });

describe('weekNumbers', () => {
  it('counts only the last 7 days', () => {
    const n = weekNumbers({ runs: [{ started_at: '2026-12-02T00:00:00Z', ok: true }, { started_at: '2026-12-01T00:00:00Z', ok: false }, { started_at: '2026-11-01T00:00:00Z', ok: true }], learned: [{ created_at: '2026-12-02T00:00:00Z' }, { created_at: '2026-10-02T00:00:00Z' }], autoChanges: [{ at: '2026-12-03T00:00:00Z' }], openAccess: 2 }, now);
    expect(n).toEqual({ runs: 2, okRuns: 1, failedRuns: 1, learned: 1, autoChanges: 1, openAccess: 2 });
  });
});
describe('safeCleanup', () => {
  it('lists repeats and old facts only, never promises', () => {
    const r = safeCleanup([
      note('1', 'Payroll for the Lagos office runs on the 25th and bank transfers settle overnight', 2),
      note('2', 'Payroll for the Lagos office runs on the 25th and bank transfers settle overnight.', 1),
      note('3', 'OPEN ITEM: send the tax form', 30),
    ], now);
    expect(r.ids.length).toBe(1);
    expect(r.issues.every((i) => i.type === 'duplicate' || i.type === 'stale')).toBe(true);
    expect(r.ids).not.toContain('3');
  });
  it('is empty with no notes', () => { expect(safeCleanup([], now).ids).toEqual([]); });
});
