import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), pending: false }));
vi.mock('../../useCrew', () => ({
  useSetAgentModel: () => ({ mutate: mocks.mutate, isPending: mocks.pending }),
  useClaudeAccounts: () => ({ data: { active: null, accounts: [] } }),
  useSetAgentClaudeAccount: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { AgentModelBox } from '../AgentModel';

const box = (over: Partial<Parameters<typeof AgentModelBox>[0]> = {}) => render(<AgentModelBox agentId="a1" name="Edmund Whitcombe" model="claude-haiku-5-5" effort={null} advisor={null} {...over} />);

describe('the Model box in an agent profile', () => {
  beforeEach(() => { mocks.mutate.mockReset(); mocks.pending = false; });

  it('shows the model and effort that are saved, and writes nothing on its own', () => {
    box();
    expect(screen.getByRole('radio', { name: 'Haiku' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByRole('radio', { name: 'Auto' }).map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true']);   // model Auto is off, effort Auto (not set) is on
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('saves only after a change and only when Save is pressed', () => {
    box({ model: 'claude-sonnet-5-5', effort: 'medium' });
    fireEvent.click(screen.getByRole('radio', { name: 'High' }));
    expect(screen.getByText('Not saved yet')).toBeTruthy();
    expect(mocks.mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(mocks.mutate.mock.calls[0][0]).toEqual({ agentId: 'a1', model: 'claude-sonnet-5-5', effort: 'high' });
  });

  it('can set a different model, and keeps a model that is not in the list selectable', () => {
    box({ model: 'claude-future-9' });
    expect(screen.getByRole('radio', { name: 'claude-future-9' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Opus' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.mutate.mock.calls[0][0]).toMatchObject({ model: 'claude-opus-5-5' });
  });

  it('Auto is a choice, saved as "auto", with a plain explanation', () => {
    box({ model: 'claude-sonnet-5-5' });
    fireEvent.click(screen.getAllByRole('radio', { name: 'Auto' })[0]);
    expect(screen.getByText(/On Auto: the village picks for Edmund/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.mutate.mock.calls[0][0]).toMatchObject({ model: 'auto', effort: '' });
  });
});
