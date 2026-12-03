import { describe, expect, it } from 'vitest';
import { reviewFlags } from '../reviewFlags';

describe('reviewFlags', () => {
  it('says nothing for a clean claim', () => {
    expect(reviewFlags({ possible_duplicates: 0, same_receipt_elsewhere: 0, has_receipt: true, flagged_anomaly: false, needs_second_approver: false, times_the_median: 1 })).toEqual([]);
    expect(reviewFlags(null)).toEqual([]);
  });
  it('names each problem the database found', () => {
    const f = reviewFlags({ possible_duplicates: 1, same_receipt_elsewhere: 1, has_receipt: false, flagged_anomaly: true, needs_second_approver: true, times_the_median: 3.5 });
    expect(f).toHaveLength(6);
    expect(f.join(' ')).toMatch(/same amount/);
    expect(f.join(' ')).toMatch(/3.5x/);
  });
});
