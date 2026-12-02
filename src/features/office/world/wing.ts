// The Executive Wing: where it is on the map. No imports on purpose, so the map builder and the agents' walking code can both use it.
//
// It is Meeting Rooms 1 and 2 on the right-hand side of the headquarters, joined into one open floor and pushed five tiles west into the
// courtyard so there is room to breathe. It sits close to the private offices along the top. Meeting Room 3 below it becomes the agents' boardroom.

/** The open floor with the desks (tiles, inclusive). */
export const WING = { x0: 33, y0: 12, x1: 60, y1: 22 } as const;
/** The room where the agents meet. */
export const BOARDROOM = { x0: 47, y0: 24, x1: 60, y1: 28 } as const;
/** The agents' lounge (the lounge zone beside their boardroom, tiles inclusive). */
export const AGENT_LOUNGE = { x0: 33, y0: 24, x1: 46, y1: 30 } as const;
/** Where the executives go for a coffee, water or a snack: the standing places beside the coffee machine, the cooler and the vending machine in the lounge. */
export const BREAK_SPOTS: { x: number; y: number }[] = [{ x: 43.5, y: 24.5 }, { x: 43.5, y: 25.5 }, { x: 43.5, y: 27.5 }];

/**
 * 21 desks in three rows of seven, each with its own chair (15 for the executives and six ready for the next hires).
 * A desk is 2 tiles wide and 1 deep, the chair is below its right half, and whoever sits there faces the screen on the desk.
 * Desks are four tiles apart, so there are wide aisles between them to walk along.
 */
export const DESK_SLOTS: { x: number; y: number }[] = (() => {
  const out: { x: number; y: number }[] = [];
  for (const y of [12, 16, 20]) for (const x of [35, 39, 43, 47, 51, 55, 59]) out.push({ x, y });
  return out;
})();

/**
 * Where each executive sits, as a slot of DESK_SLOTS (row * 7 + column; rows y 12, 16, 20 and columns x 35, 39 ... 59). Seats follow the reporting lines instead of the alphabet:
 * the Chief of Staff in the middle of the front row, Finance side by side, Operations and People side by side, Engineering, Marketing and NDI each in their own corner.
 * Anyone not listed takes the first free seat.
 */
export const SEAT_PLAN: Record<string, number> = {
  engineering_head: 1,   // front row, left
  cfo: 3,                // front row, centre: the Chief of Staff
  marketing_head: 5,     // front row, right
  finance_head: 8,       // middle row: Finance pod
  controller: 9,
  ops_head: 11,          // middle row: Operations and People pod
  people_head: 12,
  ndi_head: 17,          // back row, centre
};

/** The floor plates under the groups: a flat label on the floor so a visitor can read how the team is organised. Tiles, inclusive. */
export const WING_PODS: { label: string; x0: number; y0: number; x1: number; y1: number }[] = [
  { label: 'Chief of Staff', x0: 46, y0: 12, x1: 49, y1: 14 },
  { label: 'Engineering', x0: 34, y0: 12, x1: 37, y1: 14 },
  { label: 'Marketing', x0: 54, y0: 12, x1: 57, y1: 14 },
  { label: 'Finance', x0: 38, y0: 16, x1: 45, y1: 18 },
  { label: 'Operations and People', x0: 50, y0: 16, x1: 57, y1: 18 },
  { label: 'NDI', x0: 46, y0: 20, x1: 49, y1: 22 },
];

/** Is this furniture piece inside the wing's floor? A saved layout's furniture there is replaced by the building's own. */
export function inWing(p: { x: number; y: number }): boolean {
  return p.x >= WING.x0 && p.x <= WING.x1 && p.y >= WING.y0 && p.y <= WING.y1;
}

/** The saved furniture with the wing's own furniture put back (a layout saved before the wing existed still has meeting-room furniture there). */
export function withWingFurniture<T extends { x: number; y: number }>(saved: T[], fromBuilding: T[]): T[] {
  return [...saved.filter((i) => !inWing(i)), ...fromBuilding.filter(inWing)];
}

/** Where the CFO stands: in the agents' boardroom, close to the wing, on his feet (he has no desk). */
export const CFO_POST = { x: 49.5, y: 26.5 };
