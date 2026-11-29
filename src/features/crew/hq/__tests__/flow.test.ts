import { describe, expect, it } from 'vitest';
import { buildFlow, excerpt, flowContaining, ownerRequests, rootForReceipt, type FlowMessage, type FlowWake } from '../flow';

const T0 = Date.parse('2026-11-28T09:00:00Z');
const at = (minutes: number, seconds = 0) => new Date(T0 + minutes * 60_000 + seconds * 1000).toISOString();

const HALE = 'a-hale', MARGARET = 'a-margaret', CHARLES = 'a-charles', HENRY = 'a-henry';

const m = (o: Partial<FlowMessage> & { id: string }): FlowMessage => ({ from_agent: null, to_agent: null, to_owner: false, kind: 'message', body: '', created_at: at(0), ...o });
const wake = (o: Partial<FlowWake> & { id: string; agent_id: string }): FlowWake => ({ reason: '', source: 'agent', requested_by_agent: null, depth: 0, created_at: at(0), status: 'fired', ...o });

// The owner asks Hale how many staff are on payroll; Hale asks Margaret; Margaret asks Charles for the headcount cost; Charles answers Hale; Hale answers the owner.
const ownerAsksHale = m({ id: 'm1', to_agent: HALE, body: 'How many people are on payroll this month and what does it cost?', created_at: at(0) });
const haleAsksMargaret = m({ id: 'm2', from_agent: HALE, to_agent: MARGARET, body: 'Margaret, please confirm the headcount for November, including contractors and anyone on unpaid leave. The owner wants a number today.', created_at: at(1) });
const margaretAsksCharles = m({ id: 'm3', from_agent: MARGARET, to_agent: CHARLES, body: 'Charles, headcount is 11. Can you cost it for November?', created_at: at(3) });
const charlesAnswersHale = m({ id: 'm4', from_agent: CHARLES, to_agent: HALE, kind: 'reply', body: '11 people, NGN 6.2m gross for November.', created_at: at(6) });
const haleAnswersOwner = m({ id: 'm5', from_agent: HALE, to_owner: true, kind: 'reply', body: 'Eleven people on payroll, about NGN 6.2m gross. Margaret confirmed the count, Charles costed it.', created_at: at(8) });
const chain = [haleAnswersOwner, charlesAnswersHale, margaretAsksCharles, haleAsksMargaret, ownerAsksHale];   // newest first, like the channel

const wakes: FlowWake[] = [
  wake({ id: 'w1', agent_id: HALE, source: 'owner', created_at: at(0, 1) }),
  wake({ id: 'w2', agent_id: MARGARET, requested_by_agent: HALE, created_at: at(1, 2) }),
  wake({ id: 'w3', agent_id: CHARLES, requested_by_agent: MARGARET, created_at: at(3, 1), status: 'pending' }),
  wake({ id: 'w4', agent_id: HALE, requested_by_agent: CHARLES, created_at: at(6, 1) }),
];

describe('buildFlow: the owner asks Hale, Hale asks Margaret, Margaret asks Charles, Charles answers, Hale answers', () => {
  const flow = buildFlow(ownerAsksHale, chain, wakes);

  it('lists the five hand-offs in order, as who -> whom', () => {
    expect(flow.steps.map((s) => `${s.from}>${s.to}`)).toEqual(['owner>a-hale', 'a-hale>a-margaret', 'a-margaret>a-charles', 'a-charles>a-hale', 'a-hale>owner']);
    expect(flow.steps.map((s) => s.at)).toEqual([at(0), at(1), at(3), at(6), at(8)]);
  });

  it('says asked, asked, asked, answered, answered', () => {
    expect(flow.steps.map((s) => s.kind)).toEqual(['asked', 'asked', 'asked', 'answered', 'answered']);
  });

  it('shows the wake that came with each message on that message, not as a step of its own', () => {
    expect(flow.steps).toHaveLength(5);
    expect(flow.steps.map((s) => s.wake)).toEqual(['picked_up', 'picked_up', 'queued', 'picked_up', undefined]);
  });

  it('keeps a one-line excerpt of what was said', () => {
    expect(flow.steps[0].text).toBe('How many people are on payroll this month and what does it cost?');
    expect(flow.steps[1].text.length).toBeLessThanOrEqual(111);
    expect(flow.steps[1].text.endsWith('…')).toBe(true);
  });

  it('names who took part in order, and knows the chain came back to the owner', () => {
    expect(flow.participants).toEqual(['owner', HALE, MARGARET, CHARLES]);
    expect(flow.reachedOwner).toBe(true);
    expect(flow.waiting).toBe(false);
  });

  it('marks an ask as answered back only when the one asked answered the asker', () => {
    expect(flow.steps[0].answered).toBe(true);     // Hale answered the owner
    expect(flow.steps[1].answered).toBe(false);    // Margaret passed it on rather than answering Hale
  });
});

