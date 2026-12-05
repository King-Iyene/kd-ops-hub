// The AI executives are drawn here, in their own style: stylised game proportions (a big head and a big expressive face, chunky limbs), clothes for
// their role, and a real walk cycle. Everyone else in the office keeps the friendly cartoon look. Pure canvas drawing (no images, no network).
//
// What makes them feel alive:
//  - a walk cycle driven by the distance walked (so the feet never slide): legs swing from the hip, the trailing foot lifts, the arms swing against the legs,
//    the body bobs, squashes and stretches a little and leans into the walk; the stride is small when they set off or slow down
//  - idle: breathing, blinking, the head turning to look around; at a spot in the rooms: a cup of coffee, a plate of food, a paper cup of water,
//    talking with a hand gesture and a moving mouth (they take turns), stretching with both arms up, dozing with a nodding head and a few z's
//  - the Overlay palette: a state ring on the floor in the colour of what they are doing, an orange rim light, bone-white name tag
//
// Nothing is allocated per frame in the hot path: colours are worked out once per look, gradients are built once per look and reused.
//
// Directions follow the office: 0 facing the viewer, 1 facing left, 2 facing right, 3 facing away (the view of someone typing at a desk).

import type { FigureSheet } from './figures';
import type { AvatarStyle } from './types';

type Ctx = CanvasRenderingContext2D;
const T = 36; // the tile size of the office
const SIZE = 1.5; // the executives are big, game-style characters: clearly larger than the people in the office
const OUT = 'rgba(12,16,14,0.85)'; // the bold dark outline that makes them read as cartoon characters
/** Outline the shape just filled. */
function outline(ctx: Ctx, w = 1.1) { ctx.strokeStyle = OUT; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(); }
const TAU = Math.PI * 2;

/** How tall the character pictures are drawn (head to feet, in map pixels at normal zoom). */
const PIC_H = 74;

export interface ExecutiveFigure {
  x: number; y: number; dir: 0 | 1 | 2 | 3; moving: boolean; seated?: boolean; typing?: boolean;
  name: string; avatar: AvatarStyle; dot?: string; tagLift?: number; id?: string;
  /** an optional standing figure (public/crew/avatars/<id>-figure.png), drawn instead of the built-in body when it has loaded */
  art?: HTMLImageElement | null;
  /** the 3D character picture sheet this person wears (see figures.ts); drawn instead of the built-in body once it has loaded */
  sheet?: FigureSheet | null;
  /** how far it has walked, in walk-cycle radians (the feet follow the ground); without it the cycle runs on the clock */
  gait?: number;
  /** its speed in tiles per second: a short stride while it speeds up or slows down */
  speed?: number;
  /** what it is doing at a spot in the rooms: eat, coffee, cooler, window, toilet, lounge, stretch, sleep */
  act?: string;
  /** chatting with a colleague: moves its mouth and gestures */
  talking?: boolean;
  /** holds something: a cup, a plate or a paper cup */
  prop?: 'cup' | 'food' | 'water';
}

