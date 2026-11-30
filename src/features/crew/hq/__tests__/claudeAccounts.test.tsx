import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Acc = { id: string; name: string; profile: string; email?: string; signed_in?: boolean; signed_in_as?: string; checked_at?: string; login_pending?: boolean };
const mocks = vi.hoisted(() => ({ data: { active: null as string | null, accounts: [] as Acc[] }, add: vi.fn(), use: vi.fn(), remove: vi.fn(), login: vi.fn() }));
vi.mock('../../useCrew', () => ({
  useClaudeAccounts: () => ({ data: mocks.data, error: null }),
  useAddClaudeAccount: () => ({ mutate: mocks.add, isPending: false }),
  useUseClaudeAccount: () => ({ mutate: mocks.use, isPending: false }),
  useRemoveClaudeAccount: () => ({ mutate: mocks.remove, isPending: false }),
  useRequestClaudeLogin: () => ({ mutate: mocks.login, isPending: false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { ClaudeAccountsCard, accountKey } from '../ClaudeAccounts';

const acc = (over: Partial<Acc> = {}): Acc => ({ id: 'a1', name: 'NDI Account', profile: 'ndi-account', email: 'ndi@example.org', signed_in: false, ...over });

describe('the Claude accounts card', () => {
  beforeEach(() => { mocks.add.mockReset(); mocks.use.mockReset(); mocks.remove.mockReset(); mocks.login.mockReset(); mocks.data = { active: null, accounts: [acc()] }; });

  it('makes a safe key from a name', () => {
    expect(accountKey('My Second Account!')).toBe('my-second-account');
    expect(accountKey('../x')).toBe('x');
  });

  it('shows the PC login in use, an account that is not signed in, and writes nothing on its own', () => {
    render(<ClaudeAccountsCard />);
    expect(screen.getByText('In use')).toBeTruthy();
    expect(screen.getByText('Not signed in')).toBeTruthy();
    expect(mocks.use).not.toHaveBeenCalled();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it('cannot switch to an account that is not signed in', () => {
    render(<ClaudeAccountsCard />);
    expect((screen.getByRole('button', { name: 'Use NDI Account' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('presses Sign in to open the login on the PC, and says in words what happened (a toast can be missed)', () => {
    render(<ClaudeAccountsCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in NDI Account' }));
    expect(mocks.login.mock.calls[0][0]).toBe('a1');
    expect(screen.getByRole('status').textContent).toContain('Sending the sign-in request');
    mocks.login.mock.calls[0][1].onSuccess();
  });

  it('shows the error in the card when the request cannot be sent', async () => {
    render(<ClaudeAccountsCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in NDI Account' }));
    mocks.login.mock.calls[0][1].onError(new Error('permission denied'));
    expect(await screen.findByText(/Could not send the request: permission denied/)).toBeTruthy();
  });

  it('says it is waiting for the login on the PC, and that the PC has not answered when the daemon is silent', () => {
    mocks.data = { active: null, accounts: [acc({ login_pending: true })] };
    render(<ClaudeAccountsCard />);
    expect(screen.getByText(/Waiting for you to log in on the PC/)).toBeTruthy();
    expect(document.body.textContent).toContain('The PC has not answered yet');
  });

  it('once signed in shows who, allows Use this, and switches', () => {
    mocks.data = { active: null, accounts: [acc({ signed_in: true, signed_in_as: 'ndi@example.org', checked_at: new Date().toISOString() })] };
    render(<ClaudeAccountsCard />);
    expect(screen.getByText('Signed in as ndi@example.org')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use NDI Account' }));
    expect(mocks.use.mock.calls[0][0]).toBe('a1');
  });

  it('warns when the chosen account is not signed in (the agents are still on the normal login)', () => {
    mocks.data = { active: 'a1', accounts: [acc()] };
    render(<ClaudeAccountsCard />);
    expect(screen.getByRole('alert').textContent).toContain('still on the PC');
  });

  it('adds an account with its key and email', () => {
    render(<ClaudeAccountsCard />);
    fireEvent.change(screen.getByLabelText('New account name'), { target: { value: 'Work Two' } });
    fireEvent.change(screen.getByLabelText('Email for the new account'), { target: { value: 'w@x.co' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(mocks.add.mock.calls[0][0]).toEqual({ name: 'Work Two', profile: 'work-two', email: 'w@x.co' });
  });
});
