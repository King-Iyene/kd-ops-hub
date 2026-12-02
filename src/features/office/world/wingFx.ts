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

/** One room's RING: a thin line of light in the colour of what the agents are doing, breathing softly and slowly, with a fainter second line just inside it. Nothing is laid over the floor,
 *  so the room keeps its own colours. */
export function drawRoomGlow(ctx: Ctx, x: number, y: number, w: number, h: number, state: WingState, color: string, now: number, phase: number) {
  const p = POWER[state], b = breathe(state, now, phase);
  ctx.save();
  ctx.strokeStyle = rgba(color, (0.55 + 0.3 * b) * Math.min(1, p + 0.2)); ctx.shadowColor = color; ctx.shadowBlur = (6 + 8 * b) * p; ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  ctx.shadowBlur = 0; ctx.strokeStyle = rgba(color, 0.18 + 0.12 * b); ctx.lineWidth = 1;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  ctx.restore();
}
