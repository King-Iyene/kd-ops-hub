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

describe('Settings, in sections', () => {
  it('starts with the agents’ computer (health, the one-click setup, the plain guide, advanced keys), then the Claude account, then the rest', () => {
    render(<SettingsView data={data} />);
    const text = document.body.textContent ?? '';
    const order = ['health-card', 'setup-download', 'setup-guide', 'daemon-keys', 'accounts-card', 'cliq-hub', 'office-viewers', 'Standing permissions'].map((t) => text.indexOf(t));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('has a jump bar to every section', () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) { scrolled.push(this.id); };
    render(<SettingsView data={data} />);
    const nav = screen.getByRole('navigation', { name: 'Jump to a section' });
    expect(nav.querySelectorAll('button')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Claude account' }));
    expect(scrolled).toContain('settings-account');
    for (const id of ['settings-pc', 'settings-account', 'settings-cliq', 'settings-office', 'settings-permissions']) expect(document.getElementById(id)).toBeTruthy();
  });
});
