import { beforeEach, describe, expect, it } from 'vitest';
import { isQuiet, isQuietAt, quietMinutesLeft, setQuiet } from '../quiet';

describe('quiet mode', () => {
  beforeEach(() => localStorage.clear());
  it('is quiet only until the saved time', () => {
    expect(isQuietAt(1000, 999)).toBe(true); expect(isQuietAt(1000, 1000)).toBe(false); expect(isQuietAt(null, 5)).toBe(false);
  });
  it('turns on for a number of minutes and off again', () => {
    expect(isQuiet()).toBe(false);
    setQuiet(60, 1_000_000);
    expect(isQuiet(1_000_000 + 30 * 60_000)).toBe(true);
    expect(quietMinutesLeft(1_000_000 + 30 * 60_000)).toBe(30);
    expect(isQuiet(1_000_000 + 61 * 60_000)).toBe(false);
    setQuiet(null);
    expect(quietMinutesLeft()).toBe(0);
  });
  it('caps at a day', () => { setQuiet(99999, 0); expect(quietMinutesLeft(0)).toBe(1440); });
});
