import { describe, expect, it } from 'vitest';
import { isBulkSafe } from '../logic';

const prop = (risk: string, action: string) => ({ kind: 'proposal', id: 'p', at: '2026-12-02T00:00:00Z', rank: 0, proposal: { id: 'p', risk, action, summary: 's' } }) as never;

describe('approving low-risk decisions in one go', () => {
  it('only offers low-risk proposals that change nothing destructive', () => {
    expect(isBulkSafe(prop('low', 'app.update'))).toBe(true);
    expect(isBulkSafe(prop('low', 'drive.create'))).toBe(true);
  });
  it('never includes medium or high risk, or anything that deletes, trashes or removes', () => {
    expect(isBulkSafe(prop('medium', 'app.update'))).toBe(false);
    expect(isBulkSafe(prop('high', 'app.update'))).toBe(false);
    expect(isBulkSafe(prop('low', 'app.soft_delete'))).toBe(false);
    expect(isBulkSafe(prop('low', 'drive.trash'))).toBe(false);
    expect(isBulkSafe(prop('low', 'agent.retire'))).toBe(false);
  });
  it('never includes a question or a challenged order', () => {
    expect(isBulkSafe({ kind: 'question', id: 'q', at: '', rank: 0, message: {} } as never)).toBe(false);
    expect(isBulkSafe({ kind: 'order', id: 'o', at: '', rank: 0, order: {} } as never)).toBe(false);
  });
});
