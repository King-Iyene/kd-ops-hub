import { describe, expect, it } from 'vitest';
import { bannerWords, budgetFromMillions, limitState, limitWords, normalizeStatus, percentUsed, runsFromText, runsState, toMillions } from '../limits';

const s = (tokens: number, o: Partial<{ budget: number; warn: number; enabled: boolean }> = {}) => ({ tokens_today: tokens, daily_token_budget: o.budget ?? 4_000_000, warn_percent: o.warn ?? 80, enabled: o.enabled ?? true });

describe('limitState mirrors the database thresholds', () => {
  it('is ok under the warning level, warning from it, reached at exactly 100%, over from exactly 125%', () => {
    expect(limitState(s(0))).toBe('ok');
    expect(limitState(s(3_199_999))).toBe('ok');
    expect(limitState(s(3_200_000))).toBe('warning');
    expect(limitState(s(3_999_999))).toBe('warning');
    expect(limitState(s(4_000_000))).toBe('reached');
    expect(limitState(s(4_999_999))).toBe('reached');
    expect(limitState(s(5_000_000))).toBe('over');
  });
  it('follows a different warning level', () => {
    expect(limitState(s(500_000, { budget: 1_000_000, warn: 50 }))).toBe('warning');
    expect(limitState(s(499_999, { budget: 1_000_000, warn: 50 }))).toBe('ok');
  });
  it('is off when the limits are off, however much is used', () => {
    expect(limitState(s(99_000_000, { enabled: false }))).toBe('off');
  });
});

describe('words', () => {
  it('tells the owner what happens at the limit, in plain words', () => {
    expect(limitWords('reached', { warn_percent: 80 })).toContain('your own messages still go through until 125%');
    expect(limitWords('over', { warn_percent: 80 })).toContain('including your own messages');
    expect(limitWords('ok', { warn_percent: 70 })).toContain('70%');
  });
  it('shows a banner only from the warning level up', () => {
    expect(bannerWords('ok', 10)).toBeNull();
    expect(bannerWords('off', 500)).toBeNull();
    expect(bannerWords('warning', 83.4)).toMatchObject({ tone: 'warn' });
    expect(bannerWords('warning', 83.4)?.text).toContain('83%');
    expect(bannerWords('reached', 101)).toMatchObject({ tone: 'risk' });
    expect(bannerWords('over', 130)?.text).toContain('130%');
  });
  it('computes the percentage, not capped, and survives a zero budget', () => {
    expect(percentUsed(5_000_000, 4_000_000)).toBe(125);
    expect(percentUsed(10, 0)).toBe(0);
  });
});

describe('the form', () => {
  it('reads the budget as millions of tokens, with a dot or a comma, inside the database bounds', () => {
    expect(budgetFromMillions('4')).toBe(4_000_000);
    expect(budgetFromMillions(' 4.5 ')).toBe(4_500_000);
    expect(budgetFromMillions('0,25')).toBe(250_000);
    expect(budgetFromMillions('0.01')).toBe(10_000);
    expect(budgetFromMillions('0.001')).toBeNull();   // under 10,000 tokens
    expect(budgetFromMillions('abc')).toBeNull();
    expect(budgetFromMillions('')).toBeNull();
    expect(budgetFromMillions('-3')).toBeNull();
    expect(budgetFromMillions('2000000')).toBeNull();  // over a trillion tokens
  });
  it('writes a saved budget back as millions', () => {
    expect(toMillions(4_000_000)).toBe('4');
    expect(toMillions(4_500_000)).toBe('4.5');
  });
  it('reads runs as a whole number from 1 to 1000', () => {
    expect(runsFromText('12')).toBe(12);
    expect(runsFromText('1000')).toBe(1000);
    expect(runsFromText('0')).toBeNull();
    expect(runsFromText('1001')).toBeNull();
    expect(runsFromText('2.5')).toBeNull();
    expect(runsFromText('')).toBeNull();
  });
});

describe('runs today against the cap', () => {
  it('is ok, near from 80%, full at the cap', () => {
    expect(runsState(3, 12)).toBe('ok');
    expect(runsState(10, 12)).toBe('near');
    expect(runsState(12, 12)).toBe('full');
    expect(runsState(13, 12)).toBe('full');
    expect(runsState(0, 0)).toBe('full');
  });
});

describe('normalizeStatus', () => {
  it('turns text numbers into numbers and keeps each agent', () => {
    const st = normalizeStatus({ daily_token_budget: '4000000', warn_percent: 80, per_agent_daily_runs: 12, enabled: true, timezone: 'Africa/Lagos', day_start: '2026-11-28T23:00:00Z', tokens_today: '1234', agents: [{ agent_id: 'a', runs_today: '2', run_limit: 20 }, { nope: 1 }] });
    expect(st).toMatchObject({ daily_token_budget: 4_000_000, tokens_today: 1234, enabled: true });
    expect(st?.agents).toEqual([{ agent_id: 'a', runs_today: 2, run_limit: 20 }]);
  });
  it('is null for anything that is not a status', () => {
    expect(normalizeStatus(null)).toBeNull();
    expect(normalizeStatus({})).toBeNull();
    expect(normalizeStatus('x')).toBeNull();
  });
});

import { agentLimitView, type LimitsStatus } from '../limits';

describe('an agent\'s effective daily run limit', () => {
  const status = (over: Partial<LimitsStatus> = {}): LimitsStatus => ({ daily_token_budget: 4_000_000, warn_percent: 80, per_agent_daily_runs: 12, enabled: true, timezone: 'UTC', day_start: '', tokens_today: 0, agents: [{ agent_id: 'cfo', runs_today: 3, run_limit: 20 }, { agent_id: 'a2', runs_today: 12, run_limit: 12 }, { agent_id: 'a3', runs_today: 3, run_limit: 12 }], ...over });

  it('shows runs against the database limit (the CFO has more), not "No run limit"', () => {
    const v = agentLimitView(status(), 'a3');
    expect(v).toMatchObject({ kind: 'limit', runs: 3, limit: 12, state: 'ok', headline: 'Runs today 3 of 12', line: 'Daily limit not reached' });
    expect(agentLimitView(status(), 'cfo').headline).toBe('Runs today 3 of 20');
  });

  it('says held back once the daily limit is reached', () => {
    expect(agentLimitView(status(), 'a2')).toMatchObject({ state: 'full', line: 'Held back: daily limit reached' });
  });

  it('uses the default for an agent that has not run yet', () => {
    expect(agentLimitView(status(), 'new')).toMatchObject({ runs: 0, limit: 12, headline: 'Runs today 0 of 12' });
  });

  it('says limits are off when they are, and never claims a number it cannot read', () => {
    expect(agentLimitView(status({ enabled: false }), 'a3')).toMatchObject({ kind: 'off', limit: null, line: 'Limits are off: nothing is held back' });
    const unknown = agentLimitView(null, 'a3', null);
    expect(unknown.kind).toBe('unknown');
    expect(unknown.headline).toBe('Run limit unknown');
    expect(agentLimitView(null, 'a3', 8).headline).toBe('Up to 8 runs a day');
  });
});
