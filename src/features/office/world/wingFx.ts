// The living light of the agents' office: the roof and every room under it glow in the colour of what the agents are doing, and the light MOVES
// (drifting glows, a sweeping band, a pulse that runs along the roof panels). Standing by breathes slowly, working flows fast, waiting for you throbs.
// Pure canvas drawing, no state: everything is a function of the clock, so it costs nothing to keep.
import type { WingState } from './wingGlow';

type Ctx = CanvasRenderingContext2D;

export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};

/** How fast the light moves, and how hard it breathes, for each state. Offline does not move at all. */
const SPEED: Record<WingState, number> = { offline: 0, idle: 0.22, working: 0.5, needs: 0.75 };
const POWER: Record<WingState, number> = { offline: 0.08, idle: 0.55, working: 0.8, needs: 0.95 };
const BREATH_MS: Record<WingState, number> = { offline: 6000, idle: 4200, working: 2600, needs: 1700 };
const breathe = (state: WingState, now: number, phase = 0) => 0.5 + 0.5 * Math.sin(now / BREATH_MS[state] + phase);

/** The light moving over the roof, drawn inside the roof's rectangle (the caller has clipped to it and filled it with the EXACT colour of the state). The colour itself is never washed out:
 *  lighter patches of the same hue drift over it, shade drifts the other way, a band sweeps across, and a pulse runs along the panel seams. */
export function drawRoofGlow(ctx: Ctx, x: number, y: number, w: number, h: number, state: WingState, color: string, accent: string, now: number, tile: number) {
  const s = SPEED[state], p = POWER[state], b = breathe(state, now), t = (now / 1000) * s;
  const r = Math.max(w, h) * 0.6;
  const blob = (cx: number, cy: number, c: string, a: number, mode: GlobalCompositeOperation) => {
    ctx.globalCompositeOperation = mode;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  };
  ctx.save();
  blob(x + w * (0.5 - 0.4 * Math.cos(t * 0.6 + 2)), y + h * (0.5 - 0.34 * Math.sin(t * 1.05 + 1)), '#000000', 0.2 + 0.1 * b, 'source-over');   // shade drifting one way
  blob(x + w * (0.5 + 0.4 * Math.sin(t * 0.9)), y + h * (0.5 + 0.34 * Math.cos(t * 0.7)), accent, (0.17 + 0.1 * b) * p, 'lighter');          // light drifting the other
  if (s > 0) {
    ctx.globalCompositeOperation = 'lighter';
    const span = w + 520, px = x - 260 + ((t * 0.22) % 1) * span;
    const g = ctx.createLinearGradient(px - 140, 0, px + 140, 0);
    g.addColorStop(0, rgba(accent, 0)); g.addColorStop(0.5, rgba(accent, 0.2 * p)); g.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    for (let sx = x + tile, i = 1; sx < x + w; sx += tile, i++) {
      const k = Math.max(0, Math.sin(i * 0.55 - t * 3.2));
      if (k > 0.02) { ctx.fillStyle = rgba(accent, 0.6 * k * k * p); ctx.fillRect(sx - 1, y, 3, h); }
    }
  }
  ctx.restore();
}

/** The rim of the roof: a hard neon edge that breathes, plus a halo spilling OUTSIDE the roof (so the building glows in the dark). Not clipped. */
export function drawRoofRim(ctx: Ctx, x: number, y: number, w: number, h: number, state: WingState, color: string, accent: string, now: number) {
  const b = breathe(state, now), p = POWER[state];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(accent, 0.95); ctx.shadowColor = color; ctx.shadowBlur = (18 + 26 * b) * p; ctx.lineWidth = 4;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = rgba(accent, 0.55 + 0.4 * b); ctx.shadowColor = accent; ctx.shadowBlur = 14 * p; ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  ctx.restore();
}

/** One room's light, SOFT and SLOW: a gentle glow coming in from the walls and a thin edge. It is drawn over the floor with plain blending (never added as light), so the room keeps its own
 *  colours instead of washing out. `k` (0..1) fades it away completely once the viewer is inside the suite. */
export function drawRoomGlow(ctx: Ctx, x: number, y: number, w: number, h: number, state: WingState, color: string, now: number, phase: number, tile: number, k: number) {
  const p = POWER[state], b = breathe(state, now, phase);
  const d = Math.min(tile * 1.8, Math.min(w, h) * 0.4);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, rgba(color, (0.16 + 0.1 * b) * p * k)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
  };
  edge(x, y, x, y + d, x, y, w, d); edge(x, y + h, x, y + h - d, x, y + h - d, w, d);
  edge(x, y, x + d, y, x, y, d, h); edge(x + w, y, x + w - d, y, x + w - d, y, d, h);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = rgba(color, (0.4 + 0.2 * b) * Math.min(1, p) * k); ctx.shadowColor = color; ctx.shadowBlur = 6 * p * k; ctx.lineWidth = 2;
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  ctx.restore();
}
