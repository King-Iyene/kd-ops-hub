import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DaemonHealth } from '../../useCrew';

const mocks = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown }));
vi.mock('../../useCrew', () => ({ useDaemonHealth: () => ({ data: mocks.data, error: mocks.error }) }));

import { DaemonHealthCard } from '../DaemonHealth';

const agents = (o: Record<string, string>) => Object.entries(o).map(([slug, state]) => ({ slug, name: slug === 'finance_head' ? 'Charles Bennett' : 'Hale Stone', state }));
const set = (h: DaemonHealth) => { mocks.data = h; };

describe('the "Is the PC working?" card at the top of Settings', () => {
  beforeEach(() => { mocks.error = null; });

  it('says no PC has connected yet', () => {
    set({ reported: false });
    render(<DaemonHealthCard />);
    expect(screen.getByText('Not connected')).toBeTruthy();
  });

  it('is green when the PC is connected and every key works', () => {
    set({ reported: true, seconds_ago: 20, commit: 'abc1234', host: 'KING-PC', agents: agents({ cfo: 'ok', finance_head: 'ok' }) });
    render(<DaemonHealthCard />);
    expect(screen.getByText('All good')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.body.textContent).toContain('Daemon version abc1234');
  });

  it('names the agent whose key is rejected and says how to fix it', () => {
    set({ reported: true, seconds_ago: 30, commit: 'abc1234', host: 'KING-PC', agents: agents({ cfo: 'ok', finance_head: 'rejected' }) });
    render(<DaemonHealthCard />);
    expect(screen.getByText('Needs attention')).toBeTruthy();
    expect(screen.getByText('Charles: key rejected')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Download keys for the PC');
    expect(screen.getByRole('alert').textContent).toContain('No restart');
  });

  it('says the PC is not connected when it has not reported for a long time', () => {
    set({ reported: true, seconds_ago: 7200, host: 'KING-PC', agents: agents({ cfo: 'ok' }) });
    render(<DaemonHealthCard />);
    expect(screen.getByText('PC not connected')).toBeTruthy();
    expect(document.body.textContent).toContain('2 hours ago');
  });
});
