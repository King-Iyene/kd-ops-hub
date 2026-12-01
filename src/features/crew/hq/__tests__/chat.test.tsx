import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CrewMessage } from '../../crewDb';
import { chatRows, chatStatus, dayLabel, isNearBottom, scrollAction } from '../chatLayout';

const NOW = new Date(2026, 10, 28, 15, 0, 0);
const at = (daysAgo: number, h: number, min = 0) => new Date(2026, 10, 28 - daysAgo, h, min, 0).toISOString();
const msg = (id: string, from: string | null, created_at: string, body = id, kind: CrewMessage['kind'] = 'message'): CrewMessage => ({ id, thread_id: 't', from_agent: from, to_agent: from === null ? 'a1' : null, to_owner: from !== null, kind, body, ref_proposal: null, ref_order: null, created_at, read_at: null });

describe('day separators and grouping', () => {
  it('labels Today and Yesterday, and a weekday and date for older days', () => {
    expect(dayLabel(new Date(at(0, 9)), NOW)).toBe('Today');
    expect(dayLabel(new Date(at(1, 22)), NOW)).toBe('Yesterday');
    expect(dayLabel(new Date(at(5, 9)), NOW)).not.toMatch(/^(Today|Yesterday)$/);
  });

  it('puts a separator wherever the day changes', () => {
    const rows = chatRows([msg('a', 'x', at(1, 10)), msg('b', null, at(1, 11)), msg('c', 'x', at(0, 9))], NOW);
    expect(rows.filter((r) => r.kind === 'day').map((r) => (r as { label: string }).label)).toEqual(['Yesterday', 'Today']);
    expect(rows.map((r) => r.kind)).toEqual(['day', 'msg', 'msg', 'day', 'msg']);
  });

  it('groups consecutive messages from the same side a few minutes apart, and only the last of a group shows its time', () => {
    const rows = chatRows([msg('a', 'x', at(0, 9, 0)), msg('b', 'x', at(0, 9, 2)), msg('c', 'x', at(0, 9, 4)), msg('d', null, at(0, 9, 5))], NOW);
    const m = rows.filter((r) => r.kind === 'msg') as Extract<(typeof rows)[number], { kind: 'msg' }>[];
    expect(m.map((r) => [r.first, r.last])).toEqual([[true, false], [false, false], [false, true], [true, true]]);
    expect(m.map((r) => r.mine)).toEqual([false, false, false, true]);
  });

  it('starts a new group after a long pause, and when the side changes back', () => {
    const rows = chatRows([msg('a', 'x', at(0, 9, 0)), msg('b', 'x', at(0, 9, 30)), msg('c', null, at(0, 9, 31)), msg('d', 'x', at(0, 9, 32))], NOW);
    const m = rows.filter((r) => r.kind === 'msg') as Extract<(typeof rows)[number], { kind: 'msg' }>[];
    expect(m.map((r) => r.first)).toEqual([true, true, true, true]);
  });
});

describe('scrolling', () => {
  it('knows when the reader is near the bottom', () => {
    expect(isNearBottom({ scrollTop: 800, clientHeight: 200, scrollHeight: 1000 })).toBe(true);
    expect(isNearBottom({ scrollTop: 760, clientHeight: 200, scrollHeight: 1000 })).toBe(true);   // 40px away
    expect(isNearBottom({ scrollTop: 100, clientHeight: 200, scrollHeight: 1000 })).toBe(false);
  });

  it('opens on the newest; scrolls down for his own message or when near the bottom; otherwise offers the pill; ignores no change', () => {
    expect(scrollAction({ opened: true, prevCount: 0, nextCount: 20, lastIsMine: false, nearBottom: false })).toBe('bottom');
    expect(scrollAction({ opened: false, prevCount: 20, nextCount: 21, lastIsMine: true, nearBottom: false })).toBe('bottom');
    expect(scrollAction({ opened: false, prevCount: 20, nextCount: 21, lastIsMine: false, nearBottom: true })).toBe('bottom');
    expect(scrollAction({ opened: false, prevCount: 20, nextCount: 21, lastIsMine: false, nearBottom: false })).toBe('pill');
    expect(scrollAction({ opened: false, prevCount: 21, nextCount: 21, lastIsMine: false, nearBottom: false })).toBe('none');
  });
});

describe('the status line above the box', () => {
  it('says nothing until he has written, then follows his last message, and says Replied once the agent writes back', () => {
    expect(chatStatus([msg('a', 'x', at(0, 9))], 'idle', 'Hale')).toBeNull();
    const mine = msg('m', null, new Date().toISOString());
    expect(chatStatus([mine], 'queued', 'Hale')).toEqual({ text: 'Queued: waking up', tone: 'warn' });
    expect(chatStatus([mine], 'working', 'Hale')?.text).toBe('Working on it');
    expect(chatStatus([mine], 'idle', 'Hale')?.text).toMatch(/^Sent just now: Hale reads it/);
    const reply = msg('r', 'x', new Date(Date.now() + 1000).toISOString());
    expect(chatStatus([mine, reply], 'idle', 'Hale')).toMatchObject({ tone: 'ok' });
    expect(chatStatus([mine, reply], 'idle', 'Hale')?.text).toMatch(/^Replied/);
  });
});

// ── the component ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
import { ChatThread } from '../ChatThread';

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get() { return 1000; } });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return 200; } });
});
afterEach(() => vi.restoreAllMocks());

const props = { firstName: 'Hale', sending: false, pickup: 'idle' as const, onSend: vi.fn() };
const log = () => screen.getByRole('log') as HTMLElement;

describe('ChatThread', () => {
  const t = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.toISOString(); };
  const three = [msg('a', 'x', t(1)), msg('b', null, t(2)), msg('c', 'x', t(3))];

  it('opens scrolled to the newest message, with day separators and the box present', () => {
    render(<ChatThread {...props} thread={three} />);
    expect(log().scrollTop).toBe(1000);
    expect(screen.getByRole('separator').textContent).toBe('Today');
    expect(screen.getByLabelText('Message Hale')).toBeTruthy();
  });

  it('a new message while he has scrolled up shows "New messages" and does not move him; the button jumps to the latest', () => {
    const { rerender } = render(<ChatThread {...props} thread={three} />);
    log().scrollTop = 0;
    fireEvent.scroll(log());
    rerender(<ChatThread {...props} thread={[...three, msg('d', 'x', t(4))]} />);
    expect(screen.getByRole('button', { name: /New messages/ })).toBeTruthy();
    expect(log().scrollTop).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: /New messages/ }));
    expect(log().scrollTop).toBe(1000);
    expect(screen.queryByRole('button', { name: /New messages/ })).toBeNull();
  });

  it('his own message scrolls to the bottom even when he was reading old ones', () => {
    const { rerender } = render(<ChatThread {...props} thread={three} />);
    log().scrollTop = 0;
    fireEvent.scroll(log());
    rerender(<ChatThread {...props} thread={[...three, msg('e', null, t(4))]} />);
    expect(log().scrollTop).toBe(1000);
    expect(screen.queryByRole('button', { name: /New messages/ })).toBeNull();
  });

  it('Send is disabled until there is text; Enter sends (Shift+Enter does not); the box is cleared by the caller', () => {
    const onSend = vi.fn((_t: string, clear: () => void) => clear());
    render(<ChatThread {...props} onSend={onSend} thread={three} />);
    const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    const box = screen.getByLabelText('Message Hale') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Run payroll early' } });
    expect(send.disabled).toBe(false);
    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onSend.mock.calls[0][0]).toBe('Run payroll early');
    expect(box.value).toBe('');
  });
});
