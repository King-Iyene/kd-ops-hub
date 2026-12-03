import { describe, expect, it } from 'vitest';
import { buildMoments, unreadCount } from '../moments';
import type { DecisionItem } from '../logic';

const items = [{ kind: 'question', id: 'q1', at: '2026-12-03T10:00:00Z', rank: 3, message: { body: 'Which bank do we use?' } }] as unknown as DecisionItem[];

describe('moments', () => {
  const list = buildMoments({
    items,
    updates: [{ id: 'u1', body: 'Brief is ready', created_at: '2026-12-03T08:00:00Z', from_agent: 'a' }],
    auto: [{ id: 'p1', agentId: 'a', what: 'Changed', summary: 'Due date set', at: '2026-12-03T09:00:00Z', table: 'tasks' }],
    access: [{ id: 'x1', agent_id: 'a', what: 'payroll', why: '', status: 'open', decision_note: null, created_at: '2026-12-03T11:00:00Z', decided_at: null }, { id: 'x2', agent_id: 'a', what: 'old', why: '', status: 'granted', decision_note: null, created_at: '2026-12-03T12:00:00Z', decided_at: null }],
    runs: [{ agent_id: 'a', started_at: '2026-12-03T07:00:00Z', ok: false, summary: 'Timed out' }, { agent_id: 'a', started_at: '2026-12-03T06:00:00Z', ok: true, summary: 'fine' }],
  });
  it('merges everything newest first and leaves out answered asks and good runs', () => {
    expect(list.map((m) => m.kind)).toEqual(['access', 'decision', 'auto', 'note', 'failed']);
  });
  it('counts what is newer than the last time the bell was opened', () => {
    expect(unreadCount(list, Date.parse('2026-12-03T09:30:00Z'))).toBe(2);
    expect(unreadCount(list, 0)).toBe(5);
  });
  it('shortens long text', () => {
    const l = buildMoments({ items: [], updates: [{ id: 'u', body: 'x'.repeat(300), created_at: '2026-12-03T08:00:00Z', from_agent: null }], auto: [], access: [], runs: [] });
    expect(l[0].text.length).toBeLessThanOrEqual(110);
  });
});
