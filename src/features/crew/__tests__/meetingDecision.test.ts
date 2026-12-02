import { describe, expect, it } from 'vitest';
import { decisionBody, decisionRecipients } from '../meetingDecision';

describe('decisionBody', () => {
  it('includes only the answered questions, numbered as in the minutes, and tells the team to act', () => {
    const body = decisionBody('Oct payroll', ['Is the draft a duplicate?', 'Pay the Sep run?', 'Who approves claims?'], ['Yes, duplicate', '', 'Finance'])!;
    expect(body).toContain('My decisions on the meeting "Oct payroll":');
    expect(body).toContain('1) Is the draft a duplicate?\nMy decision: Yes, duplicate');
    expect(body).toContain('3) Who approves claims?\nMy decision: Finance');
    expect(body).not.toContain('Pay the Sep run?');
    expect(body).toContain('put it in my To-Do as a proposal');
  });
  it('returns null when nothing was answered or the answers are blank', () => {
    expect(decisionBody('x', ['a', 'b'], ['', '   '])).toBeNull();
    expect(decisionBody('x', ['a'], [])).toBeNull();
  });
  it('flattens line breaks in an answer and caps its length and the whole message', () => {
    const body = decisionBody('t', ['q'], ['line one\n\nline two'])!;
    expect(body).toContain('My decision: line one line two');
    const big = decisionBody('t', Array.from({ length: 12 }, (_, i) => `question ${i} ${'x'.repeat(250)}`), Array.from({ length: 12 }, () => 'y'.repeat(900)))!;
    expect(big.length).toBeLessThanOrEqual(3500);
    expect(big).toContain('y'.repeat(600));
    expect(big).not.toContain('y'.repeat(601));
  });
});

describe('decisionRecipients', () => {
  const bySlug = new Map([['cfo', { id: 'a1' }], ['finance_head', { id: 'a2' }], ['controller', { id: 'a3' }]]);
  it('is the chair first, then each action-item holder once', () => {
    expect(decisionRecipients('a1', ['finance_head', 'controller', 'finance_head'], bySlug)).toEqual(['a1', 'a2', 'a3']);
  });
  it('does not repeat the chair and skips people it does not know', () => {
    expect(decisionRecipients('a2', ['finance_head', 'ghost'], bySlug)).toEqual(['a2']);
    expect(decisionRecipients('a1', [], bySlug)).toEqual(['a1']);
  });
});
