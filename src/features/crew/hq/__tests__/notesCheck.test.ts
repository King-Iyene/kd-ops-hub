import { describe, expect, it } from 'vitest';
import type { CrewNote } from '../../crewDb';
import { checkNotes, jaccard, tokens } from '../notesCheck';

const NOW = Date.parse('2026-12-03T00:00:00Z');
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const note = (id: string, body: string, ageDays = 1, kind = 'lesson', agent = 'a1'): CrewNote => ({ id, agent_id: agent, kind, body, source: 'x', status: 'active', confidence: 3, created_at: day(ageDays) });

describe('tokens and jaccard', () => {
  it('keeps meaningful words only', () => {
    expect([...tokens('Always check the invoice before paying!')].sort()).toEqual(['always', 'before', 'check', 'invoice', 'paying']);
  });
  it('is 1 for the same words and 0 for none', () => {
    expect(jaccard(tokens('pay tutors monthly'), tokens('monthly pay tutors'))).toBe(1);
    expect(jaccard(tokens('alpha beta gamma'), tokens('delta epsilon zeta'))).toBe(0);
    expect(jaccard(new Set(), new Set(['abcd']))).toBe(0);
  });
});

describe('checkNotes', () => {
  it('finds a duplicate and suggests retiring the older one', () => {
    const r = checkNotes([note('old', 'Always attach the invoice number when proposing a vendor payment', 20), note('new', 'Always attach the invoice number when proposing a vendor payment now', 2)], NOW);
    expect(r).toHaveLength(1);
    expect(r[0].type).toBe('duplicate');
    expect(r[0].suggestRetire).toBe('old');
  });
  it('finds a contradiction: same subject, one says never', () => {
    const r = checkNotes([note('a', 'Always send the weekly cash report on Friday morning to the owner', 30), note('b', 'Never send the weekly cash report on Friday morning to the owner', 3)], NOW);
    expect(r.map((x) => x.type)).toEqual(['contradiction']);
    expect(r[0].suggestRetire).toBe('a');
  });
  it('flags a promise nobody cleared, but not a fresh one', () => {
    const r = checkNotes([note('p1', 'OPEN ITEM: confirm the Timecamp renewal by Friday', 10, 'fact'), note('p2', 'OPEN ITEM: confirm the Vercel renewal by Friday', 1, 'fact')], NOW);
    expect(r.map((x) => [x.type, x.notes[0].id])).toEqual([['open_item', 'p1']]);
  });
  it('flags an old fact but not an old lesson or a young fact', () => {
    const r = checkNotes([note('f1', 'The finance base keeps clients in the clients table', 200, 'fact'), note('l1', 'Owner prefers short messages in the morning hours', 200, 'lesson'), note('f2', 'Invoices are created in the invoices table by month', 5, 'fact')], NOW);
    expect(r.map((x) => [x.type, x.notes[0].id])).toEqual([['stale', 'f1']]);
  });
  it('does not mix up two different agents or retired notes', () => {
    const r = checkNotes([note('a', 'Always attach the invoice number when proposing a vendor payment', 5, 'lesson', 'a1'), note('b', 'Always attach the invoice number when proposing a vendor payment', 5, 'lesson', 'a2'), { ...note('c', 'Always attach the invoice number when proposing a vendor payment', 5), status: 'retired' as const }], NOW);
    expect(r).toEqual([]);
  });
  it('ignores very short notes', () => {
    expect(checkNotes([note('a', 'Be kind', 5), note('b', 'Be kind', 5)], NOW)).toEqual([]);
  });
});
