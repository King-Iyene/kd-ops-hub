// The furniture of the agents' wing in the Overlay look: dark glass desks with a thin bone edge and a lit front line, slim screens with a green-black glow, and low dark
// chairs with a bone outline. Only items that stand inside the wing are drawn this way, the rest of the office keeps its own furniture. Desks and chairs are painted once
// into a small sprite and reused; the screens are drawn live (a few rectangles each).

import { WING } from './wing';
import type { Item } from './types';

type Ctx = CanvasRenderingContext2D;

const BONE = '231,232,224';
const GREEN = '61,255,166';
const PAD = 8;
const SCALE = 2;
const WING_TYPES = new Set(['desk', 'chair', 'computer', 'dualmonitor', 'ultrawide']);
const sprites = new Map<string, HTMLCanvasElement>();

/** True for a desk, chair or screen that stands in the agents' wing. */
export function inWing(item: Item): boolean {
  return WING_TYPES.has(item.t) && item.x >= WING.x0 && item.x <= WING.x1 && item.y >= WING.y0 && item.y <= WING.y1;
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function paintDesk(ctx: Ctx, W: number, H: number) {
  // the shadow on the floor
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  rr(ctx, 3, 8, W - 4, H - 6, 6); ctx.fill();
  // two thin legs
  ctx.fillStyle = '#0a110e';
  ctx.fillRect(5, H - 8, 4, 6); ctx.fillRect(W - 9, H - 8, 4, 6);
  // the slab
  const g = ctx.createLinearGradient(0, 3, 0, H - 4);
  g.addColorStop(0, '#1d2c25'); g.addColorStop(1, '#111c17');
  ctx.fillStyle = g;
  rr(ctx, 1, 3, W - 2, H - 8, 5); ctx.fill();
  ctx.strokeStyle = `rgba(${BONE},0.34)`; ctx.lineWidth = 1;
  rr(ctx, 1.5, 3.5, W - 3, H - 9, 5); ctx.stroke();
  // an inset glass panel and a faint grid line
  ctx.fillStyle = `rgba(${BONE},0.04)`;
  rr(ctx, 6, 7, W - 12, H - 16, 3); ctx.fill();
  ctx.fillStyle = `rgba(${BONE},0.1)`;
  ctx.fillRect(6, 6, W - 12, 1);
  // the lit front edge
  ctx.fillStyle = `rgba(${GREEN},0.55)`;
  ctx.fillRect(8, H - 6, W - 16, 1.5);
  ctx.fillStyle = `rgba(${GREEN},0.14)`;
  ctx.fillRect(8, H - 5, W - 16, 3);
  // a drawer slot
  ctx.fillStyle = `rgba(${BONE},0.2)`;
  ctx.fillRect(W - 22, H - 12, 12, 1.4);
}

function paintChair(ctx: Ctx, W: number, H: number) {
  const cx = W / 2, cy = H / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 8, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  // the star base
  ctx.strokeStyle = '#0a110e'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; ctx.beginPath(); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx + Math.cos(a) * 9, cy + 6 + Math.sin(a) * 4); ctx.stroke(); }
  // the back rest (behind the seat, toward the desk)
  ctx.fillStyle = '#16231d';
  rr(ctx, cx - 10, cy - 15, 20, 11, 5); ctx.fill();
  ctx.strokeStyle = `rgba(${BONE},0.4)`; ctx.lineWidth = 1;
  rr(ctx, cx - 9.5, cy - 14.5, 19, 10, 5); ctx.stroke();
  // the seat
  const g = ctx.createRadialGradient(cx - 3, cy - 2, 1, cx, cy + 1, 11);
  g.addColorStop(0, '#26382f'); g.addColorStop(1, '#131f19');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy + 1, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(${BONE},0.42)`; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy + 1, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = `rgba(${GREEN},0.16)`;
  ctx.beginPath(); ctx.arc(cx, cy + 1, 4, 0, Math.PI * 2); ctx.fill();
}

function sprite(key: string, W: number, H: number, paint: (c: Ctx, W: number, H: number) => void): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  let pic = sprites.get(key);
  if (!pic) {
    pic = document.createElement('canvas');
    pic.width = (W + PAD * 2) * SCALE; pic.height = (H + PAD * 2) * SCALE;
    const pc = pic.getContext('2d');
    if (!pc) return null;
    pc.scale(SCALE, SCALE); pc.translate(PAD, PAD);
    paint(pc as unknown as Ctx, W, H);
    sprites.set(key, pic);
  }
  return pic;
}

/** One slim screen at (x, y) of size w x h: a dark bezel, a green-black glass face, and a little live content. */
function screen(ctx: Ctx, x: number, y: number, w: number, h: number, t: number, seed: number, k: number) {
  ctx.fillStyle = '#060b09';
  rr(ctx, x, y, w, h, 2.5); ctx.fill();
  ctx.strokeStyle = `rgba(${BONE},0.4)`; ctx.lineWidth = 1;
  rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 2.5); ctx.stroke();
  const g = ctx.createLinearGradient(0, y + 2, 0, y + h - 2);
  g.addColorStop(0, '#0f2a20'); g.addColorStop(1, '#071410');
  ctx.fillStyle = g;
  rr(ctx, x + 2, y + 2, w - 4, h - 4, 1.5); ctx.fill();
  const tick = Math.floor(t / 1200 + seed * 9 + k * 3);
  const bars = Math.max(3, Math.floor((w - 8) / 3));
  const base = y + h - 4;
  ctx.fillStyle = `rgba(${GREEN},0.8)`;
  for (let i = 0; i < bars; i++) {
    const hh = 1.5 + (((tick * 7 + i * 13 + k * 5) % 9) / 9) * (h - 9);
    ctx.fillRect(x + 4 + i * 3, base - hh, 2, hh);
  }
  ctx.fillStyle = `rgba(${BONE},0.5)`;
  ctx.fillRect(x + 4, y + 3.5, Math.min(w - 8, 8 + ((tick + k) % 4) * 3), 1);
  // the glow it throws on the desk
  ctx.fillStyle = `rgba(${GREEN},0.07)`;
  rr(ctx, x - 1, y + h, w + 2, 5, 2); ctx.fill();
}

/** Draws the wing's own desk, chair or screens. Returns false when this item is not one of them. */
export function drawWingPiece(ctx: Ctx, item: Item, x: number, y: number, W: number, H: number, t: number, seed: number): boolean {
  if (!inWing(item)) return false;
  if (item.t === 'desk') {
    const s = sprite(`desk|${W}x${H}`, W, H, paintDesk);
    if (!s) return false;
    ctx.drawImage(s, x - PAD, y - PAD, W + PAD * 2, H + PAD * 2);
    return true;
  }
  if (item.t === 'chair') {
    const s = sprite(`chair|${W}x${H}`, W, H, paintChair);
    if (!s) return false;
    ctx.drawImage(s, x - PAD, y - PAD, W + PAD * 2, H + PAD * 2);
    return true;
  }
  if (item.t === 'computer') {
    screen(ctx, x + 6, y + 1, 24, 16, t, seed, 0);
    ctx.fillStyle = '#0a110e'; ctx.fillRect(x + 17, y + 17, 2, 3);
    ctx.fillStyle = `rgba(${BONE},0.3)`; rr(ctx, x + 9, y + 20, 18, 3, 1.5); ctx.fill();
    return true;
  }
  if (item.t === 'dualmonitor') {
    screen(ctx, x + 1, y + 2, 16, 14, t, seed, 0);
    screen(ctx, x + 19, y + 2, 16, 14, t, seed, 1);
    ctx.fillStyle = `rgba(${BONE},0.3)`; rr(ctx, x + 7, y + 20, 22, 3, 1.5); ctx.fill();
    return true;
  }
  // ultrawide
  screen(ctx, x + 1, y + 3, 34, 13, t, seed, 2);
  ctx.fillStyle = '#0a110e'; ctx.fillRect(x + 17, y + 16, 2, 3);
  ctx.fillStyle = `rgba(${BONE},0.3)`; rr(ctx, x + 9, y + 20, 18, 3, 1.5); ctx.fill();
  return true;
}
