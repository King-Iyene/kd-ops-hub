// Callout layout for the agent overlay: put each label near its anchor (the agent's desk) so that no two labels overlap and none leaves the frame.
// Pure and cheap: a handful of labels, a fixed set of candidate spots around each anchor, first free spot wins. Used by the office overlay and the Replay stage.
export interface Anchor { id: string; x: number; y: number; w: number; h: number }
export interface Placed { id: string; x: number; y: number; w: number; h: number; ax: number; ay: number }
/** Where a label sat last time, relative to its anchor: tried first, so labels do not hop between spots while an agent walks. */
export type Memory = Map<string, { dx: number; dy: number }>;
export interface Frame { w: number; h: number }

const GAP = 6;
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w + GAP && a.x + a.w + GAP > b.x && a.y < b.y + b.h + GAP && a.y + a.h + GAP > b.y;

/** Candidate top-left corners for a label of size (w,h) around an anchor, nearest first. */
function candidates(a: Anchor, d: number): { x: number; y: number }[] {
  const { x, y, w, h } = a;
  const out: { x: number; y: number }[] = [];
  for (const r of [d, d * 1.7, d * 2.5]) {
    out.push(
      { x: x + r * 0.7, y: y - r * 0.7 - h }, { x: x - r * 0.7 - w, y: y - r * 0.7 - h },
      { x: x + r * 0.7, y: y + r * 0.7 }, { x: x - r * 0.7 - w, y: y + r * 0.7 },
      { x: x + r, y: y - h / 2 }, { x: x - r - w, y: y - h / 2 },
      { x: x - w / 2, y: y - r - h }, { x: x - w / 2, y: y + r },
    );
  }
  return out;
}

/** Places every label. Order matters (earlier labels get the best spots), so pass the ones that need you first. */
export function placeCallouts(anchors: Anchor[], frame: Frame, distance = 34, memory?: Memory): Placed[] {
  const placed: Placed[] = [];
  const inside = (c: { x: number; y: number }, a: Anchor) => c.x >= 4 && c.y >= 4 && c.x + a.w <= frame.w - 4 && c.y + a.h <= frame.h - 4;
  for (const a of anchors) {
    const spots = candidates(a, distance);
    const was = memory?.get(a.id);
    if (was) spots.unshift({ x: a.x + was.dx, y: a.y + was.dy });
    let best: { x: number; y: number } | null = null;
    for (const c of spots) {
      if (!inside(c, a)) continue;
      const box = { x: c.x, y: c.y, w: a.w, h: a.h };
      if (placed.some((p) => overlaps(box, p))) continue;
      // never sit on top of another agent's desk marker
      if (anchors.some((o) => o.id !== a.id && o.x > box.x - 8 && o.x < box.x + box.w + 8 && o.y > box.y - 8 && o.y < box.y + box.h + 8)) continue;
      best = c; break;
    }
    if (!best) {
      // crowded: clamp the nearest spot into the frame and accept the overlap
      const c = spots[0];
      best = { x: Math.min(Math.max(4, c.x), Math.max(4, frame.w - a.w - 4)), y: Math.min(Math.max(4, c.y), Math.max(4, frame.h - a.h - 4)) };
    }
    placed.push({ id: a.id, x: best.x, y: best.y, w: a.w, h: a.h, ax: a.x, ay: a.y });
    memory?.set(a.id, { dx: best.x - a.x, dy: best.y - a.y });
  }
  return placed;
}

/** The point on a label's edge that its leader line should meet: the side that faces the anchor. */
export function leaderEnd(p: Placed): { x: number; y: number } {
  const cx = Math.min(Math.max(p.ax, p.x), p.x + p.w);
  if (p.ay < p.y) return { x: cx, y: p.y };
  if (p.ay > p.y + p.h) return { x: cx, y: p.y + p.h };
  return { x: p.ax < p.x ? p.x : p.x + p.w, y: p.ay };
}
