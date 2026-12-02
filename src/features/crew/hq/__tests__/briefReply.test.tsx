import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../pause', () => ({ usePausedIds: () => new Set<string>() }));
vi.mock('../Receipts', () => ({ PickupChip: () => <span>pickup-chip</span> }));
vi.mock('../hooks', () => ({ useLatestRuns: () => ({ byAgent: new Map() }) }));
vi.mock('../../useCrew', () => ({ useCrewChannel: () => ({ data: [] }), useServerDismissals: () => ({ server: [], ready: true, save: () => {}, restore: () => {} }) }));
vi.mock('@/features/office/AvatarFace', () => ({ AvatarFace: () => <span /> }));

import { Brief } from '../TodayView';

const hale = { id: 'a1', slug: 'cfo', name: 'Hale Stone', title: 'Chief of Staff', active: true, status: 'idle' } as never;
const brief = { id: 'b1', from_agent: 'a1', to_owner: true, kind: 'brief', body: 'Old brief', created_at: '2026-11-29T08:00:00Z', read_at: '2026-11-29T09:00:00Z' };
const mk = (messages: unknown[], send = vi.fn((_a: string, _b: string, _c: string, done?: () => void) => done?.())) => {
  const data = { agents: [hale], byId: new Map([['a1', hale]]), messages } as never;
  return { send, ui: <Brief data={data} onSend={{ send, sending: false, markUpdateRead: vi.fn() } as never} /> };
};

describe('the Today brief reply box', () => {
  it('confirms the message was sent and says Hale is on it, instead of going silent', () => {
    const { ui, send } = mk([brief]);
    render(ui);
    const box = screen.getByLabelText('Message Hale');
    fireEvent.change(box, { target: { value: 'status?' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(send).toHaveBeenCalledWith('a1', 'status?', 'brief', expect.any(Function), []);
    expect(screen.getByRole('status').textContent).toContain('Sent. Hale is on it');
    expect(screen.getByRole('status').textContent).toContain('The answer will appear here');
  });
  it('shows Hale\'s answer under the box once it arrives, but not an older message', () => {
    const old = { id: 'm0', from_agent: 'a1', to_owner: true, kind: 'reply', body: 'Earlier answer', created_at: '2026-11-29T07:00:00Z', read_at: null };
    const fresh = { id: 'm1', from_agent: 'a1', to_owner: true, kind: 'reply', body: 'Fresh answer from Hale', created_at: '2999-01-01T00:00:00Z', read_at: null };
    const { ui } = mk([brief, old, fresh]);
    render(ui);
    const box = screen.getByLabelText('Message Hale');
    fireEvent.change(box, { target: { value: 'hello' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(document.body.textContent).toContain('Fresh answer from Hale');
    expect(document.body.textContent).not.toContain('Earlier answer');
  });
});

describe('an old brief is not shown as today\'s brief', () => {
  it('hides a brief older than a day behind "Show the old brief" and offers to ask for a fresh one', () => {
    const { ui, send } = mk([{ ...brief, created_at: new Date(Date.now() - 48 * 3600_000).toISOString() }]);
    render(ui);
    expect(screen.queryByText('Old brief')).toBeNull();
    expect(document.body.textContent).toContain('No brief yet today');
    fireEvent.click(screen.getByRole('button', { name: /Ask Hale for today/ }));
    expect(send).toHaveBeenCalledWith('a1', expect.stringContaining('daily brief now'), 'brief', expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Show the old brief' }));
    expect(screen.getByText('Old brief')).toBeTruthy();
  });
  it('shows a fresh brief straight away', () => {
    const { ui } = mk([{ ...brief, created_at: new Date(Date.now() - 3 * 3600_000).toISOString() }]);
    render(ui);
    expect(screen.getByText('Old brief')).toBeTruthy();
  });
});

describe('Shift+Enter is a new line, never a send', () => {
  it('does not send the Today brief reply on Shift+Enter, and sends on plain Enter', () => {
    const { ui, send } = mk([brief]);
    render(ui);
    const box = screen.getByLabelText('Message Hale');
    fireEvent.change(box, { target: { value: 'line one' } });
    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
    expect(send).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('Done with this brief', () => {
  it('clears the brief and never brings an older one back in its place', () => {
    const older = { ...brief, id: 'b0', body: 'Yesterday brief', created_at: new Date(Date.now() - 20 * 3600_000).toISOString() };
    const newest = { ...brief, id: 'b1', body: 'Newest brief', created_at: new Date(Date.now() - 2 * 3600_000).toISOString() };
    const answer = { id: 'm1', from_agent: 'a1', to_owner: true, kind: 'reply', body: 'Here is my answer', created_at: new Date(Date.now() - 3600_000).toISOString(), read_at: null };
    const { ui } = mk([older, newest, answer]);
    localStorage.clear();
    render(ui);
    expect(screen.getByText('Newest brief')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Done with this brief/ }));
    expect(screen.queryByText('Newest brief')).toBeNull();
    expect(screen.queryByText('Yesterday brief')).toBeNull();
    expect(document.body.textContent).toContain('You marked this brief done');
  });
});
