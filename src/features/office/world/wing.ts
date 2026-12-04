// The Executive Wing: where it is on the map. No imports on purpose, so the map builder and the agents' walking code can both use it.
//
// It is Meeting Rooms 1 and 2 on the right-hand side of the headquarters, joined into one open floor and pushed five tiles west into the
// courtyard so there is room to breathe. It sits close to the private offices along the top. Meeting Room 3 below it becomes the agents' boardroom.

/** The open floor with the desks (tiles, inclusive). */
export const WING = { x0: 33, y0: 12, x1: 60, y1: 22 } as const;
/** The room where the agents meet. */
export const BOARDROOM = { x0: 50, y0: 24, x1: 60, y1: 30 } as const;
/** The agents' lounge (the lounge zone beside their boardroom, tiles inclusive). */
export const AGENT_LOUNGE = { x0: 33, y0: 24, x1: 48, y1: 30 } as const;
/** Where the executives go for a coffee, water or a snack: the standing places beside the coffee machine, the cooler and the vending machine in the lounge. */
export const BREAK_SPOTS: { x: number; y: number }[] = [{ x: 42.5, y: 25.5 }, { x: 41.5, y: 25.5 }, { x: 44.5, y: 26.5 }];

/**
 * 21 desks in three rows of seven, each with its own chair (15 for the executives and six ready for the next hires).
 * A desk is 2 tiles wide and 1 deep, the chair is below its right half, and whoever sits there faces the screen on the desk.
 * Desks are four tiles apart, so there are wide aisles between them to walk along.
 */
export const DESK_SLOTS: { x: number; y: number }[] = (() => {
  const out: { x: number; y: number }[] = [];
  for (const y of [12, 16, 20]) for (const x of [35, 39, 43, 47, 51, 55, 59]) {
    if (x >= 55 && y <= 16) continue;   // that corner is the Chief of Staff's own office
    out.push({ x, y });
  }
  out.push({ x: 56, y: 13 });           // the Chief of Staff's desk, inside his office
  return out;
})();

/** The Chief of Staff's private office, in the north-east corner of the suite (tiles, inclusive; the walls are included). Colleagues knock and walk in. */
export const HALE_OFFICE = { x0: 54, y0: 11, x1: 61, y1: 18 } as const;
/**
 * Things the executives do in the rooms. Each is a spot (the middle of a tile), the way they face there, and whether they sit. The tile of a seat is open to them
 * (like their own chair), so they can walk onto it, sit down, and later get up again.
 */
export type ActivityKind = 'toilet' | 'lounge' | 'coffee' | 'eat' | 'cooler' | 'window';
export interface ActivitySpot { kind: ActivityKind; x: number; y: number; face: 0 | 1 | 2 | 3; sit: boolean; seconds: [number, number] }
export const ACTIVITY_SPOTS: ActivitySpot[] = [
  // the three toilets on the east wall of the restrooms: the cistern is at the back (north), so they sit facing south
  { kind: 'toilet', x: 48.5, y: 25.5, face: 0, sit: true, seconds: [25, 45] },
  { kind: 'toilet', x: 48.5, y: 27.5, face: 0, sit: true, seconds: [25, 45] },
  { kind: 'toilet', x: 48.5, y: 29.5, face: 0, sit: true, seconds: [25, 45] },
  // the lounge: the three seats of the sofa along the west wall, and two armchairs
  { kind: 'lounge', x: 33.5, y: 26.5, face: 2, sit: true, seconds: [40, 80] },
  { kind: 'lounge', x: 33.5, y: 27.5, face: 2, sit: true, seconds: [40, 80] },
  { kind: 'lounge', x: 33.5, y: 28.5, face: 2, sit: true, seconds: [40, 80] },
  { kind: 'lounge', x: 37.5, y: 27.5, face: 1, sit: true, seconds: [40, 80] },
  { kind: 'lounge', x: 37.5, y: 29.5, face: 1, sit: true, seconds: [40, 80] },
  // the kitchen: coffee at the machine, and a seat on a stool at the table
  { kind: 'coffee', x: 43.5, y: 25.5, face: 3, sit: false, seconds: [12, 22] },
  { kind: 'coffee', x: 41.5, y: 25.5, face: 3, sit: false, seconds: [12, 22] },
  { kind: 'coffee', x: 40.5, y: 27.5, face: 2, sit: true, seconds: [30, 60] },
  { kind: 'coffee', x: 43.5, y: 27.5, face: 1, sit: true, seconds: [30, 60] },
  // the two stools at the kitchen table, for meals (the table has the plate on it)
  { kind: 'eat', x: 40.5, y: 27.5, face: 2, sit: true, seconds: [60, 120] },
  { kind: 'eat', x: 43.5, y: 27.5, face: 1, sit: true, seconds: [60, 120] },
  // the water cooler, between the two coffee places: a quick drink and a chat
  { kind: 'cooler', x: 42.5, y: 25.5, face: 3, sit: false, seconds: [10, 20] },
  // looking out of the windows along the north wall of the open floor, in the gaps between desks
  { kind: 'window', x: 37.5, y: 12.5, face: 3, sit: false, seconds: [15, 35] },
  { kind: 'window', x: 41.5, y: 12.5, face: 3, sit: false, seconds: [15, 35] },
  { kind: 'window', x: 45.5, y: 12.5, face: 3, sit: false, seconds: [15, 35] },
  { kind: 'window', x: 49.5, y: 12.5, face: 3, sit: false, seconds: [15, 35] },
];

