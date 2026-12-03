import { describe, expect, it } from 'vitest';
import type { CrewProposal } from '../../crewDb';
import { briefFor, claudeCodeItems, listBrief } from '../claudeCodeList';

const p = (over: Partial<CrewProposal>): CrewProposal => ({ id: 'id1', agent_id: 'a', action: 'external.github', base_id: null, table_id: null, summary: 'Fix the login button', rationale: 'It overflows on phones.', evidence: {}, payload: { task: 'Fix it', repo: 'King-Iyene/kd-ops-hub' }, risk: 'medium', status: 'approved', requires_approver: 'owner', endorsements: [], decision_note: 'Go', result: {}, error: null, remind_count: 0, created_at: '2026-12-01T09:00:00Z', decided_at: null, executed_at: null, ...over });

describe('claudeCodeItems', () => {
  const NOW = Date.parse('2026-12-03T12:00:00Z');
  it('keeps only approved external go-aheads, oldest first', () => {
    const r = claudeCodeItems([p({ id: 'b', action: 'external.vercel', created_at: '2026-12-02T00:00:00Z' }), p({ id: 'a', action: 'external.supabase' }), p({ id: 'c', action: 'draft.batch_payment' }), p({ id: 'd', status: 'executed', action: 'external.other' }), p({ id: 'e', action: 'external.vercel', created_at: '2026-12-03T00:00:00Z' })], NOW);
    expect(r.map((x) => x.id)).toEqual(['a', 'b', 'e']);
  });
  it("leaves out a code change Arthur is building himself, until it has sat for two hours", () => {
    const fresh = p({ id: 'f', created_at: new Date(NOW - 20 * 60_000).toISOString() });
    const stuck = p({ id: 's', created_at: new Date(NOW - 3 * 3600_000).toISOString() });
    const other = p({ id: 'o', payload: { repo: 'King-Iyene/subsync' }, created_at: new Date(NOW - 20 * 60_000).toISOString() });
    expect(claudeCodeItems([fresh, stuck, other], NOW).map((x) => x.id)).toEqual(['s', 'o']);
  });
});

describe('briefFor', () => {
  const b = briefFor(p({}), 'Arthur');
  it('names the job, who asked, why, the details and the owner note', () => {
    for (const s of ['## Fix the login button', 'Proposal id: id1', 'Asked by: Arthur', 'It overflows on phones.', '"repo": "King-Iyene/kd-ops-hub"', "The owner's note: Go"]) expect(b).toContain(s);
  });
  it('tells the session the rules and how to report back', () => {
    for (const s of ['do only this one thing', 'CLAUDE.md', 'npm run build', 'Mark done']) expect(b).toContain(s);
  });
  it('omits empty sections', () => {
    const t = briefFor(p({ rationale: '', payload: {}, decision_note: null }), 'Arthur');
    expect(t).not.toContain('Why:');
    expect(t).not.toContain('Details');
    expect(t).not.toContain("owner's note");
  });
  it('cuts a huge payload', () => {
    expect(briefFor(p({ payload: { x: 'y'.repeat(9000) } }), 'A').length).toBeLessThan(4500);
  });
});

describe('listBrief', () => {
  it('is empty for an empty list and numbers the items otherwise', () => {
    expect(listBrief([], () => 'x')).toBe('');
    const t = listBrief([p({ id: 'a' }), p({ id: 'b' })], () => 'Arthur', new Date('2026-12-03T10:00:00Z'));
    expect(t).toContain('2 items');
    expect(t).toContain('### 1 of 2');
    expect(t).toContain('### 2 of 2');
    expect(t).toContain('fresh subagent');
  });
});
