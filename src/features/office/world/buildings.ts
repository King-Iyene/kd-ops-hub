// The roofs of the headquarters: every building and every enclosed room has one. A roof is closed from outside, opens while you are inside, and is cut away when you zoom in close.
// Pure code (no canvas), so it can be tested. The Executive Suite's rooms come from wing.ts; the rest are worked out from the map's walls and zones.

import type { MapDef } from './types';
import { SUITE_ROOMS } from './wing';

export type RoofTone = 'slate' | 'terracotta' | 'blue' | 'sage';
export interface Roof { id: string; x0: number; y0: number; x1: number; y1: number; title: string; tone: RoofTone; /** a whole building: drawn first, under the roofs of its rooms */ shell?: boolean; hole?: { x0: number; y0: number; x1: number; y1: number } }

const SUITE_ZONES = new Set(['execwing', 'lounge', 'kitchen', 'restrooms', 'meeting-3']);

/** How much of the ring of tiles round a rectangle is wall (a doorway or two does not matter). */
function wallShare(map: MapDef, x0: number, y0: number, x1: number, y1: number): number {
  let n = 0, w = 0;
  const probe = (x: number, y: number) => { n++; if (map.walls[y]?.[x]) w++; };
  for (let x = x0; x <= x1; x++) { probe(x, y0); probe(x, y1); }
  for (let y = y0 + 1; y < y1; y++) { probe(x0, y); probe(x1, y); }
  return n ? w / n : 0;
}

/** All the roofs of a headquarters map (none for the small personal offices and the plain team template). The big ones come first so the small ones draw on top. */
export function buildRoofs(map: MapDef): Roof[] {
  if (map.style !== 'hq') return [];
  const roofs: Roof[] = [
    { id: 'shell-hq', x0: 2, y0: 2, x1: 61, y1: 49, title: 'Headquarters', tone: 'terracotta', shell: true },
    { id: 'shell-east', x0: 64, y0: 2, x1: 101, y1: 49, title: 'Campus East', tone: 'blue', shell: true },
  ];
  const suite = map.zones.some((z) => z.id === 'execwing');
  if (suite) for (const r of SUITE_ROOMS) roofs.push({ ...r, tone: 'slate' });
  for (const z of map.zones) {
    if (SUITE_ZONES.has(z.id) || z.seat || z.open || z.kind === 'portal' || z.kind === 'area') continue;
    const r = { x0: z.x - 1, y0: z.y - 1, x1: z.x + z.w, y1: z.y + z.h };
    if (r.x1 - r.x0 < 3 || r.y1 - r.y0 < 3) continue;
    if (wallShare(map, r.x0, r.y0, r.x1, r.y1) < 0.6) continue;
    roofs.push({ id: z.id, ...r, title: z.kind === 'office' ? (z.name.replace(/'s office$/, '').replace(/^Free office$/, 'Office')) : z.name, tone: z.kind === 'office' ? 'sage' : 'slate' });
  }
  return roofs.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
}

/** Is a point inside a roof's room (the doorway counts, so the roof opens as you step in)? */
export function insideRoof(r: Roof, x: number, y: number): boolean {
  if (r.hole && x >= r.hole.x0 + 0.1 && x <= r.hole.x1 + 0.9 && y >= r.hole.y0 + 0.1 && y <= r.hole.y1 + 0.9) return false;
  return x >= r.x0 + 0.1 && x <= r.x1 + 0.9 && y >= r.y0 + 0.1 && y <= r.y1 + 0.9;
}
