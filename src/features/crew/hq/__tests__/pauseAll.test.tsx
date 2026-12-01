import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
let pausedRows: { id: string; paused: boolean }[] = [];
vi.mock('../../crewDb', () => ({ cdb: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../components/PauseToggle', () => ({ usePausedAgents: () => ({ data: pausedRows }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { PauseAllButton } from '../PauseAll';
import { pauseTargets } from '../pauseTargets';

const agents = [{ id: 'a1', name: 'Hale' }, { id: 'a2', name: 'Arthur' }, { id: 'a3', name: 'Charlotte' }];
const show = () => render(<QueryClientProvider client={new QueryClient()}><PauseAllButton agents={agents} /></QueryClientProvider>);

beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ error: null }); pausedRows = []; vi.restoreAllMocks(); });

describe('pause all agents', () => {
  it('only touches the agents that are not already in the wanted state', () => {
    expect(pauseTargets(agents, new Set(['a2']), true)).toEqual(['a1', 'a3']);
    expect(pauseTargets(agents, new Set(['a2']), false)).toEqual(['a2']);
    expect(pauseTargets(agents, new Set(), false)).toEqual([]);
  });

  it('pauses every running agent with one click', async () => {
    pausedRows = [{ id: 'a2', paused: true }];
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Pause all agents' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(rpc).toHaveBeenCalledWith('crew_set_paused', { p_agent: 'a1', p_paused: true });
    expect(rpc).toHaveBeenCalledWith('crew_set_paused', { p_agent: 'a3', p_paused: true });
  });

  it('turns into Resume all when everyone is paused, and asks first because resuming uses tokens', async () => {
    pausedRows = agents.map((a) => ({ id: a.id, paused: true }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    show();
    const btn = screen.getByRole('button', { name: 'Resume all agents' });
    fireEvent.click(btn);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(rpc).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(btn);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    expect(rpc).toHaveBeenCalledWith('crew_set_paused', { p_agent: 'a1', p_paused: false });
  });

  it('shows nothing when there are no agents', () => {
    const { container } = render(<QueryClientProvider client={new QueryClient()}><PauseAllButton agents={[]} /></QueryClientProvider>);
    expect(container.textContent).toBe('');
  });
});
