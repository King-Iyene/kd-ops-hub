import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrewAgent } from '../../crewDb';
import { ideaReplyBody, isGoAhead } from '../logic';

const agent = (id: string, slug: string, name: string, active = true): CrewAgent => ({ id, slug, name, title: 'Head of ' + slug, role: slug, department: 'People', company: 'All', reports_to: null, status: 'idle', activity: '', last_seen_at: null, office_x: null, office_y: null, color: '#6366f1', active });
const margaret = agent('a5', 'people_head', 'Margaret Doyle');
const joan = agent('a3', 'controller', 'Joan Hart');
const sophie = agent('r1', 'fpa', 'Sophie Bell', false);

const send = vi.hoisted(() => vi.fn());
vi.mock('../actions', () => ({ useHqActions: () => ({ send: (id: string, body: string, about: string | undefined, done?: () => void) => { send(id, body, about); done?.(); }, sending: false }) }));
vi.mock('../../useCrew', () => ({ useCrewAgents: () => ({ data: [margaret, joan] }) }));
vi.mock('../hooks', () => ({ useCrewAllAgents: () => ({ data: [margaret, joan, sophie] }) }));

import { IdeaReply } from '../IdeaReply';
import { ideaSeenStore } from '../store';

beforeEach(() => { send.mockClear(); localStorage.clear(); ideaSeenStore.reset(); });

describe('the words of an idea reply', () => {
  it('knows a go-ahead from a "not now"', () => {
    for (const t of ['do this', 'Action it', 'build it this way', 'approve', 'go ahead']) expect(isGoAhead(t)).toBe(true);
    for (const t of ['not now', 'let us wait', 'undo that', 'good idea but later']) expect(isGoAhead(t)).toBe(false);
  });

  it('quotes the idea and, for a go-ahead, tells the agent to carry it out and report', () => {
    const go = ideaReplyBody('Daily huddle reminder', 'do this');
    expect(go).toContain('About your idea "Daily huddle reminder": do this');
    expect(go).toContain('carry it out now and report back');
    const wait = ideaReplyBody('Daily huddle reminder', 'not now');
    expect(wait).toBe('About your idea "Daily huddle reminder": not now');
  });
});

describe('replying on an idea card', () => {
  const idea = { id: 'i1', title: 'Daily huddle reminder at 9:00 AM', requested_by: 'a5' };

  it('Send stays off until there is text; Ctrl+Enter sends once to the agent who proposed it, marks the idea answered, and clears the box', () => {
    render(<IdeaReply idea={idea} />);
    fireEvent.click(screen.getByRole('button', { name: /Reply/ }));
    const sendBtn = screen.getByRole('button', { name: /Send to Margaret/ }) as HTMLButtonElement;
    expect(sendBtn.disabled).toBe(true);
    const box = screen.getByLabelText(/sent to Margaret/);
    fireEvent.change(box, { target: { value: 'action it' } });
    expect(sendBtn.disabled).toBe(false);
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe('a5');
    expect(send.mock.calls[0][1]).toContain('About your idea "Daily huddle reminder at 9:00 AM": action it');
    expect(send.mock.calls[0][1]).toContain('carry it out now');
    expect(screen.queryByLabelText(/sent to Margaret/)).toBeNull();   // closed and cleared
    expect(screen.getByText('You replied')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('crew-ideas-replied') ?? '[]')).toEqual(['i1']);
  });

  it('a "not now" goes without the order to carry it out', () => {
    render(<IdeaReply idea={idea} />);
    fireEvent.click(screen.getByRole('button', { name: /Reply/ }));
    fireEvent.change(screen.getByLabelText(/sent to Margaret/), { target: { value: 'not now' } });
    fireEvent.click(screen.getByRole('button', { name: /Send to Margaret/ }));
    expect(send.mock.calls[0][1]).not.toContain('carry it out');
  });

  it('goes to the successor when the proposer has left the team, never to the retired agent', () => {
    render(<IdeaReply idea={{ id: 'i2', title: 'Auto-match bank lines', requested_by: 'r1' }} />);
    fireEvent.click(screen.getByRole('button', { name: /Reply/ }));
    fireEvent.change(screen.getByLabelText(/sent to Joan/), { target: { value: 'build it' } });
    fireEvent.click(screen.getByRole('button', { name: /Send to Joan/ }));
    expect(send.mock.calls[0][0]).toBe('a3');
  });

  it('has no Reply for the owner\'s own idea (nobody to answer)', () => {
    const { container } = render(<IdeaReply idea={{ id: 'i3', title: 'Mine', requested_by: null }} />);
    expect(container.textContent).toBe('');
  });
});
