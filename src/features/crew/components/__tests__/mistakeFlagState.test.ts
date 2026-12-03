import { describe, expect, it } from 'vitest';
import { flagState } from '../mistakeFlagState';

describe('flagState', () => {
  it('lets the owner rule on a flag the manager has not ruled on', () => {
    const s = flagState({ status: 'open', manager: null });
    expect(s.actions.map((a) => a.action)).toEqual(['confirm', 'dismiss']);
  });
  it('shows a confirmed ruling with agree or veto, and says what a veto does', () => {
    const s = flagState({ status: 'confirmed', manager: { name: 'Hale Stone' } });
    expect(s.headline).toMatch(/Hale Stone ruled: logged/);
    expect(s.actions.map((a) => a.action)).toEqual(['agree', 'veto']);
    expect(s.actions[1].label).toMatch(/remove the mistake/);
  });
  it('shows a dismissed ruling with agree or veto, and a veto logs it', () => {
    const s = flagState({ status: 'dismissed', manager: { name: 'Hale Stone' } });
    expect(s.actions[1].label).toMatch(/log it/);
  });
});
