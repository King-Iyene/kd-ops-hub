import { describe, expect, it } from 'vitest';
import { addDays, agentChip, dailySeries, dayKey, fmtChange, fmtCost, fmtTokens, hasCost, normalizeRows, perAgent, periodTotals, sum, weekStart, weeklySeries, type UsageRow } from '../usage';

// 2026-11-28 is a Saturday: this week runs Mon 23 Nov to Sun 29 Nov.
const TODAY = '2026-11-28';
const row = (day: string, agent: string, tokensIn: number, tokensOut: number, o: Partial<UsageRow> = {}): UsageRow => ({
  day, agent_id: agent, runs: 1, input_tokens: tokensIn, output_tokens: tokensOut, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: null, ...o,
});

describe('days', () => {
  it('does day arithmetic across month ends and finds the Monday of a week', () => {
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
    expect(addDays('2026-11-28', 5)).toBe('2026-12-03');
    expect(weekStart('2026-11-28')).toBe('2026-11-23');
    expect(weekStart('2026-11-29')).toBe('2026-11-23');   // Sunday belongs to the week that began on Monday
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
  });
  it('writes a day key from local date parts', () => {
    expect(dayKey(new Date(2026, 10, 5, 23, 59))).toBe('2026-11-05');
  });
});

describe('normalizeRows', () => {
  it('turns text numbers into numbers, keeps a missing cost as unknown, and drops broken rows', () => {
    const out = normalizeRows([
      { day: '2026-11-28', agent_id: 'a', runs: '3', input_tokens: '1200', output_tokens: 800, cache_read_tokens: null, cache_write_tokens: 5, cost_usd: '0.5' },
      { day: '2026-11-27', agent_id: 'a', runs: 1, input_tokens: 1, output_tokens: 1, cost_usd: null },
      { agent_id: 'a' }, null, 'x',
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ runs: 3, input_tokens: 1200, cache_read_tokens: 0, cache_write_tokens: 5, cost_usd: 0.5 });
    expect(out[1].cost_usd).toBeNull();
    expect(normalizeRows(undefined)).toEqual([]);
  });
});

describe('totals', () => {
  it('adds in and out as tokens, keeps cache apart, and leaves cost unknown when no run reported one', () => {
    const t = sum([row(TODAY, 'a', 100, 50, { cache_read_tokens: 9000, cache_write_tokens: 1000 }), row(TODAY, 'b', 10, 5)]);
    expect(t).toMatchObject({ runs: 2, input: 110, output: 55, tokens: 165, cacheRead: 9000, cacheWrite: 1000, cost: null });
  });
  it('adds only the costs that are known', () => {
    expect(sum([row(TODAY, 'a', 1, 1, { cost_usd: 0.25 }), row(TODAY, 'b', 1, 1), row(TODAY, 'c', 1, 1, { cost_usd: 0.5 })]).cost).toBeCloseTo(0.75);
  });
  it('splits today, this week (from Monday) and this month', () => {
    const rows = [row('2026-11-28', 'a', 100, 0), row('2026-11-24', 'a', 200, 0), row('2026-11-22', 'a', 400, 0), row('2026-11-02', 'a', 800, 0), row('2026-10-31', 'a', 1600, 0)];
    const p = periodTotals(rows, TODAY);
    expect(p.today.tokens).toBe(100);
    expect(p.week.tokens).toBe(300);        // Sun 22 Nov is the week before
    expect(p.month.tokens).toBe(1500);      // 31 Oct is last month
  });
});

describe('per agent', () => {
  const rows = [row(TODAY, 'a', 100, 0), row(TODAY, 'b', 500, 100), row('2026-11-20', 'a', 1000, 0), row('2026-11-01', 'c', 9999, 0)];
  it('sorts by most tokens and respects the period', () => {
    expect(perAgent(rows, addDays(TODAY, -29), TODAY).map((x) => x.agentId)).toEqual(['c', 'a', 'b']);
    expect(perAgent(rows, TODAY, TODAY).map((x) => x.agentId)).toEqual(['b', 'a']);
  });
  it('gives the same order every time for ties', () => {
    const tie = [row(TODAY, 'z', 5, 5), row(TODAY, 'y', 5, 5)];
    expect(perAgent(tie, TODAY, TODAY).map((x) => x.agentId)).toEqual(['y', 'z']);
  });
});

describe('daily series', () => {
  it('has exactly 14 days ending today, oldest first, with empty days as zero', () => {
    const bars = dailySeries([row(TODAY, 'a', 10, 10), row(TODAY, 'b', 50, 50), row('2026-11-15', 'a', 5, 5)], TODAY, 14);
    expect(bars).toHaveLength(14);
    expect(bars[0].day).toBe('2026-11-15');
    expect(bars[13].day).toBe(TODAY);
    expect(bars[1].tokens).toBe(0);
    expect(bars[13].byAgent.map((x) => x.agentId)).toEqual(['b', 'a']);   // biggest first
    expect(bars[13].tokens).toBe(120);
  });
});

describe('weekly series', () => {
  const rows = [row('2026-11-24', 'a', 300, 0), row('2026-11-17', 'a', 200, 0), row('2026-11-10', 'a', 100, 0)];
  it('lists this week first as partial, compared with the week before', () => {
    const w = weeklySeries(rows, TODAY, 3);
    expect(w.map((x) => x.start)).toEqual(['2026-11-23', '2026-11-16', '2026-11-09']);
    expect(w[0].partial).toBe(true);
    expect(w[1].partial).toBe(false);
    expect(w[0].change).toBeCloseTo(0.5);
    expect(w[1].change).toBeCloseTo(1);
    expect(w[2].change).toBeNull();        // nothing before to compare with
  });
});

describe('the agent chip', () => {
  it('counts today and the last 7 days (today included), for that agent only', () => {
    const rows = [row(TODAY, 'a', 10, 0), row('2026-11-22', 'a', 20, 0), row('2026-11-21', 'a', 40, 0), row(TODAY, 'b', 999, 0)];
    const c = agentChip(rows, 'a', TODAY);
    expect(c.today.tokens).toBe(10);
    expect(c.week.tokens).toBe(30);        // 22 Nov is day 7; 21 Nov is outside
  });
});

describe('words', () => {
  it('shortens token counts', () => {
    expect([0, 950, 1200, 12_340, 4_560_000, 25_000_000].map(fmtTokens)).toEqual(['0', '950', '1.2k', '12k', '4.56M', '25M']);
  });
  it('says n/a for an unknown cost and never shows $0.00 for a real small one', () => {
    expect(fmtCost(null)).toBe('n/a');
    expect(fmtCost(0.004)).toBe('<$0.01');
    expect(fmtCost(12.3)).toBe('$12.30');
    expect(fmtCost(0)).toBe('$0.00');
  });
  it('describes a change in plain words', () => {
    expect(fmtChange(0.25)).toBe('+25%');
    expect(fmtChange(-0.1)).toBe('-10%');
    expect(fmtChange(0.001)).toBe('about the same');
    expect(fmtChange(null)).toBe('');
  });
  it('knows whether any cost was reported', () => {
    expect(hasCost([row(TODAY, 'a', 1, 1)])).toBe(false);
    expect(hasCost([row(TODAY, 'a', 1, 1, { cost_usd: 0 })])).toBe(true);
  });
});
