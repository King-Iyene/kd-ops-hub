import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const rpc = vi.fn();
let profile: { id: string; role: string } | null = null;

vi.mock('@/store/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ profile }) }));
vi.mock('../crewDb', () => ({ cdb: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { useCrewOwner, useCrewOwnerState } from '../useCrewOwner';
import { CrewOwnerRoute } from '../CrewOwnerRoute';
import { ALL_NAV, CREW_OWNER_ONLY_TITLES, filterNavByRoleAndPermissions } from '@/lib/navConfig';

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;

beforeEach(() => { rpc.mockReset(); profile = null; });

describe('who is the owner of the Crew', () => {
  it('another Super Admin is not the owner: the database says no, so nothing of the Crew shows', async () => {
    profile = { id: 'other', role: 'super_admin' };
    rpc.mockResolvedValue({ data: false, error: null });
    const { result } = renderHook(() => useCrewOwner(), { wrapper: wrap });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('crew_is_owner'));
    expect(result.current).toBe(false);
  });
  it('the owner is the owner', async () => {
    profile = { id: 'king', role: 'super_admin' };
    rpc.mockResolvedValue({ data: true, error: null });
    const { result } = renderHook(() => useCrewOwner(), { wrapper: wrap });
    await waitFor(() => expect(result.current).toBe(true));
  });
  it('is "not the owner" while the answer is on its way, and when the request fails', async () => {
    profile = { id: 'king', role: 'super_admin' };
    rpc.mockReturnValue(new Promise(() => undefined));
    const a = renderHook(() => useCrewOwnerState(), { wrapper: wrap });
    expect(a.result.current).toEqual({ isOwner: false, loading: true });
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const b = renderHook(() => useCrewOwner(), { wrapper: wrap });
    await new Promise((r) => setTimeout(r, 50));
    expect(b.result.current).toBe(false);
  });
  it('an Admin or an employee never even asks', () => {
    for (const role of ['admin', 'field_staff', 'finance']) {
      profile = { id: 'x', role };
      const { result } = renderHook(() => useCrewOwnerState(), { wrapper: wrap });
      expect(result.current).toEqual({ isOwner: false, loading: false });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('the Crew page', () => {
  const page = () => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/crew']}>
        <Routes>
          <Route path="/" element={<p>home</p>} />
          <Route path="/crew" element={<CrewOwnerRoute><p>the crew</p></CrewOwnerRoute>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  it('opens for the owner', async () => {
    profile = { id: 'king', role: 'super_admin' };
    rpc.mockResolvedValue({ data: true, error: null });
    page();
    expect(await screen.findByText('the crew')).toBeTruthy();
  });
  it('sends another Super Admin home', async () => {
    profile = { id: 'other', role: 'super_admin' };
    rpc.mockResolvedValue({ data: false, error: null });
    page();
    expect(await screen.findByText('home')).toBeTruthy();
    expect(screen.queryByText('the crew')).toBeNull();
  });
});

describe('the menu', () => {
  const titles = (hidden?: ReadonlySet<string>) => filterNavByRoleAndPermissions(ALL_NAV, 'super_admin', null, hidden).map((n) => n.title);
  it('shows Crew and Mailbox to the owner', () => {
    expect(titles()).toEqual(expect.arrayContaining(['Crew', 'Mailbox']));
  });
  it('hides them from every other Super Admin, and only them', () => {
    const t = titles(new Set(CREW_OWNER_ONLY_TITLES));
    expect(t).not.toContain('Crew');
    expect(t).not.toContain('Mailbox');
    expect(t).toContain('Agent'); // the Ops Agent is a different system and is left as it is
    expect(t.length).toBe(titles().length - 2);
  });
});
