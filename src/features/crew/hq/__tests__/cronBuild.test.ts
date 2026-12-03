import { describe, expect, it } from 'vitest';
import { buildCron, gapMinutes, looksLikeCron, toUtc, tooOften } from '../cronBuild';

describe('toUtc', () => {
  it('moves the clock back by the offset', () => { expect(toUtc(18, 30, 60)).toEqual({ hour: 17, minute: 30, dayShift: 0 }); });
  it('shifts the day when it crosses midnight', () => {
    expect(toUtc(0, 30, 60)).toEqual({ hour: 23, minute: 30, dayShift: -1 });
    expect(toUtc(23, 30, -120)).toEqual({ hour: 1, minute: 30, dayShift: 1 });
  });
});
describe('buildCron (Lagos, UTC+1)', () => {
  it('builds the simple shapes', () => {
    expect(buildCron({ kind: 'minutes', every: 15 }, 60)).toBe('*/15 * * * *');
    expect(buildCron({ kind: 'hourly', minute: 5 }, 60)).toBe('5 * * * *');
    expect(buildCron({ kind: 'daily', hour: 9, minute: 0 }, 60)).toBe('0 8 * * *');
    expect(buildCron({ kind: 'weekdays', hour: 9, minute: 0 }, 60)).toBe('0 8 * * 1-5');
    expect(buildCron({ kind: 'weekly', dow: 1, hour: 9, minute: 0 }, 60)).toBe('0 8 * * 1');
  });
  it('moves the weekday when the local time is just after midnight', () => {
    expect(buildCron({ kind: 'weekly', dow: 1, hour: 0, minute: 30 }, 60)).toBe('30 23 * * 0');
    expect(buildCron({ kind: 'weekdays', hour: 0, minute: 30 }, 60)).toBe('30 23 * * 0,1,2,3,4');
    expect(buildCron({ kind: 'weekly', dow: 0, hour: 0, minute: 30 }, 60)).toBe('30 23 * * 6');
  });
  it('clamps silly numbers', () => { expect(buildCron({ kind: 'daily', hour: 99, minute: -5 }, 0)).toBe('0 23 * * *'); });
});
describe('guards', () => {
  it('reads how often a line fires from its minute field', () => {
    expect(gapMinutes('* * * * *')).toBe(1); expect(gapMinutes('*/10 * * * *')).toBe(10); expect(gapMinutes('0 6 * * *')).toBe(60); expect(gapMinutes('0,30 * * * *')).toBe(30);
  });
  it('warns only when it speeds a job past every 5 minutes', () => {
    expect(tooOften('* * * * *', '*/30 * * * *')).toBe(true);
    expect(tooOften('* * * * *', '* * * * *')).toBe(false);
    expect(tooOften('*/5 * * * *', '* * * * *')).toBe(false);
  });
  it('checks the shape', () => {
    expect(looksLikeCron('30 8 * * 1-5')).toBe(true); expect(looksLikeCron('30 8 * *')).toBe(false); expect(looksLikeCron('0 7 * * *; drop table x')).toBe(false);
  });
});
