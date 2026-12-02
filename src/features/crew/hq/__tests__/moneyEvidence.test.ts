import { describe, expect, it } from 'vitest';
import { moneyView, naira } from '../moneyEvidence';

describe('moneyView: the itemised evidence of a money proposal', () => {
  const ev = {
    line_items: [{ name: 'Gogo', amount_ngn: 200000, basis: 'Oct rate' }, { name: 'Keneth', amount_ngn: '150,000', basis: 'contract' }],
    total_ngn: 350000,
    excluded: [{ name: '5 interns', reason: 'no rate on file' }],
    assumptions: ['Nov rates equal Oct'],
  };
  it('reads every line, the total, who was left out and the assumptions', () => {
    const v = moneyView(ev)!;
    expect(v.lines).toEqual([{ name: 'Gogo', amount: 200000, basis: 'Oct rate' }, { name: 'Keneth', amount: 150000, basis: 'contract' }]);
    expect(v.total).toBe(350000);
    expect(v.sum).toBe(350000);
    expect(v.mismatch).toBe(false);
    expect(v.excluded).toEqual([{ name: '5 interns', reason: 'no rate on file' }]);
    expect(v.assumptions).toEqual(['Nov rates equal Oct']);
  });
  it('keeps all 40 lines, nothing is cut', () => {
    const many = { line_items: Array.from({ length: 40 }, (_, i) => ({ name: `P${i}`, amount_ngn: 1000, basis: 'x' })), total_ngn: 40000 };
    expect(moneyView(many)!.lines).toHaveLength(40);
  });
  it('flags a total that does not equal the lines', () => {
    expect(moneyView({ ...ev, total_ngn: 340000 })!.mismatch).toBe(true);
  });
  it('shows an unknown amount as unknown, never as zero', () => {
    expect(moneyView({ line_items: [{ name: 'Interns', basis: 'no rate' }] })!.lines[0].amount).toBeNull();
  });
  it('returns null when there is no list, so the card shows the plain rows', () => {
    expect(moneyView(undefined)).toBeNull();
    expect(moneyView({ note: 'x' })).toBeNull();
    expect(moneyView({ line_items: [] })).toBeNull();
    expect(moneyView({ line_items: ['junk'] })).toBeNull();
  });
  it('formats naira', () => { expect(naira(690000)).toContain('690'); });
});
