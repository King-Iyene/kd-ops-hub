// The roofs of the headquarters: every building and every enclosed room has one. A roof is closed from outside, opens while you are inside, and is cut away when you zoom in close.
// Pure code (no canvas), so it can be tested. The Executive Suite's rooms come from wing.ts; the rest are worked out from the map's walls and zones.

import type { MapDef } from './types';

export type RoofTone = 'slate' | 'terracotta' | 'blue' | 'sage';
export interface Roof { id: string; x0: number; y0: number; x1: number; y1: number; title: string; tone: RoofTone; /** a whole building: drawn first, under the roofs of its rooms */ shell?: boolean; hole?: { x0: number; y0: number; x1: number; y1: number } }

/**
 * The roof of the agents' office: ONE roof over the whole suite (the open floor, the Chief of Staff's office, the lounge, the kitchen, the restrooms and the agents' boardroom).
 * Nothing else in the building has one. Step inside and the whole roof opens, so every room can be seen.
 */
export function buildRoofs(map: MapDef): Roof[] {
  if (map.style !== 'hq' || !map.zones.some((z) => z.id === 'execwing')) return [];
  return [{ id: 'suite', x0: 32, y0: 11, x1: 61, y1: 31, title: 'Executive suite', tone: 'slate', shell: true }];
}

/** Is a point inside a roof's room (the doorway counts, so the roof opens as you step in)? */
export function insideRoof(r: Roof, x: number, y: number): boolean {
  if (r.hole && x >= r.hole.x0 + 0.1 && x <= r.hole.x1 + 0.9 && y >= r.hole.y0 + 0.1 && y <= r.hole.y1 + 0.9) return false;
  return x >= r.x0 + 0.1 && x <= r.x1 + 0.9 && y >= r.y0 + 0.1 && y <= r.y1 + 0.9;
}

const HOUSE_TONES: RoofTone[] = ['terracotta', 'blue', 'sage', 'slate'];
const HOUSE_ZONES = /^(dept-|sales$|clients$|clientlounge$|datalab$|training$|finops$)/;

/**
 * The houses: every department office (and the rooms of Campus North) is a small house with walls that stand tall and a roof. The roof is closed from outside and opens while you are
 * inside, so you walk in through the door and see the room, like a doll's house. The roof covers the room and its walls (one tile all round).
 */
export function houseRoofs(map: MapDef): Roof[] {
  if (map.style !== 'hq') return [];
  return map.zones.filter((z) => HOUSE_ZONES.test(z.id)).map((z, i) => ({
    id: 'house-' + z.id, x0: z.x - 1, y0: z.y - 1, x1: z.x + z.w, y1: z.y + z.h, title: z.name, tone: HOUSE_TONES[i % HOUSE_TONES.length],
  }));
}
