import { describe, expect, it } from 'vitest';
import { HANDOFF_MAX, handoffOrder, handoffProblem } from '../handoffIn';

describe('handoffIn', () => {
  it('refuses too little and too much', () => {
    expect(handoffProblem('ok')).toMatch(/at least a sentence/);
    expect(handoffProblem('x'.repeat(HANDOFF_MAX + 1))).toMatch(/too long/);
    expect(handoffProblem('Move the tax filing reminder to the 20th of every month.')).toBeNull();
  });
  it('starts with where it came from and strips control characters', () => {
    const o = handoffOrder('Do this\u0007 now\nplease');
    expect(o.startsWith('HAND-OFF FROM ANOTHER CLAUDE CHAT')).toBe(true);
    expect(o).toContain('Do this now\nplease');
    expect(o).not.toContain('\u0007');
  });
});
