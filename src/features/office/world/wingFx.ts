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
const SPEED: Record<WingState, number> = { offline: 0, idle: 0.45, working: 1.15, needs: 1.7 };
const POWER: Record<WingState, number> = { offline: 0.08, idle: 0.62, working: 1, needs: 1.15 };
const BREATH_MS: Record<WingState, number> = { offline: 4000, idle: 2600, working: 900, needs: 520 };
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
  ctx.strokeStyle = rgba(accent, 0.95); ctx.shadowColor = color; ctx.shadowBlur = (28 + 46 * b) * p; ctx.lineWidth = 5;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = rgba(accent, 0.55 + 0.4 * b); ctx.shadowColor = accent; ctx.shadowBlur = 14 * p; ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  ctx.restore();
}

/** One room's light: a glow coming in from every wall, a soft light drifting across the floor, a sweeping band while the agents work, and a glowing edge. */
export function drawRoomGlow(ctx: Ctx, x: number, y: number, w: number, h: number, state: WingState, color: string, accent: string, now: number, phase: number, tile: number) {
  const s = SPEED[state], p = POWER[state], b = breathe(state, now, phase), t = (now / 1000) * s + phase;
  const d = Math.min(tile * 2.6, Math.min(w, h) * 0.45);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, rgba(color, (0.55 + 0.25 * b) * p)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
  };
  edge(x, y, x, y + d, x, y, w, d); edge(x, y + h, x, y + h - d, x, y + h - d, w, d);
  edge(x, y, x + d, y, x, y, d, h); edge(x + w, y, x + w - d, y, x + w - d, y, d, h);
  const r = Math.max(w, h) * 0.55, cx = x + w * (0.5 + 0.32 * Math.sin(t * 0.8)), cy = y + h * (0.5 + 0.3 * Math.cos(t * 0.65));
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(accent, (0.26 + 0.14 * b) * p)); g.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  if (state === 'working' || state === 'needs') {
    const px = x - 120 + ((t * 0.25) % 1) * (w + 240);
    const sg = ctx.createLinearGradient(px - 90, 0, px + 90, 0);
    sg.addColorStop(0, rgba(color, 0)); sg.addColorStop(0.5, rgba(color, 0.16 * p)); sg.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = sg; ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(color, (0.8 + 0.2 * b) * Math.min(1, p)); ctx.shadowColor = color; ctx.shadowBlur = (10 + 18 * b) * p; ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  ctx.restore();
}
