import { describe, expect, it } from 'vitest';
import type { UsageRow } from '../usage';
import { wasteCheck } from '../waste';

const T = '2026-12-03';
const row = (agent: string, day: string, runs: number, tokens: number, cacheRead = tokens * 3): UsageRow => ({ day, agent_id: agent, runs, input_tokens: tokens / 2, output_tokens: tokens / 2, cache_read_tokens: cacheRead, cache_write_tokens: 0, cost_usd: null });

describe('wasteCheck', () => {
  const base = [row('a', T, 10, 100_000), row('b', T, 10, 100_000), row('c', T, 10, 100_000)];
  it('is quiet when nothing stands out', () => {
    expect(wasteCheck(base, T, ['a', 'b', 'c'])).toEqual([]);
  });
  it('flags an agent whose runs are far heavier than the others', () => {
    const f = wasteCheck([...base.slice(1), row('a', T, 10, 900_000)], T, ['a', 'b', 'c']).filter((x) => x.kind === 'heavy_runs');
    expect(f.map((x) => x.agentId)).toEqual(['a']);
    expect(f[0].text).toContain('times the team');
  });
  it('flags a surge of runs against the week before', () => {
    const rows = [...base, row('a', '2026-11-24', 5, 10_000), row('a', T, 30, 10_000)];
    expect(wasteCheck(rows, T, ['a', 'b', 'c']).some((x) => x.kind === 'surge' && x.agentId === 'a')).toBe(true);
  });
  it('flags one agent using most of the tokens', () => {
    const f = wasteCheck([row('a', T, 10, 800_000), row('b', T, 10, 50_000), row('c', T, 10, 50_000)], T, ['a', 'b', 'c']);
    expect(f.some((x) => x.kind === 'dominant' && x.agentId === 'a')).toBe(true);
  });
  it('flags a role with no runs in 14 days, but not one that worked last week', () => {
    const f = wasteCheck(base, T, ['a', 'b', 'c', 'd']);
    expect(f.filter((x) => x.kind === 'idle').map((x) => x.agentId)).toEqual(['d']);
  });
  it('flags a poor cache', () => {
    const f = wasteCheck([row('a', T, 10, 100_000, 5_000), row('b', T, 10, 100_000), row('c', T, 10, 100_000)], T, ['a', 'b', 'c']);
    expect(f.filter((x) => x.kind === 'poor_cache').map((x) => x.agentId)).toEqual(['a']);
  });
  it('does not flag heavy runs with too few runs to judge', () => {
    expect(wasteCheck([row('a', T, 2, 900_000), ...base.slice(1)], T, ['a', 'b', 'c']).some((x) => x.kind === 'heavy_runs')).toBe(false);
  });
});
