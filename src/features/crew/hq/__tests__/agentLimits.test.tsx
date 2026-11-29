import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LimitsStatus } from '../limits';
import { dayKey } from '../usage';

const mocks = vi.hoisted(() => ({ status: null as unknown, rows: [] as unknown[], usageError: null as unknown }));
vi.mock('../queries', () => ({
  useLimits: () => ({ status: mocks.status }),
  useUsage: () => ({ rows: mocks.rows, isLoading: false, error: mocks.usageError }),
}));

import { AgentLimitBox, AgentRunsLine } from '../AgentLimits';

const status = (agents: LimitsStatus['agents'], enabled = true): LimitsStatus => ({ daily_token_budget: 4_000_000, warn_percent: 80, per_agent_daily_runs: 12, enabled, timezone: 'UTC', day_start: '', tokens_today: 0, agents });
const today = dayKey(new Date());
const row = (agent_id: string, day: string, tokens: number) => ({ agent_id, day, runs: 2, input_tokens: tokens, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: null });

describe('the Limits box in an agent profile', () => {
  it('shows the effective limit, today\'s and the week\'s tokens, and that the limit is not reached', () => {
    mocks.status = status([{ agent_id: 'a1', runs_today: 3, run_limit: 12 }]);
    mocks.rows = [row('a1', today, 120_000), row('a1', dayKey(new Date(Date.now() - 3 * 86_400_000)), 420_000)];
    mocks.usageError = null;
    render(<AgentLimitBox agentId="a1" privateMax={null} maxPending={20} />);
    expect(screen.getByText('Runs today 3 of 12')).toBeTruthy();
    expect(screen.queryByText('No run limit')).toBeNull();
    expect(document.body.textContent).toContain('Tokens today 120k');
    expect(document.body.textContent).toContain('7 days 540k');
    expect(screen.getByRole('status').textContent).toBe('Daily limit not reached');
  });

  it('says it is held back when the daily limit is reached', () => {
    mocks.status = status([{ agent_id: 'a1', runs_today: 12, run_limit: 12 }]);
    mocks.rows = [];
    render(<AgentLimitBox agentId="a1" privateMax={null} maxPending={20} />);
    expect(screen.getByRole('status').textContent).toBe('Held back: daily limit reached');
  });

  it('never says "No run limit" when the live status cannot be read', () => {
    mocks.status = null;
    mocks.rows = [];
    render(<AgentLimitBox agentId="a1" privateMax={null} maxPending={20} />);
    expect(screen.getByText('Run limit unknown')).toBeTruthy();
  });
});

describe('the runs line on an agent card', () => {
  it('shows runs of the cap, and a held-back chip only when it is full', () => {
    mocks.status = status([{ agent_id: 'a1', runs_today: 20, run_limit: 20 }, { agent_id: 'a2', runs_today: 1, run_limit: 12 }]);
    const { unmount } = render(<AgentRunsLine agentId="a1" />);
    expect(screen.getByText('Runs today 20 of 20')).toBeTruthy();
    expect(screen.getByText('Held back: daily limit reached')).toBeTruthy();
    unmount();
    render(<AgentRunsLine agentId="a2" />);
    expect(screen.getByText('Runs today 1 of 12')).toBeTruthy();
    expect(screen.queryByText(/Held back/)).toBeNull();
  });

  it('shows nothing when limits are off or unreadable', () => {
    mocks.status = status([], false);
    const { container, unmount } = render(<AgentRunsLine agentId="a1" />);
    expect(container.textContent).toBe('');
    unmount();
    mocks.status = null;
    expect(render(<AgentRunsLine agentId="a1" />).container.textContent).toBe('');
  });
});
