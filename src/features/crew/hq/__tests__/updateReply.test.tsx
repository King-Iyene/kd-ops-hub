import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrewAgent, CrewMessage } from '../../crewDb';
import type { HqActions } from '../actions';
import type { HqData } from '../useHq';

const agent = (id: string, slug: string, name: string, active = true): CrewAgent => ({ id, slug, name, title: 'Head of ' + slug, role: slug, department: 'People', company: 'All', reports_to: null, status: 'idle', activity: '', last_seen_at: null, office_x: null, office_y: null, color: '#6366f1', active });
const margaret = agent('a2', 'people_head', 'Margaret Doyle');
const joan = agent('a3', 'controller', 'Joan Hart');
const sophie = agent('r1', 'fpa', 'Sophie Bell', false);
const byId = new Map([margaret, joan, sophie].map((a) => [a.id, a]));
const msg = (id: string, from: string, kind: CrewMessage['kind'] = 'report', body = 'Weekly report is ready.'): CrewMessage => ({ id, thread_id: 't', from_agent: from, to_agent: null, to_owner: true, kind, body, ref_proposal: null, ref_order: null, created_at: new Date().toISOString(), read_at: null });

vi.mock('../Receipts', () => ({ PickupChip: () => <span>Queued: waking up</span>, SentReceipts: () => null }));
vi.mock('@/features/office/AvatarFace', () => ({ AvatarFace: () => null }));

import { UpdateCard } from '../UpdateCard';

const data = { byId, successor: (a?: CrewAgent) => (a && !a.active ? joan : undefined) } as unknown as HqData;
const mk = () => {
  const send = vi.fn((_id: string, _body: string, _about: string | undefined, done?: () => void) => done?.());
  const markUpdateRead = vi.fn();
  return { actions: { send, markUpdateRead, sending: false } as unknown as HqActions, send, markUpdateRead };
};

beforeEach(() => vi.clearAllMocks());

describe('replying to an update, inline', () => {
  it('has a visible Reply and a Got it; Reply opens a box with Send disabled until there is text', () => {
    const { actions } = mk();
    render(<ul><UpdateCard m={msg('u1', 'a2')} data={data} actions={actions} paused={new Set()} /></ul>);
    expect(screen.getByRole('button', { name: /Got it/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reply/ }));
    const send = screen.getByRole('button', { name: /^Send$/ }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Reply to Margaret'), { target: { value: '   ' } });
    expect(send.disabled).toBe(true);
  });

  it('sends once to the agent who wrote it, marks the update read, clears and closes the box, and shows the sent status', () => {
    const { actions, send, markUpdateRead } = mk();
    render(<ul><UpdateCard m={msg('u1', 'a2')} data={data} actions={actions} paused={new Set()} /></ul>);
    fireEvent.click(screen.getByRole('button', { name: /Reply/ }));
    const box = screen.getByLabelText('Reply to Margaret') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Thanks, send me the draft.' } });
    fireEvent.click(screen.getByRole('button', { name: /^Send$/ }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe('a2');
    expect(send.mock.calls[0][1]).toBe('Thanks, send me the draft.');
    expect(markUpdateRead).toHaveBeenCalledWith(['u1']);
    expect(screen.queryByLabelText('Reply to Margaret')).toBeNull();   // closed and cleared
    expect(screen.getByRole('status').textContent).toContain('Sent: Margaret is on it');
    expect(screen.getByText('Queued: waking up')).toBeTruthy();
  });

  it('Ctrl+Enter sends', () => {
    const { actions, send } = mk();
    render(<ul><UpdateCard m={msg('u1', 'a2')} data={data} actions={actions} paused={new Set()} /></ul>);
    fireEvent.click(screen.getByRole('button', { name: /Reply/ }));
    const box = screen.getByLabelText('Reply to Margaret');
    fireEvent.change(box, { target: { value: 'Yes' } });
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('Got it still just marks it read, without sending anything', () => {
    const { actions, send, markUpdateRead } = mk();
    render(<ul><UpdateCard m={msg('u1', 'a2')} data={data} actions={actions} paused={new Set()} /></ul>);
    fireEvent.click(screen.getByRole('button', { name: /Got it/ }));
    expect(markUpdateRead).toHaveBeenCalledWith(['u1']);
    expect(send).not.toHaveBeenCalled();
  });

  it('for someone who has left, the reply goes to the successor with the old message quoted, never to the retired agent', () => {
    const { actions, send } = mk();
    render(<ul><UpdateCard m={msg('u2', 'r1', 'report', 'The Q3 forecast is attached.')} data={data} actions={actions} paused={new Set()} /></ul>);
    fireEvent.click(screen.getByRole('button', { name: /Reply/ }));
    fireEvent.change(screen.getByLabelText('Reply, sent to Joan'), { target: { value: 'Looks fine.' } });
    fireEvent.click(screen.getByRole('button', { name: /^Send$/ }));
    expect(send.mock.calls[0][0]).toBe('a3');
    expect(send.mock.calls[0][1]).toContain("Sophie Bell's question");
    expect(send.mock.calls[0][1]).toContain('The Q3 forecast is attached.');
    expect(send.mock.calls[0][1]).toContain('Looks fine.');
  });
});
