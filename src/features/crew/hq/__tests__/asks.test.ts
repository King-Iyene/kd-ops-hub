import { describe, expect, it } from 'vitest';
import { accessGroups, accessTarget, deadEnds, duplicateWork, needsAccess, repeatedAsks, scheduleCause, wastedRuns } from '../asks';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

describe('blocked by access', () => {
  it('spots asks that only a permission can fix', () => {
    expect(needsAccess('Agents cannot write the people table, so only you can set Tonye John manager')).toBe(true);
    expect(needsAccess('Should we change the subject line?')).toBe(false);
    expect(accessTarget('agents cannot write the people table')).toBe('people');
  });
  it('groups by what is locked, biggest group first, oldest item first', () => {
    const g = accessGroups([
      { id: '1', at: ago(1), text: 'cannot write the people table', agentId: 'h' },
      { id: '2', at: ago(3), text: 'I cannot edit the people table, only you can', agentId: 'c' },
      { id: '3', at: ago(2), text: 'cannot read the payroll sheet', agentId: 'c' },
      { id: '4', at: ago(1), text: 'rename the tab?', agentId: 'c' },
    ]);
    expect(g.map((x) => x.target)).toEqual(['people', 'payroll']);
    expect(g[0].items.map((i) => i.id)).toEqual(['2', '1']);
  });
});
describe('wasted runs', () => {
  it('counts timeouts and empty runs per agent and suggests a fix', () => {
    const r = wastedRuns([
      { agent_id: 'a', ok: false, summary: 'timed out after 900s' }, { agent_id: 'a', ok: false, summary: 'timed out after 900s' }, { agent_id: 'a', ok: true, summary: 'done' },
      { agent_id: 'b', ok: false, summary: 'no result' }, { agent_id: 'b', ok: false, summary: 'no result' },
      { agent_id: 'c', ok: false, summary: 'no result' },
    ]);
    expect(r.map((x) => [x.agentId, x.timeouts, x.empty])).toEqual([['a', 2, 0], ['b', 0, 2]]);
    expect(r[0].suggestion).toMatch(/time limit/);
    expect(r[1].suggestion).toMatch(/nothing written/);
  });
});
describe('schedule cause', () => {
  it('explains the array literal slip and what stops', () => {
    const c = scheduleCause('malformed array literal: "cfo"');
    expect(c.cause).toMatch(/list/);
    expect(c.stops).toMatch(/wake/i);
    expect(scheduleCause('weird').cause).toMatch(/did not say why/);
  });
});
describe('repeated asks', () => {
  it('groups alike questions from the same agent, oldest first', () => {
    const g = repeatedAsks([
      { id: '1', at: ago(1), text: 'Which budget should I use for the March campaign?', agentId: 'a' },
      { id: '2', at: ago(3), text: 'What budget should the March campaign use?', agentId: 'a' },
      { id: '3', at: ago(2), text: 'Which budget should the March campaign use?', agentId: 'b' },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].items.map((i) => i.id)).toEqual(['2', '1']);
  });
});
describe('dead ends and duplicates', () => {
  it('finds unanswered hand-offs older than two days', () => {
    const d = deadEnds([
      { id: '1', from: 'a', to: 'b', at: ago(5), text: 'x', needsAnswer: true, answered: false },
      { id: '2', from: 'a', to: 'b', at: ago(5), text: 'y', needsAnswer: true, answered: true },
      { id: '3', from: 'a', to: 'b', at: ago(1), text: 'z', needsAnswer: true, answered: false },
    ], NOW);
    expect(d.map((x) => x.id)).toEqual(['1']);
  });
  it('finds alike titles across different agents only', () => {
    const r = duplicateWork([
      { id: '1', agentId: 'a', title: 'Reconcile November payroll sheet' }, { id: '2', agentId: 'b', title: 'Reconcile November payroll sheet totals' },
      { id: '3', agentId: 'a', title: 'Reconcile November payroll sheet again' },
    ]);
    expect(r.map((x) => [x.a.id, x.b.id])).toEqual([['1', '2'], ['2', '3']]);
  });
});
