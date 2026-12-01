import { describe, expect, it } from 'vitest';
import { mergeDismissed, notSavedYet } from '../store';

describe('dismissals are kept in the database as well as in the browser', () => {
  it('an item dismissed on another browser or device is dismissed here too', () => {
    const merged = mergeDismissed(new Set(['a']), ['b', 'c']);
    expect([...merged].sort()).toEqual(['a', 'b', 'c']);
  });
  it('with nothing in the database the browser list is used as it is', () => {
    const local = new Set(['a']);
    expect(mergeDismissed(local, undefined)).toBe(local);
    expect(mergeDismissed(local, [])).toBe(local);
  });
  it('finds only the browser dismissals the database does not have yet (saved once, never in a loop)', () => {
    expect(notSavedYet(new Set(['a', 'b']), ['b'])).toEqual(['a']);
    expect(notSavedYet(new Set(['a']), ['a'])).toEqual([]);
    expect(notSavedYet(new Set(), undefined)).toEqual([]);
  });
});
