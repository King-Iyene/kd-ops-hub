import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HqData } from '../useHq';

vi.mock('../DaemonHealth', () => ({ DaemonHealthCard: () => <div>health-card</div> }));
vi.mock('../SetupDownload', () => ({ SetupDownload: () => <div>setup-download</div> }));
vi.mock('../DaemonSetupGuide', () => ({ DaemonSetupGuide: () => <div>setup-guide</div> }));
vi.mock('../ClaudeAccounts', () => ({ ClaudeAccountsCard: () => <div>accounts-card</div> }));
vi.mock('../../components/CliqHub', () => ({ CliqHub: () => <div>cliq-hub</div> }));
vi.mock('../../components/DaemonKeys', () => ({ DaemonKeys: () => <div>daemon-keys</div> }));
vi.mock('../../components/OfficeViewers', () => ({ OfficeViewers: () => <div>office-viewers</div> }));
vi.mock('../../useCrew', () => ({ useCrewPrivate: () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() }) }));
vi.mock('../pause', () => ({ usePausedIds: () => new Set<string>() }));

import { SettingsView } from '../SettingsView';

const data = { agents: [] } as unknown as HqData;

describe('Settings, as its own module', () => {
  it('opens on the agents’ computer: health, the one-click setup, the plain guide, advanced keys', () => {
    render(<SettingsView data={data} sub="computer" onSub={vi.fn()} />);
    const text = document.body.textContent ?? '';
    const order = ['health-card', 'setup-download', 'setup-guide', 'daemon-keys'].map((t) => text.indexOf(t));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).not.toContain('accounts-card');
  });

  it('has a side menu with every section, and shows one section at a time', () => {
    const onSub = vi.fn();
    const { rerender } = render(<SettingsView data={data} sub="computer" onSub={onSub} />);
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(nav.querySelectorAll('button')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Claude account' }));
    expect(onSub).toHaveBeenCalledWith('account');
    const shows: [Parameters<typeof SettingsView>[0]['sub'], string][] = [['account', 'accounts-card'], ['cliq', 'cliq-hub'], ['office', 'office-viewers'], ['permissions', 'Standing permissions']];
    for (const [sub, text] of shows) {
      rerender(<SettingsView data={data} sub={sub} onSub={onSub} />);
      expect(document.body.textContent).toContain(text);
      expect(document.body.textContent).not.toContain('health-card');
    }
  });
});
