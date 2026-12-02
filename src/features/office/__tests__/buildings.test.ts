import { describe, expect, it } from 'vitest';
import { buildHQ, buildTeamOffice } from '../world/templates';
import { buildRoofs, insideRoof } from '../world/buildings';

describe('the roofs: only the agents\' office has them', () => {
  const map = buildHQ();
  const roofs = buildRoofs(map);
  it('roofs the open floor, the Chief of Staff\'s office, the lounge, kitchen, restrooms and the agents\' boardroom, and nothing else', () => {
    expect(roofs.map((r) => r.id).sort()).toEqual(['suite-boardroom', 'suite-floor', 'suite-hale', 'suite-kitchen', 'suite-lounge', 'suite-restrooms']);
    for (const r of roofs) { expect(r.x0).toBeGreaterThanOrEqual(32); expect(r.x1).toBeLessThanOrEqual(61); }
  });
  it('opens when you step in, doorway included, and stays shut when you are outside', () => {
    const hale = roofs.find((r) => r.id === 'suite-hale')!;
    expect(insideRoof(hale, 57.5, 14.5)).toBe(true);
    expect(insideRoof(hale, 56.5, 18.5)).toBe(true);
    expect(insideRoof(hale, 45.5, 14.5)).toBe(false);
    const floor = roofs.find((r) => r.id === 'suite-floor')!;
    expect(insideRoof(floor, 57.5, 14.5)).toBe(false);
    expect(insideRoof(floor, 45.5, 14.5)).toBe(true);
  });
  it('has no roofs on the plain team office', () => { expect(buildRoofs(buildTeamOffice())).toEqual([]); });
});
