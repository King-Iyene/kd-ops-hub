// The living floor of the agents' office (the Overlay design): deep green-black panels with a faint grid, a wash and a band of light in the colour of what the agents
// are doing, and a POD under every executive's desk: a dashed ring, a broken arc that turns (fast while they work, slow while they stand by, off when away) and four
// ticks, all in that agent's own state colour (green standing by, violet working, orange needs you, grey away). Cheap on purpose: strokes and one gradient per pod, no shadow blur.

import { TILE } from './render';
import { DESK_SLOTS, SEAT_AT } from './wing';
import { WING_COLOR, agentWingState, type WingState } from './wingGlow';
import { rgba } from './wingFx';
import type { MapDef } from './types';

type Ctx = CanvasRenderingContext2D;
interface View { x0: number; y0: number; x1: number; y1: number }

/** One executive's seat and the state their pod shows. */
export interface SeatPod { x: number; y: number; state: WingState }

/** The pods to draw: every executive who has a seat, in the colour of their own state. */
export function seatPods(agents: { id: string; slug: string; status: string }[], intents?: Record<string, { wantsOwner?: boolean }>): SeatPod[] {
  const out: SeatPod[] = [];
  for (const a of agents) {
    const s = SEAT_AT[a.slug];
    if (!s) continue;
    out.push({ x: s.x, y: s.y, state: agentWingState(a, intents?.[a.id]) });
  }
  return out;
}

const TURN: Record<WingState, number> = { offline: 0, idle: 0.00012, working: 0.00042, needs: 0.0006 };

function drawPod(ctx: Ctx, cx: number, cy: number, state: WingState, i: number, now: number) {
  const c = WING_COLOR[state];
  const R = TILE * 1.38;
  const dim = state === 'offline' ? 0.5 : 1;
  const breath = 0.5 + 0.5 * Math.sin(now / (state === 'needs' ? 700 : state === 'working' ? 1500 : 3200) + i);
  // the light inside the ring
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, R);
  g.addColorStop(0, rgba(c, (0.16 + 0.1 * breath) * dim));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  // the dashed outer ring
  ctx.strokeStyle = rgba(c, 0.55 * dim); ctx.lineWidth = 1.2; ctx.setLineDash([3, 5]);
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  // the broken arc that turns
  ctx.strokeStyle = rgba(c, (0.8 + 0.15 * breath) * dim); ctx.lineWidth = 2; ctx.setLineDash([R * 1.1, R * 0.34, R * 0.14, R * 0.34]);
  const a0 = state === 'offline' ? i * 0.9 : now * TURN[state] * 6.2832 + i * 0.9;
  ctx.beginPath(); ctx.arc(cx, cy, R - 6, a0, a0 + Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // four ticks at the compass points
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(c, 0.85 * dim);
  ctx.beginPath();
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { ctx.moveTo(cx + dx * (R + 3), cy + dy * (R + 3)); ctx.lineTo(cx + dx * (R + 9), cy + dy * (R + 9)); }
  ctx.stroke();
}

export function drawSciFiGlow(ctx: Ctx, map: MapDef, nowMs: number, view?: View, wing?: WingState | null, pods?: SeatPod[]): void {
  const zones = map.zones.filter((z) => z.floor === 'scifi');
  if (zones.length === 0) return;
  const col = wing ? WING_COLOR[wing] : '#e7e8e0';
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 1900);
  for (const z of zones) {
    if (view && (z.x + z.w < view.x0 || z.x > view.x1 || z.y + z.h < view.y0 || z.y > view.y1)) continue;
    const px = z.x * TILE, py = z.y * TILE, pw = z.w * TILE, ph = z.h * TILE;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();

    // a cool green-black wash that breathes in the colour of the state
    ctx.fillStyle = 'rgba(12,24,19,0.30)';
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = rgba(col, 0.025 + 0.025 * pulse);
    ctx.fillRect(px, py, pw, ph);

    // a thin line of light along the top and bottom walls
    for (const top of [true, false]) {
      const y0 = top ? py : py + ph - 8;
      const g = ctx.createLinearGradient(0, top ? y0 : y0 + 8, 0, top ? y0 + 8 : y0);
      g.addColorStop(0, rgba(col, 0.26 + 0.12 * pulse));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(px, y0, pw, 8);
      ctx.fillStyle = rgba(col, 0.5 + 0.25 * pulse);
      ctx.fillRect(px, top ? py : py + ph - 2, pw, 2);
    }

    // a quiet band of light that sweeps across the floor
    const span = pw + 360;
    const bx = px - 180 + ((nowMs / 44) % span);
    const band = ctx.createLinearGradient(bx - 90, 0, bx + 90, 0);
    band.addColorStop(0, 'rgba(231,232,224,0)');
    band.addColorStop(0.5, 'rgba(231,232,224,0.05)');
    band.addColorStop(1, 'rgba(231,232,224,0)');
    ctx.fillStyle = band;
    ctx.fillRect(bx - 90, py, 180, ph);

    ctx.restore();
  }

  // the pods: every desk of the wing has a quiet ring; an executive's desk lights it in their own colour
  const wingZone = zones.find((z) => z.id === 'execwing');
  if (!wingZone) return;
  const taken = new Set<string>();
  (pods ?? []).forEach((p, i) => {
    taken.add(p.x + ',' + p.y);
    const cx = (p.x + 1) * TILE, cy = (p.y + 0.95) * TILE;
    if (view && (cx / TILE < view.x0 - 3 || cx / TILE > view.x1 + 3 || cy / TILE < view.y0 - 3 || cy / TILE > view.y1 + 3)) return;
    ctx.save(); drawPod(ctx, cx, cy, p.state, i, nowMs); ctx.restore();
  });
  ctx.save();
  ctx.strokeStyle = 'rgba(231,232,224,0.12)'; ctx.lineWidth = 1; ctx.setLineDash([3, 6]);
  for (const d of DESK_SLOTS) {
    if (taken.has(d.x + ',' + d.y)) continue;
    const cx = (d.x + 1) * TILE, cy = (d.y + 0.95) * TILE;
    if (view && (cx / TILE < view.x0 - 3 || cx / TILE > view.x1 + 3 || cy / TILE < view.y0 - 3 || cy / TILE > view.y1 + 3)) continue;
    ctx.beginPath(); ctx.arc(cx, cy, TILE * 1.38, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
