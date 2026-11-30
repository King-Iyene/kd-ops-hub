import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ data: { active: null as string | null, accounts: [] as { id: string; name: string; profile: string }[] }, add: vi.fn(), use: vi.fn(), remove: vi.fn() }));
vi.mock('../../useCrew', () => ({
  useClaudeAccounts: () => ({ data: mocks.data, error: null }),
  useAddClaudeAccount: () => ({ mutate: mocks.add, isPending: false }),
  useUseClaudeAccount: () => ({ mutate: mocks.use, isPending: false }),
  useRemoveClaudeAccount: () => ({ mutate: mocks.remove, isPending: false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { ClaudeAccountsCard, accountKey } from '../ClaudeAccounts';

describe('the Claude accounts card', () => {
  beforeEach(() => { mocks.add.mockReset(); mocks.use.mockReset(); mocks.remove.mockReset(); mocks.data = { active: null, accounts: [{ id: 'a1', name: 'Second', profile: 'second' }] }; });

  it('makes a safe key from a name', () => {
    expect(accountKey('My Second Account!')).toBe('my-second-account');
    expect(accountKey('  1st  ')).toBe('st');
    expect(accountKey('../x')).toBe('x');
  });

  it('shows the PC login in use, and writes nothing until a button is pressed', () => {
    render(<ClaudeAccountsCard />);
    expect(screen.getByText('In use')).toBeTruthy();
    expect(mocks.use).not.toHaveBeenCalled();
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it('switches the account everyone uses, and back to the PC login', () => {
    render(<ClaudeAccountsCard />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Use this' })[0]);
    expect(mocks.use.mock.calls[0][0]).toBe('a1');
    mocks.data = { ...mocks.data, active: 'a1' };
    render(<ClaudeAccountsCard />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Use this' }).at(-1)!);
    expect(mocks.use.mock.calls.at(-1)![0]).toBeNull();
  });

  it('adds an account with its key and tells how to sign it in on the PC', () => {
    render(<ClaudeAccountsCard />);
    fireEvent.change(screen.getByLabelText('New account name'), { target: { value: 'Work Two' } });
    expect(document.body.textContent).toContain('--login work-two');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(mocks.add.mock.calls[0][0]).toEqual({ name: 'Work Two', profile: 'work-two' });
  });
});
