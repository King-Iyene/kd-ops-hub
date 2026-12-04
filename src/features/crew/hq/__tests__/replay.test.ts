import { describe, expect, it } from 'vitest';
import type { CrewMeeting, CrewMessage, CrewOrder, CrewProposal } from '../../crewDb';
import { buildReplay, dayBounds, localDay, perEventMs, revealed, shiftDay } from '../replay';

const day = '2026-12-02';
const [s] = dayBounds(day);
const iso = (h: number) => new Date(s + h * 3600_000).toISOString();
const names: Record<string, string> = { a: 'Hale', b: 'Charles' };
const nameOf = (id: string | null | undefined) => (id ? names[id] ?? 'Someone' : 'Nobody');

describe('day bounds', () => {
  it('cover exactly one local day and shift by whole days', () => {
    const [a, b] = dayBounds(day);
    expect(b).toBeGreaterThan(a);
    expect(localDay(a)).toBe(day);
    expect(shiftDay(day, 1)).toBe('2026-12-03');
    expect(shiftDay(day, -2)).toBe('2026-11-30');
  });
});

describe('buildReplay', () => {
  const messages = [
    { id: '1', from_agent: 'a', to_agent: 'b', to_owner: false, kind: 'message', body: 'Please check the batch', created_at: iso(9), meeting_id: null },
    { id: '2', from_agent: 'a', to_agent: null, to_owner: true, kind: 'brief', body: 'Brief', created_at: iso(8), meeting_id: null },
    { id: '3', from_agent: 'a', to_agent: 'b', to_owner: false, kind: 'message', body: 'said in a meeting', created_at: iso(10), meeting_id: 'm1' },
    { id: '4', from_agent: 'a', to_agent: 'b', to_owner: false, kind: 'message', body: 'yesterday', created_at: new Date(s - 3600_000).toISOString(), meeting_id: null },
  ] as unknown as CrewMessage[];
  const proposals = [{ id: 'p1', agent_id: 'b', summary: 'Pay tutors', risk: 'high', status: 'executed', created_at: iso(11), decided_at: iso(12) }] as unknown as CrewProposal[];
  const orders = [{ id: 'o1', agent_id: 'b', text: 'Chase invoices', status: 'challenged', created_at: iso(7) }] as unknown as CrewOrder[];
  const meetings = [{ id: 'm1', chair_agent: 'a', topic: 'Cash plan', created_at: iso(13), closed_at: iso(14) }] as unknown as CrewMeeting[];
  const ev = buildReplay({ day, messages, wakes: [{ id: 'w1', agent_id: 'b', reason: 'x', source: 'agent', requested_by_agent: 'a', depth: 1, created_at: iso(9.5), status: 'failed' }], runs: [{ id: 'r1', agent_id: 'b', kind: 'routine', started_at: iso(10.5), finished_at: null, ok: true, summary: 'Checked it' }], proposals, orders, meetings, nameOf });

  it('keeps only that day, in time order, and leaves meeting lines to the meeting', () => {
    expect(ev.map((e) => e.id)).toEqual(['oo1', 'm2', 'm1', 'ww1', 'rr1', 'pp1', 'dp1', 'mom1', 'mcm1']);
  });
  it('says who did what', () => {
    const text = ev.map((e) => e.text).join('\n');
    expect(text).toContain('Hale to Charles: Please check the batch');
    expect(text).toContain('Hale to you: Brief');
    expect(text).toContain('Hale woke Charles (it failed)');
    expect(text).toContain('Charles did a run: Checked it');
    expect(text).toContain('Charles proposed: Pay tutors');
    expect(text).toContain('Approved or applied: Pay tutors');
    expect(text).toContain('You ordered Charles: Chase invoices');
    expect(text).toContain('Meeting closed: Cash plan');
    expect(text).not.toContain('yesterday');
    expect(text).not.toContain('said in a meeting');
  });
  it('marks failures and high risk', () => {
    expect(ev.find((e) => e.id === 'ww1')?.tone).toBe('risk');
    expect(ev.find((e) => e.id === 'pp1')?.tone).toBe('risk');
  });
  it('is empty for a quiet day', () => {
    expect(buildReplay({ day: '2026-01-01', messages, wakes: [], runs: [], proposals, orders, meetings, nameOf })).toEqual([]);
  });
});

describe('playing', () => {
  it('plays a whole day in about a minute but keeps each event readable', () => {
    expect(perEventMs(60)).toBe(1000);
    expect(perEventMs(1000)).toBe(120);
    expect(perEventMs(2)).toBe(1500);
    expect(perEventMs(0)).toBe(0);
  });
  it('reveals events one by one and never more than there are', () => {
    expect(revealed(5, 0, 1000)).toBe(1);
    expect(revealed(5, 2500, 1000)).toBe(3);
    expect(revealed(5, 99_000, 1000)).toBe(5);
    expect(revealed(0, 5, 1000)).toBe(0);
  });
});

import { chaptersOf, type ReplayEvent } from '../replay';
describe('chaptersOf', () => {
  const ev = (min: number, kind: ReplayEvent['kind'] = 'message'): ReplayEvent => ({ id: String(min) + kind, at: min * 60_000, kind, agentId: null, text: '', tone: 'neutral' });
  it('is empty for an empty day and one chapter for a busy burst', () => {
    expect(chaptersOf([])).toEqual([]);
    expect(chaptersOf([ev(0), ev(5), ev(9)]).length).toBe(1);
  });
  it('splits at long quiet gaps and names each chapter for its main kind', () => {
    const c = chaptersOf([ev(0), ev(2), ev(90, 'run'), ev(92, 'run'), ev(95, 'decision')]);
    expect(c.map((x) => [x.start, x.end, x.title])).toEqual([[0, 1, 'Messages'], [2, 4, 'Runs']]);
  });
  it('never makes more chapters than asked for', () => {
    const many = Array.from({ length: 12 }, (_, i) => ev(i * 60));
    expect(chaptersOf(many, 4).length).toBe(4);
  });
});
