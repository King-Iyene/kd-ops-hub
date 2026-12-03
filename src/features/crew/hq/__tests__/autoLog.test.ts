import { describe, expect, it } from 'vitest';
import { autoChanges, autoCount } from '../autoLog';
import type { CrewProposal } from '../../crewDb';

const p = (o: Partial<CrewProposal>): CrewProposal => ({ id: 'x', agent_id: 'a', action: 'app.update', base_id: null, table_id: null, summary: 'Set the due date', rationale: '', evidence: {}, payload: { source: 'tasks' }, risk: 'low' as never, status: 'executed', requires_approver: 'owner', endorsements: [], decision_note: 'Applied at once under the owner\'s access rule', result: {}, error: null, remind_count: 0, created_at: '2026-12-03T08:00:00Z', decided_at: '2026-12-03T08:00:01Z', executed_at: '2026-12-03T08:00:01Z', ...o });

describe('autoChanges', () => {
  it('keeps only executed proposals that were applied at once, newest first', () => {
    const list = autoChanges([
      p({ id: '1', executed_at: '2026-12-03T08:00:00Z' }),
      p({ id: '2', executed_at: '2026-12-03T09:00:00Z', action: 'app.create' }),
      p({ id: '3', decision_note: 'Approved by owner' }),
      p({ id: '4', status: 'pending' }),
    ]);
    expect(list.map((c) => c.id)).toEqual(['2', '1']);
    expect(list[0]).toMatchObject({ what: 'Added', table: 'tasks' });
  });
  it('handles no data and counts the last day', () => {
    expect(autoChanges(undefined)).toEqual([]);
    const l = autoChanges([p({ id: '1', executed_at: '2026-12-03T08:00:00Z' }), p({ id: '2', executed_at: '2026-12-01T08:00:00Z' })]);
    expect(autoCount(l, Date.parse('2026-12-03T12:00:00Z'))).toBe(1);
  });
});
