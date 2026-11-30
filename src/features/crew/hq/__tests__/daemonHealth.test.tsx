import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DaemonHealth } from '../../useCrew';

const mocks = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown }));
vi.mock('../../useCrew', () => ({ useDaemonHealth: () => ({ data: mocks.data, error: mocks.error }) }));

import { DaemonBanner } from '../DaemonBanner';
import { DaemonHealthCard } from '../DaemonHealth';

const agents = (o: Record<string, string>) => Object.entries(o).map(([slug, state]) => ({ slug, name: slug === 'finance_head' ? 'Charles Bennett' : 'Hale Stone', state }));
const good = (over: Partial<DaemonHealth> = {}): DaemonHealth => ({ reported: true, seconds_ago: 20, commit: 'abc1234', host: 'KING-PC', pcs: ['KING-PC'], events: [], limit: null, queue: { waiting: 0, oldest_minutes: 0, failed_24h: 0 }, agents: agents({ cfo: 'ok', finance_head: 'ok' }), ...over });
const set = (h: DaemonHealth) => { mocks.data = h; };

describe('the "Is the PC working?" card', () => {
  beforeEach(() => { mocks.error = null; });

  it('is green when the PC is connected and nothing is wrong', () => {
    set(good());
    render(<DaemonHealthCard />);
    expect(screen.getByText('All good')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Problems' })).toBeNull();
    expect(document.body.textContent).toContain('Daemon version abc1234');
  });

  it('lists a rejected key with why and what to do', () => {
    set(good({ agents: agents({ cfo: 'ok', finance_head: 'rejected' }) }));
    render(<DaemonHealthCard />);
    expect(screen.getByText('Needs attention')).toBeTruthy();
    expect(screen.getByText('Charles\u2019s key is rejected')).toBeTruthy();
    expect(document.body.textContent).toContain('Download keys for the PC');
    expect(document.body.textContent).toContain('no restart');
  });

  it('shows the Claude limit and the real error message under Details', () => {
    set(good({ limit: { at: new Date().toISOString(), resets_at: new Date(Date.now() + 7200_000).toISOString(), text: 'Claude AI usage limit reached' } }));
    render(<DaemonHealthCard />);
    expect(screen.getByText('Your Claude plan limit is reached')).toBeTruthy();
    expect(screen.getByText('Claude AI usage limit reached')).toBeTruthy();
  });

  it('says the PC is not connected when it has gone quiet', () => {
    set(good({ seconds_ago: 7200 }));
    render(<DaemonHealthCard />);
    expect(screen.getByText('The PC is not connected')).toBeTruthy();
  });
});

describe('the banner at the top of Crew HQ', () => {
  it('shows nothing when all is well, and the most serious problem when not', () => {
    set(good());
    const { container, unmount } = render(<DaemonBanner />);
    expect(container.textContent).toBe('');
    unmount();
    set(good({ limit: { at: new Date().toISOString(), resets_at: null, text: 'limit' } }));
    render(<DaemonBanner onOpen={() => undefined} />);
    expect(screen.getByRole('alert').textContent).toContain('Your Claude plan limit is reached');
    expect(screen.getByRole('button', { name: 'What to do' })).toBeTruthy();
  });
});