/** The rooms of the suite, each with its own roof. A roof is closed from outside and opens while you are inside that room, and when you zoom in close (a cutaway, like a doll's house). */
export interface SuiteRoom { id: string; x0: number; y0: number; x1: number; y1: number; title: string; hole?: { x0: number; y0: number; x1: number; y1: number } }
export const SUITE_ROOMS: SuiteRoom[] = [
  { id: 'suite-floor', x0: 32, y0: 11, x1: 61, y1: 23, title: 'Executive suite', hole: HALE_OFFICE },
  { id: 'suite-hale', ...HALE_OFFICE, title: 'Chief of Staff' },
  { id: 'suite-lounge', x0: 32, y0: 23, x1: 39, y1: 31, title: 'Lounge' },
  { id: 'suite-kitchen', x0: 39, y0: 23, x1: 45, y1: 31, title: 'Kitchen' },
  { id: 'suite-restrooms', x0: 45, y0: 23, x1: 49, y1: 31, title: 'WC' },
  { id: 'suite-boardroom', x0: 49, y0: 23, x1: 61, y1: 31, title: "Agents' boardroom" },
];

/**
 * Where each executive sits, as a slot of DESK_SLOTS (row * 7 + column; rows y 12, 16, 20 and columns x 35, 39 ... 59). Seats follow the reporting lines instead of the alphabet:
 * the Chief of Staff in the middle of the front row, Finance side by side, Operations and People side by side, Engineering, Marketing and NDI each in their own corner.
 * Anyone not listed takes the first free seat.
 */
export const SEAT_AT: Record<string, { x: number; y: number }> = {
  engineering_head: { x: 39, y: 12 },   // front row, left
  cfo: { x: 56, y: 13 },                // his own office
  marketing_head: { x: 51, y: 12 },     // front row, right of centre
  finance_head: { x: 39, y: 16 },       // Finance pod: side by side
  controller: { x: 43, y: 16 },
  ops_head: { x: 47, y: 16 },           // Operations and People pod: side by side
  people_head: { x: 51, y: 16 },
  ndi_head: { x: 47, y: 20 },           // back row, centre
};
/** The same plan as slot numbers (the index in DESK_SLOTS). */
export const SEAT_PLAN: Record<string, number> = Object.fromEntries(Object.entries(SEAT_AT).map(([slug, p]) => [slug, DESK_SLOTS.findIndex((d) => d.x === p.x && d.y === p.y)]));

/** Is this furniture piece inside the wing's floor? A saved layout's furniture there is replaced by the building's own. */
export function inWing(p: { x: number; y: number }): boolean {
  return p.x >= WING.x0 && p.x <= WING.x1 && p.y >= WING.y0 && p.y <= WING.y1;
}

/** The saved furniture with the wing's own furniture put back (a layout saved before the wing existed still has meeting-room furniture there). */
export function withWingFurniture<T extends { x: number; y: number }>(saved: T[], fromBuilding: T[]): T[] {
  return [...saved.filter((i) => !inWing(i)), ...fromBuilding.filter(inWing)];
}

/** Where the CFO stands: in the agents' boardroom, close to the wing, on his feet (he has no desk). */
export const CFO_POST = { x: 52.5, y: 28.5 };
