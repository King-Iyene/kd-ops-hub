// The roofs of the headquarters: every building and every enclosed room has one. A roof is closed from outside, opens while you are inside, and is cut away when you zoom in close.
// Pure code (no canvas), so it can be tested. The Executive Suite's rooms come from wing.ts; the rest are worked out from the map's walls and zones.

import type { MapDef } from './types';
import { SUITE_ROOMS } from './wing';

export type RoofTone = 'slate' | 'terracotta' | 'blue' | 'sage';
export interface Roof { id: string; x0: number; y0: number; x1: number; y1: number; title: string; tone: RoofTone; /** a whole building: drawn first, under the roofs of its rooms */ shell?: boolean; hole?: { x0: number; y0: number; x1: number; y1: number } }

/** The roofs of the headquarters map: only the agents' office (the Executive Suite and its rooms) has them. Nothing else in the building is roofed. */
export function buildRoofs(map: MapDef): Roof[] {
  if (map.style !== 'hq' || !map.zones.some((z) => z.id === 'execwing')) return [];
  return SUITE_ROOMS.map((r) => ({ ...r, tone: 'slate' as RoofTone })).sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
}

/** Is a point inside a roof's room (the doorway counts, so the roof opens as you step in)? */
export function insideRoof(r: Roof, x: number, y: number): boolean {
  if (r.hole && x >= r.hole.x0 + 0.1 && x <= r.hole.x1 + 0.9 && y >= r.hole.y0 + 0.1 && y <= r.hole.y1 + 0.9) return false;
  return x >= r.x0 + 0.1 && x <= r.x1 + 0.9 && y >= r.y0 + 0.1 && y <= r.y1 + 0.9;
}
