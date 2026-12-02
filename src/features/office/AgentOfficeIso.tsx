// The agents' office in 3D: an isometric cutaway "dollhouse". Only the two back walls stand tall, the front walls are low, so you look straight into the open floor, the Chief of Staff's
// office, the lounge, the kitchen, the restrooms and the agents' boardroom, with the agents walking, sitting, getting coffee and using the rooms. Drawn procedurally on a canvas
// (no images): the floor and tall walls once, the furniture and people each frame in depth order. It runs the same small agent simulation as the office map, so what they do here is
// what they do there. Everyone can open it; only the owner (who can see the agents) sees them.
import { useEffect, useRef, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import type { Item, MapDef } from './world/types';
import { ITEM_DEFS, buildSolid } from './world/world';
import { agentAvatar, assignSeats, deskStand, deskWalkable, initAgentSim, meetingSpots, sortAgents, statusDot, stepAgent, type AgentInfo, type AgentSim } from './world/agents';
import { WING_COLOR, WING_LABEL, type WingState } from './world/wingGlow';

const X0 = 32, Y0 = 11, GW = 30, GH = 21;     // the suite on the map (tiles), and its size
const TW = 56, TH = 28;                        // 2:1 isometric tiles
const WALL_TALL = 84, WALL_LOW = 14, WALL_MID = 34;
const OX = (GH + 1) * (TW / 2), OY = WALL_TALL + 24;
const W = (GW + GH + 2) * (TW / 2), H = (GW + GH) * (TH / 2) + OY + 70;

type Pt = [number, number];
const sx = (lx: number, ly: number) => OX + (lx - ly) * (TW / 2);
const sy = (lx: number, ly: number, z = 0) => OY + (lx + ly) * (TH / 2) - z;
const P = (lx: number, ly: number, z = 0): Pt => [sx(lx, ly), sy(lx, ly, z)];

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('')}`;
}
function poly(ctx: CanvasRenderingContext2D, pts: Pt[], fill: string, stroke?: string) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke ?? fill; ctx.lineWidth = 0.6; ctx.stroke();   // a hairline in the same colour hides the seams between faces
}

/** A box with three shaded faces: the top (lightest), the face towards +y (left on screen) and the face towards +x (right on screen, darkest). Origin lx,ly in tiles, z in pixels. */
function box(ctx: CanvasRenderingContext2D, lx: number, ly: number, w: number, d: number, z: number, h: number, col: string) {
  poly(ctx, [P(lx, ly + d, z + h), P(lx + w, ly + d, z + h), P(lx + w, ly + d, z), P(lx, ly + d, z)], shade(col, -0.16));
  poly(ctx, [P(lx + w, ly, z + h), P(lx + w, ly + d, z + h), P(lx + w, ly + d, z), P(lx + w, ly, z)], shade(col, -0.32));
  poly(ctx, [P(lx, ly, z + h), P(lx + w, ly, z + h), P(lx + w, ly + d, z + h), P(lx, ly + d, z + h)], col);
}
function shadowAt(ctx: CanvasRenderingContext2D, lx: number, ly: number, w: number, d: number, a = 0.22) {
  poly(ctx, [P(lx + 0.05, ly + 0.05), P(lx + w + 0.28, ly + 0.05), P(lx + w + 0.28, ly + d + 0.28), P(lx + 0.05, ly + d + 0.28)], `rgba(10,14,22,${a})`);
}
function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}

// the floors: dark carpet on the open floor, oak in the Chief of Staff's office and the lounge, pale tile in the kitchen and restrooms, blue-grey carpet in the boardroom
type Floor = { a: string; b: string };
const FLOORS: Record<string, Floor> = { open: { a: '#2b3139', b: '#2e353e' }, oak: { a: '#b79a76', b: '#af9170' }, tile: { a: '#c9cdd2', b: '#c1c6cc' }, board: { a: '#3a4558', b: '#3d495c' } };
function floorAt(x: number, y: number): Floor {
  if (x >= 54 && y <= 18) return FLOORS.oak;
  if (y >= 24) { if (x <= 38) return FLOORS.oak; if (x <= 48) return FLOORS.tile; return FLOORS.board; }
  return FLOORS.open;
}
const ROOM_LABELS: { t: string; x: number; y: number }[] = [
  { t: 'Chief of Staff', x: 57.5, y: 12.3 }, { t: 'Lounge', x: 35.5, y: 29.6 }, { t: 'Kitchen', x: 42, y: 29.6 }, { t: 'WC', x: 47, y: 24.4 }, { t: "Agents' boardroom", x: 55, y: 30.2 },
];

interface Drawable { key: number; order: number; draw: () => void }

function itemDrawable(ctx: CanvasRenderingContext2D, it: Item): Drawable | null {
  const def = ITEM_DEFS[it.t];
  if (!def || it.t === 'wallslab' || it.t === 'rug') return null;
  const rot = (it.r ?? 0) % 2 === 1;
  const w = rot ? def.h : def.w, d = rot ? def.w : def.h;
  const lx = it.x - X0, ly = it.y - Y0;
  const key = lx + w + ly + d;
  let order = 0;
  const draw = () => {
    switch (it.t) {
      case 'desk': shadowAt(ctx, lx, ly, w, d); box(ctx, lx, ly, w, d, 0, 24, '#c9a878'); box(ctx, lx + 0.05, ly + 0.05, w - 0.1, d - 0.1, 24, 2, '#d8bd92'); break;
      case 'computer': case 'dualmonitor': case 'ultrawide': {
        const n = it.t === 'dualmonitor' ? 2 : 1, ww = it.t === 'ultrawide' ? 0.95 : 0.42;
        for (let i = 0; i < n; i++) { const mx = lx + (it.t === 'dualmonitor' ? 0.12 + i * 0.5 : 0.28); box(ctx, mx, ly + 0.2, ww, 0.1, 26, 17, '#1d2530'); poly(ctx, [P(mx + 0.04, ly + 0.3, 41), P(mx + ww - 0.04, ly + 0.3, 41), P(mx + ww - 0.04, ly + 0.3, 29), P(mx + 0.04, ly + 0.3, 29)], '#5b9bd5'); }
        break;
      }
      case 'papers': box(ctx, lx + 0.2, ly + 0.2, 0.5, 0.4, 26, 1.5, '#f1efe8'); break;
      case 'mug': box(ctx, lx + 0.35, ly + 0.3, 0.2, 0.2, 26, 6, '#e6e1d6'); break;
      case 'laptop': box(ctx, lx + 0.2, ly + 0.25, 0.55, 0.4, 26, 2, '#9aa3ad'); break;
      case 'globe': ell(ctx, sx(lx + 0.5, ly + 0.5), sy(lx + 0.5, ly + 0.5, 34), 7, 7, '#3b82c4'); break;
      case 'chair': shadowAt(ctx, lx + 0.1, ly + 0.1, 0.8, 0.8, 0.18); box(ctx, lx + 0.2, ly + 0.2, 0.6, 0.6, 9, 5, '#27303b'); box(ctx, lx + 0.2, ly + 0.74, 0.6, 0.1, 14, 15, '#303a46'); box(ctx, lx + 0.42, ly + 0.42, 0.16, 0.16, 0, 9, '#1c232c'); break;
      case 'plant': case 'flowers': case 'monstera': case 'tree': case 'palm': {
        const cx = sx(lx + 0.5, ly + 0.5), cy = sy(lx + 0.5, ly + 0.5);
        ell(ctx, cx, cy + 2, 9, 4, 'rgba(10,14,22,0.22)'); box(ctx, lx + 0.28, ly + 0.28, 0.44, 0.44, 0, 12, '#9a5b3c');
        for (const [ox, oy, r, c] of [[0, -22, 11, '#3f7d4e'], [-7, -15, 8, '#4d8f5b'], [7, -16, 8, '#356b43'], [0, -30, 7, '#5a9d66']] as const) ell(ctx, cx + ox, cy + oy, r, r * 0.85, c);
        break;
      }
      case 'lamp': { const cx = sx(lx + 0.5, ly + 0.5), cy = sy(lx + 0.5, ly + 0.5); ell(ctx, cx, cy + 1, 6, 3, 'rgba(10,14,22,0.2)'); ctx.fillStyle = '#3a3f47'; ctx.fillRect(cx - 1, cy - 40, 2, 40); ell(ctx, cx, cy - 42, 8, 6, '#f2d98c'); break; }
      case 'sofa': case 'loveseat': case 'armchair': {
        const col = '#4a5b88'; shadowAt(ctx, lx, ly, w, d);
        box(ctx, lx, ly, w, d, 0, 12, col);
        if (w >= d) { box(ctx, lx, ly, w, 0.28, 12, 16, shade(col, -0.08)); box(ctx, lx, ly + 0.28, 0.2, d - 0.28, 12, 8, shade(col, -0.05)); box(ctx, lx + w - 0.2, ly + 0.28, 0.2, d - 0.28, 12, 8, shade(col, -0.05)); }
        else { box(ctx, lx, ly, 0.28, d, 12, 16, shade(col, -0.08)); box(ctx, lx + 0.28, ly, w - 0.28, 0.2, 12, 8, shade(col, -0.05)); box(ctx, lx + 0.28, ly + d - 0.2, w - 0.28, 0.2, 12, 8, shade(col, -0.05)); }
        break;
      }
      case 'coffeetable': case 'sidetable': shadowAt(ctx, lx, ly, w, d, 0.16); box(ctx, lx, ly, w, d, 8, 4, '#8c6b4a'); box(ctx, lx + 0.1, ly + 0.1, 0.12, 0.12, 0, 8, '#5d4630'); box(ctx, lx + w - 0.22, ly + d - 0.22, 0.12, 0.12, 0, 8, '#5d4630'); break;
      case 'table': case 'conference': case 'longtable': case 'worktable': shadowAt(ctx, lx, ly, w, d); box(ctx, lx + 0.15, ly + 0.15, w - 0.3, d - 0.3, 0, 18, '#6b5a4a'); box(ctx, lx, ly, w, d, 18, 4, '#d9c3a0'); break;
      case 'roundtable': { const cx = sx(lx + w / 2, ly + d / 2), cy = sy(lx + w / 2, ly + d / 2); ell(ctx, cx, cy + 3, 22, 10, 'rgba(10,14,22,0.2)'); ctx.fillStyle = '#6b5a4a'; ctx.fillRect(cx - 3, cy - 18, 6, 18); ell(ctx, cx, cy - 18, 24, 12, '#d9c3a0'); break; }
      case 'stool': case 'barstool': { const cx = sx(lx + 0.5, ly + 0.5), cy = sy(lx + 0.5, ly + 0.5); ell(ctx, cx, cy + 1, 8, 4, 'rgba(10,14,22,0.2)'); ctx.fillStyle = '#2c3440'; ctx.fillRect(cx - 2, cy - 12, 4, 12); ell(ctx, cx, cy - 13, 9, 5, '#3b82c4'); break; }
      case 'whiteboard': case 'tv': case 'frame': case 'noticeboard': box(ctx, lx, ly, w, 0.12, 20, it.t === 'frame' ? 14 : 22, it.t === 'tv' ? '#1d2530' : '#eef1f4'); break;
      case 'shelf': box(ctx, lx, ly, w, 0.45, 0, 64, '#7a5c3e'); for (let i = 0; i < 4; i++) box(ctx, lx + 0.05, ly + 0.46, w - 0.1, 0.02, 8 + i * 15, 1.5, '#d6c3a5'); break;
      case 'fridge': box(ctx, lx + 0.1, ly + 0.1, 0.8, 0.8, 0, 54, '#e4e8ec'); break;
      case 'counter': case 'sink': box(ctx, lx, ly, w, d, 0, 28, '#5c6470'); box(ctx, lx - 0.02, ly - 0.02, w + 0.04, d + 0.04, 28, 3, '#dfe3e8'); break;
      case 'cooler': box(ctx, lx + 0.25, ly + 0.25, 0.5, 0.5, 0, 28, '#dfe6ee'); box(ctx, lx + 0.3, ly + 0.3, 0.4, 0.4, 28, 16, '#7fb2e5'); break;
      case 'coffee': box(ctx, lx + 0.2, ly + 0.2, 0.6, 0.6, 0, 22, '#2b323c'); box(ctx, lx + 0.28, ly + 0.28, 0.2, 0.2, 22, 4, '#c0392b'); break;
      case 'vending': box(ctx, lx + 0.1, ly + 0.1, 0.8, 0.8, 0, 58, '#b6382f'); poly(ctx, [P(lx + 0.15, ly + 0.9, 50), P(lx + 0.85, ly + 0.9, 50), P(lx + 0.85, ly + 0.9, 22), P(lx + 0.15, ly + 0.9, 22)], '#e9eef5'); break;
      case 'toilet': box(ctx, lx + 0.15, ly + 0.2, 0.7, 0.6, 0, 12, '#eef1f4'); box(ctx, lx + 0.7, ly + 0.2, 0.22, 0.6, 12, 12, '#dfe3e8'); break;
      case 'bin': box(ctx, lx + 0.3, ly + 0.3, 0.4, 0.4, 0, 12, '#7d8791'); break;
      case 'mirror': box(ctx, lx + 0.2, ly + 0.4, 0.6, 0.1, 6, 40, '#cfe3f0'); break;
      case 'fishtank': box(ctx, lx, ly + 0.1, w, 0.7, 0, 30, '#5ea6d6'); break;
      case 'dog': case 'cat': { const cx = sx(lx + 0.5, ly + 0.5), cy = sy(lx + 0.5, ly + 0.5); ell(ctx, cx, cy, 8, 4, 'rgba(10,14,22,0.2)'); ell(ctx, cx, cy - 5, 8, 5, it.t === 'dog' ? '#d9c6a3' : '#e0903f'); ell(ctx, cx + 7, cy - 9, 4, 4, it.t === 'dog' ? '#d9c6a3' : '#e0903f'); break; }
      default: { let h2 = 0; for (const c of it.t) h2 = (h2 * 31 + c.charCodeAt(0)) >>> 0; box(ctx, lx + 0.1, ly + 0.1, w - 0.2, d - 0.2, 0, 16, ['#8a94a3', '#a59785', '#7b8f84', '#9a8aa0'][h2 % 4]); }
    }
  };
  if (['computer', 'dualmonitor', 'ultrawide', 'papers', 'mug', 'laptop', 'globe'].includes(it.t)) order = 1;
  if (it.t === 'chair') order = -1;
  return { key, order, draw };
}

export interface IsoProps { map: MapDef; items: Item[]; agents: AgentInfo[]; wingState: WingState | null; onClose: () => void }

export function AgentOfficeIso({ map, items, agents, wingState, onClose }: IsoProps) {
  const cv = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const live = useRef({ agents, wingState, zoom });
  live.current = { agents, wingState, zoom };
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    const canvas = cv.current; if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    // the still parts: the floor and the tall back walls, drawn once
    const still = document.createElement('canvas'); still.width = canvas.width; still.height = canvas.height;
    const sc = still.getContext('2d')!; sc.scale(dpr, dpr);
    for (let ly = 0; ly < GH; ly++) for (let lx = 0; lx < GW; lx++) {
      const x = lx + X0, y = ly + Y0, f = floorAt(x, y);
      poly(sc, [P(lx, ly), P(lx + 1, ly), P(lx + 1, ly + 1), P(lx, ly + 1)], (lx + ly) % 2 ? f.a : f.b);
    }
    // the west wall stands along the whole side (with the doorways open to the courtyard), so there are two tall back walls like in a dollhouse
    for (let ly = 1; ly < GH; ly++) {
      const doorway = (ly >= 4 && ly <= 6) || ly === 16 || ly === 17;
      if (doorway || map.walls[ly + Y0]?.[X0]) continue;
      box(sc, 0, ly, 1, 1, 0, WALL_TALL, '#d8d4cb');
      if (ly % 3 === 1 && ly < GH - 2) poly(sc, [P(1, ly + 0.1, WALL_TALL - 16), P(1, ly + 0.9, WALL_TALL - 16), P(1, ly + 0.9, 30), P(1, ly + 0.1, 30)], '#8fb6dc');
    }
    for (let ly = 0; ly < GH; ly++) for (let lx = 0; lx < GW; lx++) {
      const x = lx + X0, y = ly + Y0;
      if (!map.walls[y]?.[x]) continue;
      const tall = y === Y0 || x === X0;
      if (!tall) continue;
      box(sc, lx, ly, 1, 1, 0, WALL_TALL, '#d8d4cb');
      if (y === Y0 && lx % 2 === 1 && lx < GW - 2) poly(sc, [P(lx + 0.1, ly + 1, WALL_TALL - 16), P(lx + 0.9, ly + 1, WALL_TALL - 16), P(lx + 0.9, ly + 1, 30), P(lx + 0.1, ly + 1, 30)], '#9fc4e6');
      if (x === X0 && ly % 3 === 1 && ly < GH - 2) poly(sc, [P(lx + 1, ly + 0.1, WALL_TALL - 16), P(lx + 1, ly + 0.9, WALL_TALL - 16), P(lx + 1, ly + 0.9, 30), P(lx + 1, ly + 0.1, 30)], '#8fb6dc');
    }

    const solid = buildSolid(map, items);
    const walk = deskWalkable(solid);
    const sims = new Map<string, AgentSim>();
    const furniture: Drawable[] = [];
    for (const it of items) { if (it.x < X0 || it.x > X0 + GW || it.y < Y0 || it.y > Y0 + GH) continue; const d = itemDrawable(ctx, it); if (d) furniture.push(d); }
    // walls that are not the tall back walls: low outer walls, and medium partitions between the rooms
    for (let ly = 0; ly < GH; ly++) for (let lx = 0; lx < GW; lx++) {
      const x = lx + X0, y = ly + Y0;
      if (!map.walls[y]?.[x] || y === Y0 || x === X0) continue;
      const low = y === Y0 + GH - 1 || x === X0 + GW - 1;
      furniture.push({ key: lx + 1 + ly + 1, order: 2, draw: () => box(ctx, lx, ly, 1, 1, 0, low ? WALL_LOW : WALL_MID, low ? '#cfcbc2' : '#d8d4cb') });
    }
    // the rugs lie on the floor, under everything
    const rugs = items.filter((i) => i.t === 'rug' && i.x >= X0 && i.x <= X0 + GW && i.y >= Y0 && i.y <= Y0 + GH);

    let raf = 0, last = performance.now(), nowS = 0, roofA = 0;
    const frame = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs; nowS += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(still, 0, 0, W, H);
      for (const r of rugs) poly(ctx, [P(r.x - X0 + 0.1, r.y - Y0 + 0.1), P(r.x - X0 + 2.9, r.y - Y0 + 0.1), P(r.x - X0 + 2.9, r.y - Y0 + 1.9), P(r.x - X0 + 0.1, r.y - Y0 + 1.9)], 'rgba(120,110,170,0.55)');
      // the agents
      const { agents: ag } = live.current;
      const ordered = sortAgents(ag);
      const seats = assignSeats(ordered);
      const spots = meetingSpots(solid, Math.max(1, ordered.length));
      const others = ordered.map((o) => { const s = sims.get(o.id); return { id: o.id, x: s?.x ?? 0, y: s?.y ?? 0, dest: s?.dest }; });
      const away = [...sims.values()].filter((s) => s.mode !== 'desk' && !s.seated).length;
      const people: Drawable[] = [];
      ordered.forEach((a, i) => {
        const home = deskStand(seats.get(a.id) ?? i);
        let s = sims.get(a.id);
        if (!s) { s = initAgentSim(a.id, home, nowS); sims.set(a.id, s); }
        s.home = home;
        stepAgent(s, dt, nowS, a.status, { solid: walk, owner: null, meetingSpot: spots[i], rand: Math.random, others, away });
        const av = agentAvatar(a);
        const lx = s.x - X0, ly = s.y - Y0;
        const key = lx + ly + (s.seated ? 0.9 : 0.15);
        people.push({ key, order: 5, draw: () => {
          const cx = sx(lx, ly), cy = sy(lx, ly), sit = s!.seated ? 8 : 0, walkPhase = s!.moving ? Math.sin(nowS * 9) : 0;
          ctx.save(); ctx.translate(cx, cy); ctx.scale(1.45, 1.45); ctx.translate(-cx, -cy);
          ell(ctx, cx, cy, 9, 4.5, 'rgba(10,14,22,0.28)');
          ctx.fillStyle = av.pants; ctx.fillRect(cx - 4, cy - 12 + sit - 1, 3.2, 12 - sit + walkPhase * 2); ctx.fillRect(cx + 0.8, cy - 12 + sit - 1, 3.2, 12 - sit - walkPhase * 2);
          ctx.fillStyle = av.jacket ? av.jacketColor : av.shirt;
          ctx.beginPath(); ctx.roundRect(cx - 6, cy - 30 + sit, 12, 20, 5); ctx.fill();
          ctx.fillStyle = av.skin; ctx.beginPath(); ctx.arc(cx, cy - 35 + sit, 5.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = av.hair; ctx.beginPath(); ctx.arc(cx, cy - 37 + sit, 5.4, Math.PI, 0); ctx.fill();
          // the name and what they are doing: a flat pill with a status dot
          ctx.font = '600 10px system-ui, sans-serif'; const nm = a.name.split(' ')[0]; const tw = ctx.measureText(nm).width + 18;
          ctx.fillStyle = 'rgba(20,23,27,0.9)'; ctx.beginPath(); ctx.roundRect(cx - tw / 2, cy - 58 + sit, tw, 15, 7); ctx.fill();
          ctx.fillStyle = statusDot(a.status); ctx.beginPath(); ctx.arc(cx - tw / 2 + 8, cy - 50.5 + sit, 2.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#e6e8eb'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(nm, cx + 4, cy - 50.5 + sit);
          ctx.restore();
        } });
      });
      for (const id of [...sims.keys()]) if (!ordered.some((o) => o.id === id)) sims.delete(id);
      const all = [...furniture, ...people].sort((a, b) => a.key - b.key || a.order - b.order);
      for (const d of all) d.draw();
      // the names of the rooms, on the floor
      ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const l of ROOM_LABELS) { const w2 = ctx.measureText(l.t).width + 14, px = sx(l.x - X0, l.y - Y0), py = sy(l.x - X0, l.y - Y0, 2); ctx.fillStyle = 'rgba(20,23,27,0.62)'; ctx.beginPath(); ctx.roundRect(px - w2 / 2, py - 8, w2, 16, 6); ctx.fill(); ctx.fillStyle = '#e6e8eb'; ctx.fillText(l.t, px, py + 0.5); }
      // zoomed out, the roof closes over the building; zoom in and it opens, so you can see inside
      const target = Math.max(0, Math.min(1, (0.95 - live.current.zoom) / 0.3));
      roofA += (target - roofA) * Math.min(1, dt * 6);
      if (roofA > 0.01) {
        ctx.save(); ctx.globalAlpha = roofA;
        const z = WALL_TALL;
        poly(ctx, [P(0, 0, z), P(GW, 0, z), P(GW, GH, z), P(0, GH, z)], '#3a4350');
        poly(ctx, [P(0, GH, z), P(GW, GH, z), P(GW, GH, 0), P(0, GH, 0)], '#2b323d');
        poly(ctx, [P(GW, 0, z), P(GW, GH, z), P(GW, GH, 0), P(GW, 0, 0)], '#222831');
        for (let i = 0; i < 4; i++) { const rx = 3 + i * 6.5; poly(ctx, [P(rx, 3, z + 1), P(rx + 4, 3, z + 1), P(rx + 4, 7, z + 1), P(rx, 7, z + 1)], 'rgba(120,170,225,0.55)'); }
        ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#e6e8eb';
        const tx = sx(GW / 2, GH * 0.62), ty = sy(GW / 2, GH * 0.62, z);
        ctx.fillText('EXECUTIVE SUITE', tx, ty);
        ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = live.current.wingState ? WING_COLOR[live.current.wingState] : '#a8b0ba';
        ctx.fillText(live.current.wingState ? WING_LABEL[live.current.wingState] : '', tx, ty + 18);
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [map, items]);

  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const accent = wingState ? WING_COLOR[wingState] : '#7a828c';
  return (
    <div className="crew-hq fixed inset-0 z-[70] flex flex-col bg-background/95 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="The agents' office in 3D">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <h2 className="hq-h2">The agents&rsquo; office</h2>
        <span className="hq-chip" style={{ background: `${accent}22`, color: accent }}>{wingState ? WING_LABEL[wingState] : 'Agents'}</span>
        <span className="hq-meta hidden sm:inline">Drag to move. Zoom in to see inside, zoom out and the roof closes.</span>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))} className="hq-btn-soft hq-focus rounded-lg p-2"><ZoomOut className="h-4 w-4" /></button>
          <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2.2, z + 0.15))} className="hq-btn-soft hq-focus rounded-lg p-2"><ZoomIn className="h-4 w-4" /></button>
          <button type="button" aria-label="Close" onClick={onClose} className="hq-btn-soft hq-focus rounded-lg p-2"><X className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const d = drag.current; if (d) setPan({ x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y }); }}
        onPointerUp={() => { drag.current = null; }}
        onWheel={(e) => setZoom((z) => Math.max(0.5, Math.min(2.2, z - e.deltaY * 0.001)))}
        style={{ cursor: 'grab', touchAction: 'none' }}>
        <canvas ref={cv} style={{ position: 'absolute', left: '50%', top: '50%', width: W, height: H, transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom * 0.78})`, transformOrigin: 'center' }} />
      </div>
    </div>
  );
}