// ---- colour helpers --------------------------------------------------------------------------------------------------------------------------
function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const f = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${f(r1, r2)},${f(g1, g2)},${f(b1, b2)})`;
}
const darker = (c: string, t: number) => mix(c.startsWith('#') ? c : '#808080', '#000000', t);
const lighter = (c: string, t: number) => mix(c.startsWith('#') ? c : '#808080', '#ffffff', t);
const hex = (c: string, fallback: string) => (c.startsWith('#') ? c : fallback);

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

// ---- the figure -----------------------------------------------------------------------------------------------------------------------------
const HIP = -19.5, SHOULDER = -32.5, NECK = -34.5, HEAD_Y = -41, HEAD_RY = 6.1, HEAD_RX = 5.3;

interface Look {
  skin: string; skinShade: string; skinHi: string; hair: string; hairLight: string; hairStyle: number; outfit: number;
  shirt: string; jacket: number; jacketColor: string; inner: string; tie: number; tieColor: string; tieDark: string;
  pants: string; shoes: number; shoeColor: string; glasses: number; extra: number; beard: number; accessory: number;
  dress: boolean; suit: boolean; top: string;
  topHi: string; topLo: string; topDark: string; topLine: string; topSeam: string; topBelt: string;
  legBase: string; legHi: string; legLo: string; shoeHi: string; shoeLo: string; browColor: string; skinMouth: string; beardColor: string;
  /** gradients, built the first time they are needed and reused every frame (they are in local coordinates, so they do not care where the figure stands) */
  g: Record<string, CanvasGradient | undefined>;
}
const looks = new WeakMap<AvatarStyle, Look>();
function lookOf(a: AvatarStyle): Look {
  let L = looks.get(a);
  if (L) return L;
  const dress = a.outfit === 3 || a.outfit === 4 || a.outfit === 5;
  const suit = a.outfit === 2 && a.jacket > 0;
  const top = suit ? a.jacketColor : a.shirt;
  const hairC = hex(a.hair, '#222222');
  const legBase = dress ? a.skin : a.pants;
  const sc = hex(a.shoeColor, '#111827');
  L = {
    skin: a.skin, skinShade: darker(a.skin, 0.2), skinHi: lighter(a.skin, 0.16), hair: a.hair, hairLight: lighter(a.hair, 0.28), hairStyle: a.hairStyle, outfit: a.outfit,
    shirt: a.shirt, jacket: a.jacket, jacketColor: a.jacketColor, inner: hex(a.inner, '#f8fafc'), tie: a.tie, tieColor: hex(a.tieColor, '#991b1b'), tieDark: darker(hex(a.tieColor, '#991b1b'), 0.25),
    pants: a.pants, shoes: a.shoes, shoeColor: sc, glasses: a.glasses, extra: a.extra, beard: a.beard, accessory: a.accessory,
    dress, suit, top,
    topHi: lighter(top, 0.12), topLo: darker(top, 0.28), topDark: darker(top, 0.12), topLine: lighter(top, 0.3), topSeam: darker(top, 0.25), topBelt: darker(top, 0.35),
    legBase, legHi: lighter(legBase, 0.1), legLo: darker(legBase, 0.24), shoeHi: lighter(sc, a.shoes === 0 ? 0 : 0.22), shoeLo: darker(sc, 0.35),
    browColor: darker(hairC, 0.1), skinMouth: darker(a.skin, 0.45), beardColor: a.beard === 1 ? 'rgba(0,0,0,0.20)' : hairC,
    g: {},
  };
  looks.set(a, L);
  return L;
}

/** A linear gradient in local coordinates, made once per look and slot. */
function lin(ctx: Ctx, L: Look, slot: string, x0: number, y0: number, x1: number, y1: number, c0: string, c1: string, cm?: string): CanvasGradient {
  let g = L.g[slot];
  if (!g) {
    g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c0);
    if (cm) g.addColorStop(0.55, cm);
    g.addColorStop(1, c1);
    L.g[slot] = g;
  }
  return g;
}

/** Everything that changes from frame to frame about the pose, in one scratch object (nothing is allocated per frame). */
interface Pose {
  step: number;      // -1..1: the leg swing of the walk cycle
  lift: number;      // 0..1: the lift of the trailing foot
  raiseR: number;    // 0..1: the gesture arm (the right one, or the near one in profile) raised up and forward
  raiseBoth: number; // 0..1: both arms up (a stretch)
  sway: number;      // small arm sway when standing about
  blink: number;     // 0..1: eyes closed
  look: number;      // -1..1: where the eyes look
  mouth: number;     // 0..1: how far the mouth is open
  tilt: number;      // radians: the head tilts
  nod: number;       // pixels: the head dips
  brow: number;      // -1..1: eyebrows
  prop: '' | 'cup' | 'food' | 'water';
  t: number;
}
const P: Pose = { step: 0, lift: 0, raiseR: 0, raiseBoth: 0, sway: 0, blink: 0, look: 0, mouth: 0, tilt: 0, nod: 0, brow: 0, prop: '', t: 0 };

const seeds = new Map<string, number>();
function seedOf(key: string): number {
  let s = seeds.get(key);
  if (s === undefined) {
    let h = 17;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    s = (h % 6283) / 1000;   // 0..2π, so each person's rhythm starts somewhere else
    seeds.set(key, s);
  }
  return s;
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** A prop in the hand: a cup of coffee, a plate with a sandwich, a paper cup. Local coordinates: (0, 0) is the middle of the palm. */
function drawProp(ctx: Ctx, kind: string, t: number) {
  if (kind === 'cup') {
    ctx.fillStyle = '#f4efe6'; rrect(ctx, -2, -4.2, 4, 4.6, 0.9); ctx.fill();
    ctx.fillStyle = '#ff8a3d'; ctx.fillRect(-2, -3.2, 4, 0.9);   // the orange band
    ctx.fillStyle = '#3a2418'; ctx.fillRect(-1.5, -4.2, 3, 0.7);
    ctx.strokeStyle = 'rgba(231,232,224,0.55)'; ctx.lineWidth = 0.5;
    for (let i = -1; i <= 1; i += 2) { const k = Math.sin(t / 260 + i) * 0.7; ctx.beginPath(); ctx.moveTo(i * 0.8, -4.6); ctx.quadraticCurveTo(i * 0.8 + k, -6.2, i * 0.8 - k, -7.6); ctx.stroke(); }   // steam
  } else if (kind === 'food') {
    ctx.fillStyle = '#e8e8e2'; ctx.beginPath(); ctx.ellipse(0, -0.6, 4, 1.1, 0, 0, TAU); ctx.fill();   // the plate
    ctx.fillStyle = '#d9a35a'; rrect(ctx, -2.7, -3.6, 5.4, 1.5, 0.7); ctx.fill();                        // bread
    ctx.fillStyle = '#6fbf4a'; ctx.fillRect(-2.5, -2.2, 5, 0.6);                                          // lettuce
    ctx.fillStyle = '#c9893f'; rrect(ctx, -2.7, -1.7, 5.4, 1.1, 0.6); ctx.fill();
  } else if (kind === 'water') {
    ctx.fillStyle = 'rgba(190,225,245,0.9)'; ctx.beginPath(); ctx.moveTo(-1.8, -4); ctx.lineTo(1.8, -4); ctx.lineTo(1.2, 0.4); ctx.lineTo(-1.2, 0.4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(80,170,230,0.75)'; ctx.fillRect(-1.5, -2.6, 3, 1.8);
  }
}

/** Whole-body drawing in local coordinates: (0, 0) is the middle of the feet, y grows downwards. */
function body(ctx: Ctx, L: Look, dir: number, seated: boolean, typing: boolean) {
  const back = dir === 3;
  const side = dir === 1 || dir === 2;
  const fw = dir === 2 ? -1 : 1;                 // the sign of "forward" for a rotation in profile
  const fwSign = fw;
  const { dress, suit, top } = L;
  const t = P.t;

  // ---- legs and shoes (hidden behind the chair and desk when seated): hinged at the hip, the trailing foot lifts
  if (!seated) {
    const hipY = HIP - 1;
    const full = -hipY - 3.2;
    const w = side ? 6 : 5.6;
    const drawLeg = (cx: number, ang: number, lift: number, near: boolean, knee: number) => {
      ctx.save();
      ctx.translate(cx, hipY);
      ctx.rotate(ang);
      const thigh = full * 0.5;
      const ws = w * 0.86;
      ctx.fillStyle = lin(ctx, L, 'legT', -3, 0, 3, 0, L.legHi, L.legLo);
      rrect(ctx, -w / 2, 0, w, thigh + 1.5, 2.2);
      ctx.fill(); outline(ctx);
      // the knee: the shin folds back as the foot trails, and a little when the foot is lifted
      ctx.translate(0, thigh);
      ctx.rotate(-fwSign * knee);
      const len = full - thigh - lift;
      ctx.fillStyle = lin(ctx, L, 'legS', -3, 0, 3, 0, L.legHi, L.legLo);
      rrect(ctx, -ws / 2, -1, ws, len + 2, 2);
      ctx.fill(); outline(ctx);
      if (!dress) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(-0.3, 1, 0.6, len - 2); }
      // the shoe, with a toe that points the way it walks
      const shoeW = side ? 8 : 6;
      const sx = side ? (dir === 2 ? -w / 2 : w / 2 - shoeW) : -shoeW / 2;
      ctx.translate(sx, len - 1);
      ctx.fillStyle = lin(ctx, L, 'shoe', 0, 0, 0, 4, L.shoeHi, L.shoeLo);
      rrect(ctx, 0, 0, shoeW, 4, 1.8);
      ctx.fill(); outline(ctx);
      if (L.shoes === 1) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(1, 0.7, shoeW * 0.45, 0.7); }
      if (L.shoes === 0) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(0, 3.1, shoeW, 0.9); }
      ctx.restore();
      void near;
    };
    const sw = P.step * 0.62;
    // forward swing f of a leg (positive is forward): a trailing leg bends its knee, a forward one stays nearly straight
    const kneeOf = (f: number) => (P.lift > 0 ? 0.1 + Math.max(0, -f) * 1.7 * P.lift : 0.04);
    if (side) {
      // forward is fw: the far leg swings back while the near one swings forward; whichever is behind lifts its foot
      drawLeg(0, -fw * sw, 0, false, kneeOf(-sw));
      drawLeg(0, fw * sw, 0, true, kneeOf(sw));
    } else {
      // front and back: the legs do not swing sideways; one lifts and comes forward (it shortens) while the other pushes off
      const a = P.step;
      drawLeg(-3, 0, Math.max(0, a) * 3.4 * P.lift, false, Math.max(0, a) * 0.5 * P.lift);
      drawLeg(3, 0, Math.max(0, -a) * 3.4 * P.lift, true, Math.max(0, -a) * 0.5 * P.lift);
    }
  }

  // ---- arms
  const armW = 4.4;
  const handY = seated ? SHOULDER + 9 : HIP + 3;
  // an arm hinged at the shoulder; `raw` is a canvas rotation (positive swings the hand to the left)
  const drawArm = (sx: number, raw: number, bend: number, prop: boolean, elbow: number) => {
    const h = handY - SHOULDER + bend;
    const up = h * 0.5, fore = h - up;
    ctx.save();
    ctx.translate(sx, SHOULDER + 1.5);
    ctx.rotate(raw);
    ctx.fillStyle = lin(ctx, L, 'arm', -3, 0, 3, 0, L.topHi, L.topLo);
    rrect(ctx, -armW / 2, 0, armW, up + 1.2, 2);
    ctx.fill(); outline(ctx);
    // the elbow: the forearm bends towards the front (a little when walking, a lot with a cup or when gesturing)
    ctx.translate(0, up);
    ctx.rotate(elbow);
    const aw = armW * 0.9;
    rrect(ctx, -aw / 2, -0.6, aw, fore + 1.4, 2);
    ctx.fill(); outline(ctx);
    if (suit) { ctx.fillStyle = L.inner; ctx.fillRect(-aw / 2 + 0.3, fore - 2, aw - 0.6, 1.3); }   // the cuff
    ell(ctx, 0, fore + 1.4, 2.3, 2.6, L.skin);
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.9; ctx.stroke();
    if (prop && P.prop) { ctx.save(); ctx.translate(0, fore + 1.8); ctx.rotate(-(raw + elbow)); drawProp(ctx, P.prop, t); ctx.restore(); }
    ctx.restore();
  };
  // how far each elbow bends: a relaxed bend, more on the forward swing, much more when it holds a cup or gestures
  const elbowAmt = (swing: number, gestureArm: boolean) => 0.22 + Math.max(0, swing) * 0.5 + (gestureArm ? P.raiseR * 1.5 : 0) + P.raiseBoth * 0.15;

  // arm angles
  let farRaw = 0, nearRaw = 0, leftRaw = 0, rightRaw = 0;
  const sw = P.step * 0.78 + P.sway;
  const gest = P.raiseR * 2.35 + P.raiseBoth * 2.9;
  const both = P.raiseBoth * 2.9;
  if (seated) {
    const rest = back ? 0.28 : 0.2;
    leftRaw = rest; rightRaw = -rest;
    if (P.raiseR > 0) rightRaw = -(rest + P.raiseR * 1.9);
  } else if (side) {
    farRaw = fw * (sw + both);
    nearRaw = fw * (-sw + gest);
  } else {
    // front and back: the arms swing towards and away from the viewer (they get longer and shorter), so only a little sideways
    leftRaw = 0.08 + both;
    rightRaw = -0.08 - gest;
  }
  const bendOf = (sx: number) => (seated && typing ? Math.sin(t / 70 + sx) * 0.9 : 0);
  if (side) drawArm(dir === 2 ? -1 : 1, farRaw, 0, false, fw * elbowAmt(sw, false));

  // ---- torso
  const shoulderHalf = side ? 4.8 : 8.4;
  const waistHalf = side ? 4.4 : 6.6;
  const torsoBottom = seated ? HIP + 3 : dress ? HIP + 10 : HIP + 1.5;
  ctx.fillStyle = lin(ctx, L, 'torso' + (side ? 's' : 'f'), -shoulderHalf, 0, shoulderHalf, 0, L.topHi, L.topLo, top);
  ctx.beginPath();
  ctx.moveTo(-shoulderHalf, SHOULDER + 1.5);
  ctx.quadraticCurveTo(-shoulderHalf, SHOULDER - 0.8, -shoulderHalf + 2.4, SHOULDER - 1);
  ctx.lineTo(shoulderHalf - 2.4, SHOULDER - 1);
  ctx.quadraticCurveTo(shoulderHalf, SHOULDER - 0.8, shoulderHalf, SHOULDER + 1.5);
  ctx.lineTo(waistHalf + (dress ? 2.6 : 0), torsoBottom);
  ctx.lineTo(-waistHalf - (dress ? 2.6 : 0), torsoBottom);
  ctx.closePath();
  ctx.fill(); outline(ctx);
  // a soft highlight down the shoulder
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(-shoulderHalf + 1.2, SHOULDER, 1.6, 9);
  if (dress && !seated) {
    // a skirt that flares a little to the knee
    ctx.fillStyle = lin(ctx, L, 'skirt', -8, 0, 8, 0, L.topHi, L.topLo);
    ctx.beginPath();
    ctx.moveTo(-waistHalf - 2.6, HIP + 7);
    ctx.lineTo(waistHalf + 2.6, HIP + 7);
    ctx.lineTo(7.8, HIP + 15);
    ctx.lineTo(-7.8, HIP + 15);
    ctx.closePath();
    ctx.fill();
  }

  if (!back && !side) {
    if (suit) {
      // shirt, tie and lapels
      ctx.fillStyle = L.inner;
      ctx.beginPath(); ctx.moveTo(-2.8, SHOULDER - 0.6); ctx.lineTo(2.8, SHOULDER - 0.6); ctx.lineTo(1.3, SHOULDER + 11); ctx.lineTo(-1.3, SHOULDER + 11); ctx.closePath(); ctx.fill();
      if (L.tie === 1 || L.tie === 2) {
        if (L.tie === 2) { ctx.fillStyle = L.tieColor; ctx.fillRect(-2.6, SHOULDER + 0.2, 1.9, 2); ctx.fillRect(0.7, SHOULDER + 0.2, 1.9, 2); ell(ctx, 0, SHOULDER + 1.2, 1, 1, L.tieDark); }
        else {
          ctx.fillStyle = L.tieColor;
          ctx.beginPath(); ctx.moveTo(-1, SHOULDER + 0.4); ctx.lineTo(1, SHOULDER + 0.4); ctx.lineTo(1.7, SHOULDER + 9.6); ctx.lineTo(0, SHOULDER + 11.4); ctx.lineTo(-1.7, SHOULDER + 9.6); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(-0.2, SHOULDER + 2, 0.5, 6);
        }
      }
      if (L.tie === 3) { ctx.fillStyle = L.tieColor; rrect(ctx, -3.6, SHOULDER - 0.4, 7.2, 2.8, 1.3); ctx.fill(); }
      // the jacket's two fronts with lapels
      ctx.fillStyle = L.topDark;
      ctx.beginPath(); ctx.moveTo(-3.4, SHOULDER - 0.8); ctx.lineTo(-0.2, SHOULDER + 11.4); ctx.lineTo(-3.8, SHOULDER + 12.8); ctx.lineTo(-6.8, SHOULDER + 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(3.4, SHOULDER - 0.8); ctx.lineTo(0.2, SHOULDER + 11.4); ctx.lineTo(3.8, SHOULDER + 12.8); ctx.lineTo(6.8, SHOULDER + 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = L.topLine; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(-3.4, SHOULDER - 0.6); ctx.lineTo(-0.1, SHOULDER + 11.2); ctx.moveTo(3.4, SHOULDER - 0.6); ctx.lineTo(0.1, SHOULDER + 11.2); ctx.stroke();
      if (L.jacket === 4) { for (const by of [3, 6.2, 9.4]) ell(ctx, 0, SHOULDER + by, 0.7, 0.7, 'rgba(255,255,255,0.6)'); }
      else { ell(ctx, 0.2, SHOULDER + 9.8, 0.6, 0.6, 'rgba(255,255,255,0.55)'); }
      ell(ctx, 4.6, SHOULDER + 5.2, 1.1, 0.8, 'rgba(255,255,255,0.75)');   // a pocket square
    } else if (L.outfit === 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 6; i++) { const px = -4 + (i % 3) * 4; const py = SHOULDER + 3 + Math.floor(i / 3) * 5; ctx.beginPath(); ctx.moveTo(px, py - 1.5); ctx.lineTo(px + 1.5, py); ctx.lineTo(px, py + 1.5); ctx.lineTo(px - 1.5, py); ctx.closePath(); ctx.fill(); }
    } else if (L.outfit === 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; rrect(ctx, -3.8, SHOULDER + 8, 7.6, 3.4, 1.3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-1.3, SHOULDER); ctx.lineTo(-1.3, SHOULDER + 5); ctx.moveTo(1.3, SHOULDER); ctx.lineTo(1.3, SHOULDER + 5); ctx.stroke();
    } else if (L.outfit === 4 || L.outfit === 3) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-2.6, SHOULDER); ctx.quadraticCurveTo(0, SHOULDER + 3.8, 2.6, SHOULDER); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-5.4, HIP - 2.6, 10.8, 1.3);   // a belt
    }
    if (L.jacket > 0 && L.outfit !== 2) {
      ctx.fillStyle = hex(L.jacketColor, '#1f2937');
      ctx.fillRect(-shoulderHalf, SHOULDER - 0.4, 3.4, 14); ctx.fillRect(shoulderHalf - 3.4, SHOULDER - 0.4, 3.4, 14);
    }
  } else if (back && suit) {
    ctx.strokeStyle = L.topSeam; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(0, SHOULDER); ctx.lineTo(0, HIP + 1); ctx.stroke();
  }

  // belt of a suit
  if (suit && !dress) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-waistHalf, torsoBottom - 1, waistHalf * 2, 1); }

  // ---- arms in front
  if (!side) { drawArm(-shoulderHalf - 1.4, leftRaw, bendOf(-1) - P.step * 2.4, false, -elbowAmt(0.3, false) * (seated ? 2 : 0.7)); drawArm(shoulderHalf + 1.4, rightRaw, bendOf(1) + P.step * 2.4, true, elbowAmt(0.3, true) * (seated && P.raiseR === 0 ? 2 : 0.7)); }
  else drawArm(dir === 2 ? 1.4 : -1.4, nearRaw, 0, true, fw * elbowAmt(-sw, true));

  if (back) {
    // from behind: the collar, the shoulder seams and a belt line
    ctx.fillStyle = L.topLo;
    rrect(ctx, -4, SHOULDER - 1.5, 8, 2.6, 1); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-shoulderHalf + 1, SHOULDER + 1.2); ctx.lineTo(-4, SHOULDER - 0.6); ctx.moveTo(shoulderHalf - 1, SHOULDER + 1.2); ctx.lineTo(4, SHOULDER - 0.6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(-shoulderHalf + 2, SHOULDER + 2, 3, 8); ctx.fillRect(shoulderHalf - 5, SHOULDER + 2, 3, 8);
    if (!dress) { ctx.fillStyle = L.topBelt; ctx.fillRect(-waistHalf, torsoBottom - 2.4, waistHalf * 2, 1.2); }
  }
  // an orange rim light down the right edge: the Overlay palette
  if (!seated) { ctx.strokeStyle = 'rgba(255,138,61,0.38)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(shoulderHalf - 0.2, SHOULDER + 0.5); ctx.lineTo(waistHalf, torsoBottom - 1); ctx.stroke(); }
  if (seated) {
    // the chair back, between the viewer and the person: it hides the lower back and the hips, so they read as sitting in it
    ctx.fillStyle = lin(ctx, L, 'chair', -9, 0, 9, 0, '#324158', '#10161f', '#1d2738');
    rrect(ctx, -9.6, SHOULDER + 5.2, 19.2, 13.6, 3.4); ctx.fill();
    ctx.fillStyle = 'rgba(125,211,252,0.35)'; ctx.fillRect(-7.4, SHOULDER + 5.8, 14.8, 0.9);
    ctx.fillStyle = '#0b1019'; ctx.fillRect(-1.2, SHOULDER + 18.4, 2.4, 3);
  }
  // ---- neck
  ctx.fillStyle = L.skinShade;
  ctx.fillRect(-2.1, NECK - 1.6, 4.2, 3.8);
}

function hair(ctx: Ctx, L: Look, dir: number) {
  const back = dir === 3;
  const cx = 0, cy = HEAD_Y;
  const h = hex(L.hair, '#222222');
  ctx.fillStyle = lin(ctx, L, 'hair', cx - 5, cy - 6, cx + 5, cy + 4, L.hairLight, darker(h, 0.25), h);
  if (back && L.hairStyle !== 3) {
    ctx.beginPath(); ctx.ellipse(cx, cy - 0.2, HEAD_RX + 0.5, HEAD_RY + 0.4, 0, 0, TAU); ctx.fill();
    if (L.hairStyle === 1 || L.hairStyle === 8) { rrect(ctx, cx - HEAD_RX - 1.2, cy - 1, HEAD_RX * 2 + 2.4, L.hairStyle === 1 ? 12.5 : 7.6, 2); ctx.fill(); }
  }
  const cap = (r = 1) => { ctx.beginPath(); ctx.ellipse(cx, cy - 1.4, HEAD_RX + 0.7 * r, HEAD_RY + 0.3, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); };
  switch (L.hairStyle) {
    case 3: break; // none
    case 1: { // long
      ctx.beginPath(); ctx.ellipse(cx, cy - 0.4, HEAD_RX + 1.2, HEAD_RY + 0.8, 0, 0, TAU); ctx.fill();
      rrect(ctx, cx - HEAD_RX - 1.4, cy - 1, 2.8, 12, 1.3); ctx.fill(); rrect(ctx, cx + HEAD_RX - 1.4, cy - 1, 2.8, 12, 1.3); ctx.fill();
      break;
    }
    case 8: { // bob
      ctx.beginPath(); ctx.ellipse(cx, cy - 0.3, HEAD_RX + 1.2, HEAD_RY + 0.7, 0, 0, TAU); ctx.fill();
      rrect(ctx, cx - HEAD_RX - 1.2, cy - 1, 2.6, 7.4, 1.3); ctx.fill(); rrect(ctx, cx + HEAD_RX - 1.4, cy - 1, 2.6, 7.4, 1.3); ctx.fill();
      break;
    }
    case 2: { cap(1); ell(ctx, cx, cy - HEAD_RY - 1.8, 3, 2.6, h); break; } // bun
    case 7: { ctx.beginPath(); ctx.ellipse(cx, cy - 1.2, HEAD_RX + 2.8, HEAD_RY + 2.6, 0, 0, TAU); ctx.fill(); break; } // afro
    case 4: { for (let i = -2; i <= 2; i++) ell(ctx, cx + i * 2.3, cy - HEAD_RY + 0.6 + Math.abs(i) * 0.5, 2.4, 2.4, h); cap(1); break; } // curly
    case 5: { cap(1); ctx.beginPath(); ctx.ellipse(cx + 1, cy - HEAD_RY - 0.4, HEAD_RX, 2.6, 0, 0, TAU); ctx.fill(); break; } // quiff
    case 6: { // braids
      cap(1);
      if (back) { for (let i = -2; i <= 2; i++) { rrect(ctx, cx + i * 2.1 - 0.8, cy - 1, 1.6, 12 + (2 - Math.abs(i)) * 0.8, 0.8); ctx.fill(); } }
      else for (const sx of [-1, 1]) { rrect(ctx, cx + sx * (HEAD_RX + 0.2) - 0.9, cy - 0.5, 1.8, 11, 0.9); ctx.fill(); }
      break;
    }
    case 10: { // locs
      cap(1);
      if (back) { for (let i = -3; i <= 3; i++) { rrect(ctx, cx + i * 1.7 - 0.7, cy - 1.5, 1.4, 11 + (3 - Math.abs(i)) * 0.9, 0.7); ctx.fill(); } }
      else for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) { rrect(ctx, cx + sx * (HEAD_RX + 0.3 + k * 1.4) - 0.7, cy - 1, 1.4, 9.5 - k * 1.2, 0.7); ctx.fill(); }
      break;
    }
    default: { cap(1); } // short
  }
  // a sheen on the hair
  if (L.hairStyle !== 3 && !back) { ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(cx - 0.6, cy - 1.5, HEAD_RX - 0.4, Math.PI * 1.15, Math.PI * 1.65); ctx.stroke(); }
}

function head(ctx: Ctx, L: Look, dir: number) {
  const back = dir === 3;
  const side = dir === 1 || dir === 2;
  const fx = dir === 1 ? -1 : 1;
  ctx.save();
  // the head hinges at the neck: it tilts, dips and turns a little
  ctx.translate(P.look * 0.9 * (back ? 0 : 1), NECK + P.nod);
  ctx.rotate(P.tilt);
  ctx.translate(0, -NECK);
  if (side) ctx.scale(fx, 1);
  // hair behind the head (long styles)
  if (!back && (L.hairStyle === 1 || L.hairStyle === 8 || L.hairStyle === 7)) hair(ctx, L, dir);
  // ears
  if (!back) { ell(ctx, -HEAD_RX - 0.2, HEAD_Y + 0.8, 1, 1.7, L.skinShade); ell(ctx, HEAD_RX + 0.2, HEAD_Y + 0.8, 1, 1.7, L.skinShade); }
  // the head, lit from the upper left
  let hg = L.g.head;
  if (!hg) {
    hg = ctx.createRadialGradient(-1.4, HEAD_Y - 1.8, 0.8, 0, HEAD_Y, HEAD_RY + 1.6);
    hg.addColorStop(0, L.skinHi); hg.addColorStop(0.7, L.skin); hg.addColorStop(1, L.skinShade);
    L.g.head = hg;
  }
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.ellipse(0, HEAD_Y, HEAD_RX, HEAD_RY, 0, 0, TAU); ctx.fill(); outline(ctx, 1.2);
  if (!back) {
    const eyeY = HEAD_Y + 0.6;
    const look = side ? 1.2 : P.look;
    const closed = P.blink > 0.5;
    const eyesX = side ? 2.3 : -2.4;
    for (let k = 0; k < (side ? 1 : 2); k++) {
      const ex = side ? eyesX : (k === 0 ? -2.4 : 2.4);
      if (closed) {
        ctx.strokeStyle = 'rgba(20,12,8,0.85)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(ex - 1.3 + look * 0.4, eyeY); ctx.quadraticCurveTo(ex + look * 0.4, eyeY + 0.9, ex + 1.3 + look * 0.4, eyeY); ctx.stroke();
      } else {
        ell(ctx, ex + look * 0.4, eyeY, 1.45, 1.3, '#ffffff');
        ell(ctx, ex + look * 0.9, eyeY + 0.1, 0.85, 0.95, '#1b1410');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(ex + look * 0.9 - 0.45, eyeY - 0.55, 0.45, 0.45);
      }
      // eyebrows: they lift when it talks or laughs
      ctx.strokeStyle = L.browColor; ctx.lineWidth = 0.75;
      const by = eyeY - 2.3 - P.brow * 0.7;
      ctx.beginPath(); ctx.moveTo(ex - 1.4 + look * 0.4, by + 0.15); ctx.lineTo(ex + 1.4 + look * 0.4, by - 0.2 - P.brow * 0.3); ctx.stroke();
    }
    // cheeks, nose and mouth
    if (!side) { ell(ctx, -3.5, HEAD_Y + 2.9, 1.3, 0.8, 'rgba(255,110,100,0.16)'); ell(ctx, 3.5, HEAD_Y + 2.9, 1.3, 0.8, 'rgba(255,110,100,0.16)'); }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(side ? 4.2 : 0, HEAD_Y + 1.2); ctx.lineTo(side ? 4.9 : 0.6, HEAD_Y + 2.6); ctx.lineTo(side ? 3.8 : -0.4, HEAD_Y + 2.7); ctx.stroke();
    const mx0 = side ? 1.7 : -1.6, mx1 = side ? 3.5 : 1.6, my = HEAD_Y + 4.3;
    if (P.mouth > 0.12) {
      ctx.fillStyle = '#3a1a1a';
      ctx.beginPath(); ctx.ellipse((mx0 + mx1) / 2, my + 0.2, (mx1 - mx0) / 2 * 0.75, 0.5 + P.mouth * 1.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d96a6a'; ctx.beginPath(); ctx.ellipse((mx0 + mx1) / 2, my + 0.2 + P.mouth * 0.9, (mx1 - mx0) / 2 * 0.45, P.mouth * 0.5, 0, 0, TAU); ctx.fill();
    } else {
      ctx.strokeStyle = L.skinMouth; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(mx0, my - 0.4); ctx.quadraticCurveTo((mx0 + mx1) / 2, my + 0.9, mx1, my - 0.4); ctx.stroke();
    }
    // beard and moustache
    if (L.beard > 0) {
      ctx.fillStyle = L.beardColor;
      ctx.beginPath(); ctx.ellipse(0, HEAD_Y + 2.8, HEAD_RX - 0.4, HEAD_RY - 1.8, 0, 0.1, Math.PI - 0.1); ctx.fill();
      if (L.beard >= 2) { ctx.fillStyle = hex(L.hair, '#222222'); ctx.fillRect(-2, HEAD_Y + 2.7, 4, 1); }
    }
    // glasses
    if (L.glasses === 1 || L.accessory === 1) {
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 0.8;
      if (side) { rrect(ctx, eyesX - 1.9 + look * 0.4, eyeY - 1.6, 3.8, 3.2, 1.1); ctx.stroke(); }
      else { rrect(ctx, -4.3 + look * 0.4, eyeY - 1.6, 3.8, 3.2, 1.1); ctx.stroke(); rrect(ctx, 0.5 + look * 0.4, eyeY - 1.6, 3.8, 3.2, 1.1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-0.5, eyeY); ctx.lineTo(0.5, eyeY); ctx.stroke(); }
    }
    // earrings
    if (L.extra === 2) for (const ex of side ? [-HEAD_RX] : [-HEAD_RX - 0.2, HEAD_RX + 0.2]) ell(ctx, ex, HEAD_Y + 2.8, 1, 1, '#d6ac50');
  }
  if (back || (L.hairStyle !== 1 && L.hairStyle !== 8 && L.hairStyle !== 7)) hair(ctx, L, dir);
  else if (!back) {
    // the fringe of a long style in front
    ctx.fillStyle = hex(L.hair, '#222222');
    ctx.beginPath(); ctx.ellipse(0, HEAD_Y - 2.4, HEAD_RX + 0.3, 2.4, 0, Math.PI, 0); ctx.fill();
  }
  // a headset
  if (L.extra === 1) {
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, HEAD_Y - 0.6, HEAD_RX + 0.9, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ell(ctx, -HEAD_RX - 0.9, HEAD_Y + 0.3, 1.6, 2.2, '#111827'); ell(ctx, HEAD_RX + 0.9, HEAD_Y + 0.3, 1.6, 2.2, '#111827');
    if (!back && !side) { ctx.strokeStyle = '#111827'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(-HEAD_RX - 0.7, HEAD_Y + 1.8); ctx.quadraticCurveTo(-3, HEAD_Y + 5.4, -1, HEAD_Y + 5); ctx.stroke(); ell(ctx, -1, HEAD_Y + 5, 0.9, 0.7, '#0b1220'); }
  }
  // an orange rim light on the lower right of the head
  ctx.strokeStyle = 'rgba(255,138,61,0.42)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(0, HEAD_Y, HEAD_RX + 0.2, -0.5, 1.2); ctx.stroke();
  ctx.restore();
}

const R = { bob: 0, sx: 1, sy: 1, lean: 0, walking: false };

/** Works the pose out for this moment: the walk cycle, breathing, blinking, glances, and what it is doing at its spot. Nothing is allocated. */
export function poseFor(p: ExecutiveFigure, t: number, seed: number): { bob: number; sx: number; sy: number; lean: number; walking: boolean } {
  // (returns the shared scratch object R)
  const walking = !!p.moving && !p.seated;
  const sp = walking ? clamp01((p.speed ?? 2.2) / 2.2) : 0;
  const phase = p.gait ?? (walking ? t / 135 : 0);
  // the stride is short while it sets off and while it brakes, full at walking speed
  const amp = walking ? 0.3 + 0.7 * sp : 0;
  P.t = t;
  P.step = walking ? Math.sin(phase) * amp : 0;
  P.lift = walking ? 0.5 + 0.5 * sp : 0;
  P.raiseR = 0; P.raiseBoth = 0; P.sway = 0; P.mouth = 0; P.tilt = 0; P.nod = 0; P.brow = 0; P.look = 0;
  P.prop = p.prop ?? '';
  const cosAbs = walking ? Math.abs(Math.cos(phase)) : 0;
  let bob = 0, sy = 1, lean = 0;
  if (walking) {
    bob = -cosAbs * 1.7 * sp;               // lowest when the feet are far apart
    sy = 1 + 0.035 * (cosAbs - 0.55) * sp;  // a little taller in the air, squashed when a foot lands
    lean = 0.075 * sp;                      // leans into the walk
    P.sway = 0;
  } else {
    sy = 1 + 0.012 * Math.sin(t / 650 + seed);   // breathing
    if (!p.seated) bob = Math.sin(t / 650 + seed) * 0.25;
  }
  // blinking: a quick close every three or four seconds, each person on their own beat
  const bph = (t + seed * 700) % 3700;
  P.blink = bph < 140 ? (bph < 70 ? bph / 70 : (140 - bph) / 70) : 0;
  const act = p.act;
  if (!walking) {
    if (act === 'sleep') {
      P.blink = 1; P.tilt = 0.22 + Math.sin(t / 1400 + seed) * 0.05; P.nod = 1.6 + Math.sin(t / 1400 + seed) * 0.6; P.mouth = 0.18 * (0.5 + 0.5 * Math.sin(t / 1400 + seed));
      sy = 1 + 0.022 * Math.sin(t / 1400 + seed);   // slow deep breaths
    } else if (act === 'stretch') {
      const s = 0.5 - 0.5 * Math.cos(t / 750 + seed);
      P.raiseBoth = s; P.tilt = -0.05 * s; sy = 1 + 0.045 * s; P.mouth = 0.3 * s;   // a yawn
    } else if (p.talking) {
      // taking turns: about two thirds of the time it is the one talking (mouth moving, a hand gesture), the rest of the time it listens and nods
      const turn = Math.floor(t / 2600 + seed * 1.7) % 3 !== 0;
      if (turn) {
        P.mouth = clamp01(0.5 + 0.5 * Math.sin(t / 95 + seed * 3)) * 0.9;
        P.raiseR = clamp01(0.32 + 0.3 * Math.sin(t / 310 + seed));
        P.brow = 0.4 + 0.4 * Math.sin(t / 700 + seed);
        P.nod = Math.sin(t / 240 + seed) * 0.35;
      } else {
        P.nod = Math.max(0, Math.sin(t / 420 + seed)) * 0.9;
        P.tilt = 0.05;
      }
    } else if (p.prop === 'cup' || p.prop === 'water') {
      // sips now and then: the cup goes up to the mouth
      const s = clamp01(Math.sin(t / 700 + seed) * 1.6);
      P.raiseR = 0.12 + s * 0.88; P.tilt = -0.06 * s; P.mouth = s > 0.8 ? 0.2 : 0;
    } else if (p.prop === 'food') {
      const s = clamp01(Math.sin(t / 560 + seed) * 1.5);
      P.raiseR = 0.12 + s * 0.88; P.mouth = s > 0.85 ? 0.35 : (0.5 + 0.5 * Math.sin(t / 130 + seed)) * 0.25 * clamp01(Math.cos(t / 560 + seed) + 0.5);   // chewing
    } else if (act === 'window') {
      P.look = Math.sin(t / 3400 + seed) * 0.5; P.nod = 0.3; P.sway = 0.04 * Math.sin(t / 900 + seed);
    } else if (!p.seated) {
      // idle: the head turns to look around, the arms sway a little
      P.look = Math.sin(t / 1900 + seed) * Math.sin(t / 4700 + seed * 2);
      P.tilt = Math.sin(t / 2300 + seed) * 0.03;
      P.sway = 0.05 * Math.sin(t / 1100 + seed);
    }
  } else if (p.typing || p.seated) {
    // at the desk: it watches the screen, the head dips a touch as it types
    P.nod = p.typing ? Math.abs(Math.sin(t / 380 + seed)) * 0.35 : 0;
  }
  if (p.seated && (p.prop === 'food' || p.prop === 'cup')) {
    const s = clamp01(Math.sin(t / 560 + seed) * 1.5);
    P.raiseR = s;
    if (p.prop === 'food') P.mouth = s > 0.85 ? 0.3 : 0;
  }
  if (p.seated && act === 'sleep') { P.blink = 1; P.tilt = 0.22 + Math.sin(t / 1400 + seed) * 0.05; P.nod = 1.6; }
  R.bob = bob; R.sy = sy; R.sx = 1 - (sy - 1) * 0.6; R.lean = lean; R.walking = walking;
  return R;
}

const RING_DASH = [3, 3];
const NO_DASH: number[] = [];

// ---- the whole thing: the light under the feet, the figure, the name tag -------------------------------------------------------------------------
export function drawExecutive(ctx: Ctx, p: ExecutiveFigure, t: number, _dark: boolean): void {
  const L = lookOf(p.avatar);
  const px = p.x * T;
  const py = p.y * T;
  const feet = py + 11;
  const seed = seedOf(p.id ?? p.name);
  const pose = poseFor(p, t, seed);
  const seatedDrop = p.seated ? 9 : 0;
  const walking = pose.walking;
  const sp = walking ? clamp01((p.speed ?? 2.2) / 2.2) : 0;

  // ground shadow (it shrinks a little with each bounce) and the state ring: a ring of light under the feet in the colour of what they are doing (the Overlay look)
  if (!p.seated) {
    const sh = walking ? 1 - 0.07 * Math.abs(Math.cos(p.gait ?? t / 135)) : 1;
    ell(ctx, px, feet + 1, 8.8 * sh, 3.2 * sh, 'rgba(8,14,28,0.38)');
    ctx.strokeStyle = p.dot ?? '#3dffa6';
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t / 700 + seed);
    ctx.lineWidth = 1.2; ctx.setLineDash(RING_DASH);
    ctx.lineDashOffset = -t / 90;   // the ring slowly turns
    ctx.beginPath(); ctx.ellipse(px, feet + 1, 11, 4, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash(NO_DASH); ctx.globalAlpha = 1;
  } else {
    ell(ctx, px, feet - 1, 7.5, 2.8, 'rgba(8,14,28,0.22)');
  }

  const sh = p.sheet;
  if (sh) {
    // a picture of a 3D character: the row is the way it faces, the column is standing, sitting or one of the walking frames
    const k = PIC_H / (sh.bottom - sh.top);
    const col = p.seated ? 1 : walking ? 2 + (Math.floor((((p.gait ?? t / 135) / TAU) % 1 + 1) % 1 * sh.walk) % sh.walk) : 0;
    const w = sh.fw * k, h = sh.fh * k;
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sh.img, col * sh.fw, p.dir * sh.fh, sh.fw, sh.fh, px - w / 2, feet + 1 + (p.seated ? 3 : 0) - sh.bottom * k, w, h);
    ctx.restore();
    if (p.prop) {
      ctx.save();
      ctx.translate(px + (p.dir === 1 ? -7 : p.dir === 3 ? -6 : 7), feet - PIC_H * 0.42);
      drawProp(ctx, p.prop, t);
      ctx.restore();
    }
  } else if (p.art && p.art.naturalWidth > 0) {
    const h = 56;
    const w = h * p.art.naturalWidth / p.art.naturalHeight;
    ctx.save();
    ctx.translate(px, feet + R.bob + seatedDrop);
    if (walking) ctx.rotate((p.dir === 1 ? -1 : 1) * Math.sin(p.gait ?? t / 135) * 0.03 * sp);
    ctx.drawImage(p.art, -w / 2, -h, w, h);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(px, feet + R.bob + seatedDrop);
    // the body leans into the walk (towards the way it faces), squashes and stretches
    if (R.lean !== 0 && (p.dir === 1 || p.dir === 2)) ctx.rotate((p.dir === 1 ? -1 : 1) * R.lean);
    ctx.scale(SIZE * R.sx, SIZE * R.sy);
    body(ctx, L, p.dir, !!p.seated, !!p.typing);
    head(ctx, L, p.dir);
    ctx.restore();
  }

  // a few z's rise from a sleeper
  if (p.act === 'sleep') {
    ctx.fillStyle = '#e7e8e0';
    ctx.font = '700 8px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const ph = ((t / 2400 + i / 3) % 1);
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.9;
      ctx.fillText('z', px + 8 + ph * 6 + i * 2, py - 42 - ph * 14 - (p.seated ? 0 : 0));
    }
    ctx.globalAlpha = 1;
  }

  // name tag: a flat slate pill with a hairline edge and a status dot. The dot is the only colour.
  ctx.font = '600 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const dotW = p.dot ? 8 : 0;
  const w = ctx.measureText(p.name).width + 12 + dotW;
  const ty = (p.sheet ? py + 12 - PIC_H - 7 : py - 44 - Math.round(44 * (SIZE - 1)) - 6) - (p.tagLift ?? 0) + (p.seated ? 2 : 0);
  ctx.fillStyle = 'rgba(10,17,14,0.92)';
  rrect(ctx, px - w / 2, ty - 7.5, w, 14, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(231,232,224,0.34)'; ctx.lineWidth = 1;
  rrect(ctx, px - w / 2, ty - 7.5, w, 14, 3); ctx.stroke();
  if (p.dot) ell(ctx, px - w / 2 + 8, ty - 0.3, 2.3, 2.3, p.dot);
  ctx.fillStyle = '#e7e8e0';
  ctx.fillText(p.name, px + dotW / 2, ty);
}
