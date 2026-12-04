import { describe, expect, it } from 'vitest';
import { failingAgents, fuzzyRank, fuzzyScore, notesBudget, rankNeeds, staleProposals, todayLine } from '../insights';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

describe('fuzzy', () => {
  it('matches letters in order and ranks prefix first', () => {
    expect(fuzzyScore('hle', 'Hale Okafor')).toBeGreaterThan(0);
    expect(fuzzyScore('xyz', 'Hale Okafor')).toBe(0);
    expect(fuzzyRank('ch', ['Edmund', 'Charles', 'Arch'], (s) => s)[0]).toBe('Charles');
  });
});
describe('needs you', () => {
  it('puts blocked and money first and gives a reason', () => {
    const r = rankNeeds([
      { id: 'a', at: ago(0), text: 'rename a tab' },
      { id: 'b', at: ago(1), text: 'pay invoice $400', risk: 'medium' },
      { id: 'c', at: ago(0), text: 'x', blocksAgent: true, waitingAgents: 3 },
      { id: 'd', at: ago(5), text: 'old thing' },
    ], NOW);
    expect(r.map((x) => x.id)).toEqual(['c', 'b', 'd', 'a']);
    expect(r[0].reason).toBe('3 agents waiting');
    expect(r[1].reason).toBe('money involved');
    expect(r[2].reason).toBe('waiting 5 days');
  });
});
describe('stale and stuck', () => {
  it('flags old pending proposals only', () => {
    const f = staleProposals([{ id: '1', status: 'pending', created_at: ago(4), summary: 's' }, { id: '2', status: 'pending', created_at: ago(1), summary: 't' }, { id: '3', status: 'approved', created_at: ago(9), summary: 'u' }] as never, NOW);
    expect(f.map((x) => x.id)).toEqual(['1']);
  });
  it('flags an agent whose last three finished runs failed', () => {
    const run = (agent_id: string, d: number, ok: boolean) => ({ agent_id, started_at: ago(d), finished_at: ago(d), ok });
    const r = failingAgents([run('a', 3, true), run('a', 2, false), run('a', 1, false), run('a', 0, false), run('b', 1, false), run('b', 0, true)]);
    expect(r).toEqual([{ agentId: 'a', failures: 3 }]);
  });
});
describe('notes budget', () => {
  const note = (id: string, len: number, d: number, kind = 'lesson', confidence = 0.5) => ({ id, agent_id: 'a', kind, body: 'x'.repeat(len), source: '', status: 'active', confidence, created_at: ago(d) }) as never;
  it('warns near full and lists oldest lessons first, facts last', () => {
    const b = notesBudget([note('old', 3000, 90), note('new', 3000, 1), note('fact', 1000, 200, 'fact')], 8000);
    expect(b.level).toBe('near');
    expect(b.retireFirst.map((n) => n.id)).toEqual(['old', 'new', 'fact']);
    expect(notesBudget([note('s', 100, 1)]).retireFirst).toEqual([]);
  });
});
describe('today line', () => {
  it('summarises runs and waiting from data', () => {
    const at = new Date(NOW).toISOString();
    const l = todayLine({ id: 'a', name: 'Arthur', status: 'idle' }, [{ agent_id: 'a', started_at: at, ok: true, summary: '' }, { agent_id: 'a', started_at: at, ok: false, summary: '' }], 2, NOW);
    expect(l).toBe('1 run done, 1 failed · 2 waiting on you');
  });
});
