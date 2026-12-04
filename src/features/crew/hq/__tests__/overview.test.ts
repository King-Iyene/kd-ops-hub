import { describe, expect, it } from 'vitest';
import { agentHealth, costPerOutcome, markVisit, readLastVisit, sinceAway } from '../overview';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe('since you were away', () => {
  const base = {
    now: NOW,
    runs: [
      { agent_id: 'a', started_at: ago(9), finished_at: ago(8), ok: true, summary: 'ok' },
      { agent_id: 'b', started_at: ago(7), finished_at: ago(6), ok: false, summary: 'timed out after 900s' },
      { agent_id: 'a', started_at: ago(30), finished_at: ago(29), ok: true, summary: 'before the visit' },
    ],
    needs: [{ id: '2', at: ago(5), text: 'rename a tab', agentId: 'a' }, { id: '1', at: ago(20), text: 'pay invoice $400', agentId: 'b' }],
    failedSchedules: [{ name: 'scan', at: ago(2) }, { name: 'old', at: ago(40) }],
  };
  it('counts only what happened after the last visit', () => {
    const a = sinceAway({ ...base, lastVisit: NOW - 12 * 3_600_000 });
    expect(a.show).toBe(true);
    expect(a.finished).toBe(1);
    expect(a.failed).toEqual([{ agentId: 'b', summary: 'timed out after 900s' }]);
    expect(a.needsYou.map((n) => n.id)).toEqual(['1', '2']);
    expect(a.money.map((n) => n.id)).toEqual(['1']);
    expect(a.failedSchedules.map((s) => s.name)).toEqual(['scan']);
  });
  it('stays quiet on a first visit or a short absence', () => {
    expect(sinceAway({ ...base, lastVisit: null }).show).toBe(false);
    expect(sinceAway({ ...base, lastVisit: NOW - 3_600_000 }).show).toBe(false);
  });
  it('keeps the last visit in the given store only', () => {
    const mem: Record<string, string> = {};
    const store = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    expect(readLastVisit(store)).toBeNull();
    markVisit(123, store);
    expect(readLastVisit(store)).toBe(123);
  });
});

describe('agent health', () => {
  const run = (d: number, ok: boolean, summary = '') => ({ started_at: ago(d), finished_at: ago(d), ok, summary });
  it('says why, never a bare score', () => {
    const h = agentHealth({ agentId: 'a', runs: [run(1, false, 'no result'), run(2, false, 'timed out after 900s'), run(3, true), run(4, true)], waiting: [{ at: ago(24 * 5) }], verdicts: { approved: 1, rejected: 5 } }, NOW);
    expect(h.health).toBe('bad');
    expect(h.reason).toMatch(/2 of the last 4 runs/);
    expect(h.reason).toMatch(/oldest 5 days/);
    expect(h.reason).toMatch(/rejected 5 of 6/);
  });
  it('is ok when nothing stands out', () => {
    const h = agentHealth({ agentId: 'a', runs: [run(1, true), run(2, true), run(3, true)], waiting: [], verdicts: { approved: 5, rejected: 0 } }, NOW);
    expect(h).toMatchObject({ health: 'ok' });
  });
});

describe('cost per outcome', () => {
  it('flags the agent that burns tokens for little result', () => {
    const rows = costPerOutcome(
      [{ agent_id: 'a', runs: 10, tokens: 100_000 }, { agent_id: 'b', runs: 10, tokens: 100_000 }, { agent_id: 'c', runs: 10, tokens: 600_000 }, { agent_id: 'd', runs: 8, tokens: 300_000 }],
      [...Array(10).fill({ agentId: 'a' }), ...Array(10).fill({ agentId: 'b' }), { agentId: 'c' }, ...Array(10).fill({ agentId: 'c' }).slice(0, 1)],
    );
    const by = Object.fromEntries(rows.map((r) => [r.agentId, r]));
    expect(by.a.perOutcome).toBe(10_000);
    expect(by.c.verdict).toBe('costly');
    expect(by.d.verdict).toBe('nothing');
    expect(rows[0].agentId).toBe('d');
  });
});
