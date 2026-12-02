import { describe, expect, it } from 'vitest';
import { buildHQ, buildTeamOffice } from '../world/templates';
import { buildRoofs, insideRoof } from '../world/buildings';

describe('the roofs of the headquarters', () => {
  const map = buildHQ();
  const roofs = buildRoofs(map);
  it('roofs both buildings, the suite rooms and the enclosed rooms, the big ones first', () => {
    const ids = roofs.map((r) => r.id);
    for (const id of ['shell-hq', 'shell-east', 'suite-floor', 'suite-hale', 'suite-lounge', 'suite-kitchen', 'suite-restrooms', 'suite-boardroom', 'boardroom']) expect(ids, id).toContain(id);
    expect(ids.some((i) => i.startsWith('office-'))).toBe(true);   // the private offices
    expect(ids).toContain('boardroom');
    const area = (r: { x0: number; y0: number; x1: number; y1: number }) => (r.x1 - r.x0) * (r.y1 - r.y0);
    for (let i = 1; i < roofs.length; i++) expect(area(roofs[i - 1])).toBeGreaterThanOrEqual(area(roofs[i]));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('does not roof open areas such as the garden, the walkway or open desk pods', () => {
    const ids = roofs.map((r) => r.id);
    for (const id of ['outdoor', 'path', 'walkway', 'avenue', 'terrace', 'pod-1', 'stage']) expect(ids, id).not.toContain(id);
  });
  it('opens when you step in, doorway included, and stays shut when you are outside', () => {
    const hale = roofs.find((r) => r.id === 'suite-hale')!;
    expect(insideRoof(hale, 57.5, 14.5)).toBe(true);
    expect(insideRoof(hale, 56.5, 18.5)).toBe(true);     // in the doorway
    expect(insideRoof(hale, 45.5, 14.5)).toBe(false);
    const floor = roofs.find((r) => r.id === 'suite-floor')!;
    expect(insideRoof(floor, 57.5, 14.5)).toBe(false);   // Hale's office is a hole in the open-floor roof
    expect(insideRoof(floor, 45.5, 14.5)).toBe(true);
  });
  it('has no roofs on the plain team office', () => {
    expect(buildRoofs(buildTeamOffice())).toEqual([]);
  });
});
