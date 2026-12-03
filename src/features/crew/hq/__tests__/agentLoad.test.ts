import { describe, expect, it } from 'vitest';
import { agentLoads } from '../agentLoad';
import type { WakeRow } from '../logic';

const now = Date.parse('2026-12-03T12:00:00Z');
const w = (agent_id: string, status: WakeRow['status'], min: number): WakeRow => ({ id: `${agent_id}${min}${status}`, agent_id, status, created_at: new Date(now - min * 60_000).toISOString(), fired_at: null, error: null });

describe('agentLoads', () => {
  it('counts only pending wakes per agent', () => {
    const m = agentLoads([w('a', 'pending', 2), w('a', 'pending', 5), w('a', 'fired', 90), w('b', 'failed', 40)], now);
    expect(m.get('a')).toEqual({ queued: 2, oldestMinutes: 5, stuck: false });
    expect(m.has('b')).toBe(false);
  });
  it('marks stuck once the oldest has waited 15 minutes', () => {
    expect(agentLoads([w('a', 'pending', 14)], now).get('a')?.stuck).toBe(false);
    expect(agentLoads([w('a', 'pending', 3), w('a', 'pending', 15)], now).get('a')?.stuck).toBe(true);
  });
  it('copes with no data or a bad date', () => {
    expect(agentLoads(undefined, now).size).toBe(0);
    expect(agentLoads([{ ...w('a', 'pending', 1), created_at: 'nope' }], now).get('a')?.queued).toBe(1);
  });
});
