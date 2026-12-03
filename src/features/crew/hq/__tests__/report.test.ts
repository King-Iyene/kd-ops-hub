import { describe, expect, it } from 'vitest';
import type { CrewAgent, CrewMeeting, CrewOrder, CrewProposal } from '../../crewDb';
import { briefReport, meetingReport, orderReport, proposalReport, safeFileName } from '../report';

const agent = { id: 'a1', slug: 'finance_head', name: 'Charles Bennett', title: 'Head of Finance' } as CrewAgent;
const proposal = {
  id: 'abcdef123456', agent_id: 'a1', action: 'draft.batch_payment', summary: 'Pay the November tutors', rationale: 'They finished the term.',
  evidence: { line_items: [{ name: 'Ada', amount_ngn: 1000, basis: 'contract' }, { name: 'Bayo', amount_ngn: 500, basis: 'invoice 4' }], total_ngn: 1600, excluded: [{ name: 'Chidi', reason: 'rate unknown' }], assumptions: ['No bonuses'] },
  payload: {}, risk: 'high', status: 'approved', requires_approver: 'owner', endorsements: [{ agent: 'x', stance: 'support', note: 'Checked' , at: '' }], decision_note: 'Go', result: { ok: true }, error: null,
  remind_count: 0, created_at: '2026-12-01T09:00:00Z', decided_at: '2026-12-01T10:00:00Z', executed_at: null, base_id: null, table_id: null,
} as unknown as CrewProposal;

describe('proposal report', () => {
  const r = proposalReport(proposal, agent, new Date('2026-12-03T00:00:00Z'));
  const text = r.lines.map((l) => l.text).join('\n');
  it('names who proposed it, the action and the decision', () => {
    expect(text).toContain('Charles Bennett, Head of Finance');
    expect(text).toContain('draft.batch_payment');
    expect(text).toContain('(approved)');
  });
  it('lists every money line, flags a total that does not match, and shows what was left out', () => {
    expect(text).toContain('Ada: NGN 1,000 (contract)');
    expect(text).toContain('Bayo: NGN 500 (invoice 4)');
    expect(text).toContain('DO NOT MATCH');
    expect(text).toContain('Chidi: rate unknown');
    expect(text).toContain('No bonuses');
  });
  it('has a safe file name', () => {
    expect(r.fileName).toBe('proposal-pay-the-november-tutors-abcdef.pdf');
  });
});

describe('order and meeting reports', () => {
  it('an order shows the challenge and the answer', () => {
    const o = { id: 'o1xxxxxx', agent_id: 'a1', text: 'Chase the overdue invoices', status: 'challenged', challenge: 'Two are disputed', owner_response: 'Chase the rest', created_at: '2026-12-01T09:00:00Z', responded_at: null, resolved_at: null } as CrewOrder;
    const t = orderReport(o, agent).lines.map((l) => l.text).join('\n');
    expect(t).toContain('Two are disputed');
    expect(t).toContain('Chase the rest');
  });
  it('a meeting shows its minutes', () => {
    const m = { id: 'm1xxxxxx', topic: 'Cash plan', brief: 'b', chair_agent: 'a1', called_by: null, status: 'closed', round: 2, max_rounds: 2, round_started_at: '', summarising_at: null, created_at: '2026-12-01T09:00:00Z', closed_at: '2026-12-01T09:30:00Z', minutes: { summary: 'Agreed to wait', decisions: ['Wait a week'], needs_owner: ['Approve the loan?'], action_items: [{ agent: 'Charles', task: 'Draft it' }] } } as CrewMeeting;
    const t = meetingReport(m, new Map([['a1', agent]])).lines.map((l) => l.text).join('\n');
    for (const s of ['Cash plan', 'Agreed to wait', 'Wait a week', 'Approve the loan?', 'Charles: Draft it', 'Charles Bennett']) expect(t).toContain(s);
  });
  it('a brief carries its text and date', () => {
    const r = briefReport(agent, 'Nothing needs you today', '2026-12-03T06:00:00Z');
    expect(r.fileName).toBe('brief-2026-12-03.pdf');
    expect(r.lines.some((l) => l.text === 'Nothing needs you today')).toBe(true);
  });
});

describe('safeFileName', () => {
  it('keeps only letters, digits and dashes', () => {
    expect(safeFileName('Pay: "tutors" / Nov!')).toBe('pay-tutors-nov');
    expect(safeFileName('???')).toBe('report');
  });
});
