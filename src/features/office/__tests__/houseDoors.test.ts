import { describe, expect, it } from 'vitest';
import { buildHQ } from '../world/templates';
import { buildSolid, reachable } from '../world/world';

describe('the department houses can be entered', () => {
  const m = buildHQ();
  const seen = reachable(buildSolid(m, m.items), m.spawn.x, m.spawn.y);
  for (const z of m.zones.filter((q) => /^(dept-|sales$|clients$|clientlounge$|datalab$|training$|finops$)/.test(q.id))) {
    it(`you can walk into ${z.name} from the entrance, to a tile inside it`, () => {
      let inside = 0;
      for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++) if (seen.has(x + ',' + y)) inside++;
      expect(inside, z.name).toBeGreaterThan(5);
    });
  }
});