describe('buildFlow: what does not belong', () => {
  it('leaves out an unrelated agent chatting in the same minutes', () => {
    const noise = m({ id: 'n1', from_agent: HENRY, to_agent: CHARLES, body: 'Unrelated: vendor invoice question', created_at: at(2) });
    const f = buildFlow(ownerAsksHale, [...chain, noise], wakes);
    expect(f.steps.map((s) => s.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']);
  });

  it('stops at a long quiet gap: a message hours later is a different conversation', () => {
    const later = m({ id: 'late', from_agent: HALE, to_owner: true, kind: 'report', body: 'Weekly note', created_at: at(200) });
    const f = buildFlow(ownerAsksHale, [...chain, later], wakes);
    expect(f.steps.map((s) => s.id)).not.toContain('late');
    const slow = buildFlow(ownerAsksHale, [ownerAsksHale, m({ id: 's2', from_agent: HALE, to_agent: MARGARET, body: 'x', created_at: at(45) })], []);
    expect(slow.steps).toHaveLength(1);
  });

  it('ignores meeting lines and visitor chats', () => {
    const meeting = m({ id: 'mt', from_agent: HALE, to_agent: MARGARET, body: 'In the meeting', created_at: at(2), meeting_id: 'meet-1' });
    const visitor = m({ id: 'vc', from_agent: HALE, to_agent: MARGARET, body: 'Visitor chat', created_at: at(2), viewer_chat: true });
    expect(buildFlow(ownerAsksHale, [ownerAsksHale, meeting, visitor], []).steps).toHaveLength(1);
  });

  it('does not treat a second owner message as part of the first trail', () => {
    const second = m({ id: 'o2', to_agent: HALE, body: 'And last month?', created_at: at(2) });
    expect(buildFlow(ownerAsksHale, [...chain, second], wakes).steps.map((s) => s.id)).not.toContain('o2');
  });
});

describe('buildFlow: wakes on their own, and several asked at once', () => {
  it('shows a nudge that has no message as a woken step, with what became of it', () => {
    const f = buildFlow(ownerAsksHale, [ownerAsksHale], [wake({ id: 'w9', agent_id: CHARLES, requested_by_agent: HALE, reason: 'Check the payroll export is final', created_at: at(2), status: 'skipped' })]);
    expect(f.steps.map((s) => s.kind)).toEqual(['asked', 'woken']);
    expect(f.steps[1]).toMatchObject({ from: HALE, to: CHARLES, text: 'Check the payroll export is final', wake: 'skipped' });
  });

  it('ignores a wake requested by someone the request never reached', () => {
    const f = buildFlow(ownerAsksHale, [ownerAsksHale], [wake({ id: 'w8', agent_id: CHARLES, requested_by_agent: HENRY, created_at: at(2) })]);
    expect(f.steps).toHaveLength(1);
  });

  it('follows both branches when Hale asks two people', () => {
    const toBoth = [ownerAsksHale, haleAsksMargaret, m({ id: 'm2b', from_agent: HALE, to_agent: CHARLES, body: 'Charles, same question', created_at: at(1, 30) }), m({ id: 'm2c', from_agent: CHARLES, to_agent: HALE, kind: 'reply', body: 'Done', created_at: at(4) })];
    const f = buildFlow(ownerAsksHale, toBoth, []);
    expect(f.steps.map((s) => s.id)).toEqual(['m1', 'm2', 'm2b', 'm2c']);
    expect(f.participants).toEqual(['owner', HALE, MARGARET, CHARLES]);
  });

  it('calls a request still going while the last ask is unanswered or its wake is queued', () => {
    expect(buildFlow(ownerAsksHale, [ownerAsksHale, haleAsksMargaret], []).waiting).toBe(true);
    expect(buildFlow(ownerAsksHale, [ownerAsksHale], [wake({ id: 'q', agent_id: HALE, source: 'owner', created_at: at(0, 1), status: 'pending' })]).waiting).toBe(true);
  });

  it('labels a report to a colleague as handed over', () => {
    const f = buildFlow(ownerAsksHale, [ownerAsksHale, m({ id: 'h', from_agent: HALE, to_agent: MARGARET, kind: 'report', body: 'Payroll is final', created_at: at(2) })], []);
    expect(f.steps[1].kind).toBe('handed');
  });

  it('caps a runaway chain', () => {
    const ping = Array.from({ length: 30 }, (_, i) => m({ id: `p${i}`, from_agent: i % 2 ? MARGARET : HALE, to_agent: i % 2 ? HALE : MARGARET, body: 'ping', created_at: at(1 + i * 0.1) }));
    expect(buildFlow(ownerAsksHale, [ownerAsksHale, ...ping], [], { maxSteps: 8 }).steps).toHaveLength(8);
  });
});

describe('starting points', () => {
  it('lists the owner requests newest first, at most 20, without meeting lines', () => {
    const many = Array.from({ length: 25 }, (_, i) => m({ id: `r${i}`, to_agent: HALE, body: `Ask ${i}`, created_at: at(i) }));
    const out = ownerRequests([...many, haleAnswersOwner, m({ id: 'mt', to_agent: HALE, created_at: at(99), meeting_id: 'x' })], 20);
    expect(out).toHaveLength(20);
    expect(out[0].id).toBe('r24');
    expect(out.every((x) => x.from_agent === null && !x.to_owner)).toBe(true);
  });

  it('finds the message behind a receipt: the owner message to that agent nearest the sending time', () => {
    expect(rootForReceipt(chain, HALE, at(0, 3))?.id).toBe('m1');
    expect(rootForReceipt(chain, MARGARET, at(0, 3))).toBeUndefined();
    expect(rootForReceipt(chain, HALE, at(30))).toBeUndefined();
  });

  it('finds the owner request an agent report belongs to, so a question for the owner shows how it came about', () => {
    expect(flowContaining(haleAnswersOwner, chain, wakes).rootId).toBe('m1');
    const stray = m({ id: 'solo', from_agent: HENRY, to_owner: true, kind: 'question', body: 'Approve the lease?', created_at: at(5) });
    const f = flowContaining(stray, [...chain, stray], wakes);
    expect(f.rootId).toBe('solo');
    expect(f.steps).toHaveLength(1);
  });
});

describe('excerpt', () => {
  it('flattens markdown and line breaks and cuts at a word', () => {
    expect(excerpt('**Heads up**\n\n- one\n- two')).toBe('Heads up - one - two');
    const long = excerpt('word '.repeat(60), 40);
    expect(long.length).toBeLessThanOrEqual(41);
    expect(long.endsWith('…')).toBe(true);
    expect(excerpt('')).toBe('');
  });
});
