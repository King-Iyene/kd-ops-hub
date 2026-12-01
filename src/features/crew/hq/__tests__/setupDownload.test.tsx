import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const saved: { name: string; text: string }[] = [];
const issue = vi.fn(async ({ slug }: { slug: string }) => 'crew_' + (slug === 'cfo' ? 'a' : 'b').repeat(48));
vi.mock('../../useCrew', () => ({
  useCrewAgents: () => ({ data: [{ slug: 'cfo' }, { slug: 'finance_head' }] }),
  useIssueToken: () => ({ mutateAsync: issue }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../../agentInstaller', async (orig) => ({ ...(await orig<typeof import('../../agentInstaller')>()), saveTextFile: (name: string, text: string) => { saved.push({ name, text }); } }));

import { SetupDownload } from '../SetupDownload';

describe('Settings: the one-click setup', () => {
  Object.defineProperty(window, 'location', { value: { ...window.location, origin: 'https://ops.example.com' }, writable: true });
  it('makes a fresh key for every agent and downloads ONE setup file with them inside', async () => {
    render(<SetupDownload />);
    fireEvent.click(screen.getByRole('button', { name: /Set up a computer/ }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(issue).toHaveBeenCalledTimes(2);
    expect(saved[0].name).toBe('KDOps-Agents-Setup.cmd');
    expect(saved[0].text).toContain('KEY_CFO=crew_a');
    expect(saved[0].text).toContain('KEY_FINANCE_HEAD=crew_b');
    expect(saved[0].text).toContain('/agent-files/');
  });
  it('offers the stop file for an old computer, which deletes nothing', () => {
    render(<SetupDownload />);
    fireEvent.click(screen.getByRole('button', { name: /Download the stop file/ }));
    const f = saved.find((x) => x.name === 'KDOps-Agents-Stop.cmd');
    expect(f?.text).toContain('Unregister-ScheduledTask');
    expect(f?.text).not.toMatch(/Remove-Item/);
  });
});
