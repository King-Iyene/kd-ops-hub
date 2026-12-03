import { describe, expect, it } from 'vitest';
import { askedBefore, cell, cronWords, scheduleHealth, sheetGrid, sheetIsOld, suggestUnlock, type AccessRequest } from '../dataSheets';

const req = (id: string, what: string, status: AccessRequest['status'] = 'open'): AccessRequest => ({ id, agent_id: 'a', what, why: '', status, decision_note: null, created_at: '2026-12-03T00:00:00Z', decided_at: null });

describe('sheets', () => {
  it('shows values as short text', () => {
    expect(cell(null)).toBe('-'); expect(cell(12.3456)).toBe('12.35'); expect(cell(7)).toBe('7'); expect(cell({ a: 1 })).toBe('{"a":1}');
  });
  it('reads array rows, object rows and short rows by column', () => {
    const g = sheetGrid({ columns: ['Month', 'Gross'], rows: [['2026-11', 1000], { Month: '2026-12', Gross: 5 }, ['2027-01']] });
    expect(g.head).toEqual(['Month', 'Gross']);
    expect(g.body).toEqual([['2026-11', '1000'], ['2026-12', '5'], ['2027-01', '-']]);
  });
  it('knows an old sheet', () => {
    const now = Date.parse('2026-12-03T00:00:00Z');
    expect(sheetIsOld('2026-11-01T00:00:00Z', now)).toBe(true);
    expect(sheetIsOld('2026-12-01T00:00:00Z', now)).toBe(false);
  });
});

describe('access requests', () => {
  it('counts the same ask from before and suggests unlocking at three in all', () => {
    const all = [req('1', 'The payroll table'), req('2', 'the payroll table ', 'granted'), req('3', 'the payroll table', 'declined'), req('4', 'something else')];
    expect(askedBefore(all[0], all)).toBe(2);
    expect(suggestUnlock(all[0], all)).toBe(true);
    expect(suggestUnlock(all[3], all)).toBe(false);
  });
});

describe('schedules', () => {
  it('puts common cron lines in words', () => {
    expect(cronWords('* * * * *')).toBe('Every minute');
    expect(cronWords('*/5 * * * *')).toBe('Every 5 minutes');
    expect(cronWords('0 17 * * *')).toBe('Every day at 17:00 UTC');
    expect(cronWords('30 8 * * 1')).toBe('Every Monday at 08:30 UTC');
    expect(cronWords('0 9 * * 1-5')).toBe('Weekdays at 09:00 UTC');
    expect(cronWords('0 6 1 * *')).toBe('On day 1 of each month at 06:00 UTC');
    expect(cronWords('0 0 1 1 *')).toBe('0 0 1 1 *');
  });
  it('flags jobs that are off, failed or never ran', () => {
    const r = { jobname: 'x', schedule: '* * * * *', active: true, last_run: '2026-12-03T00:00:00Z', last_status: 'succeeded', last_message: null };
    expect(scheduleHealth(r)).toBe('ok');
    expect(scheduleHealth({ ...r, last_status: 'failed' })).toBe('failed');
    expect(scheduleHealth({ ...r, last_run: null })).toBe('never');
    expect(scheduleHealth({ ...r, active: false })).toBe('off');
  });
});
