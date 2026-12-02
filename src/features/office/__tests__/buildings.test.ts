import { describe, expect, it } from 'vitest';
import { buildHQ, buildTeamOffice } from '../world/templates';
import { buildRoofs, insideRoof } from '../world/buildings';

describe('the roof: one over the whole agents\' office, nothing else roofed', () => {
  const roofs = buildRoofs(buildHQ());
  it('is a single roof covering the open floor, Hale\'s office, the lounge, kitchen, restrooms and boardroom', () => {
    expect(roofs).toHaveLength(1);
    const r = roofs[0];
    expect([r.x0, r.y0, r.x1, r.y1]).toEqual([32, 11, 61, 31]);
  });
  it('opens as a whole when you step in anywhere (doorway included), and stays shut outside', () => {
    const r = roofs[0];
    for (const [x, y] of [[45.5, 14.5], [57.5, 14.5], [35.5, 27.5], [42.5, 27.5], [47.5, 26.5], [55.5, 27.5], [56.5, 23.2]]) expect(insideRoof(r, x, y), `${x},${y}`).toBe(true);
    for (const [x, y] of [[20.5, 14.5], [45.5, 40.5], [70, 20]]) expect(insideRoof(r, x, y), `${x},${y}`).toBe(false);
  });
  it('has no roofs on the plain team office', () => { expect(buildRoofs(buildTeamOffice())).toEqual([]); });
});
