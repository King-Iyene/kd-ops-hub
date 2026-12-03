import { describe, expect, it } from 'vitest';
import { AREAS, interviewBrief, teamGaps } from '../hiring';

const a = (title: string, department = '', role = '') => ({ name: 'X', title, department, role });

describe('teamGaps', () => {
  it('lists every area when the team is empty', () => { expect(teamGaps([]).length).toBe(AREAS.length); });
  it('counts an area as covered when a title, department or role mentions it', () => {
    const gaps = teamGaps([a('Head of Finance'), a('Chief of Staff', 'Payroll'), a('Engineering lead', '', 'software')]).map((g) => g.key);
    expect(gaps).not.toContain('finance'); expect(gaps).not.toContain('payroll'); expect(gaps).not.toContain('engineering');
    expect(gaps).toContain('tax'); expect(gaps).toContain('marketing');
  });
});
describe('interviewBrief', () => {
  it('names the gap and the team and keeps the rejection rule', () => {
    const t = interviewBrief(AREAS[1], ['Hale', 'Arthur']);
    expect(t).toContain('Tax and filings'); expect(t).toContain('Hale, Arthur'); expect(t).toContain('Do not hire if');
  });
});
