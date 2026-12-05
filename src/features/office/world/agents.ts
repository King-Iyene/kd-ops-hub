// The AI executives as characters in the office: where they sit, how they walk about, how they look.
//
// Pure code (no canvas, no network) so it can be tested. Each person's browser runs the same small simulation from the agents' public presence
// (crew_agents: name, title, status, colour), so everybody sees them, and nothing about it costs a token. Walking is only animation: the
// agents' real work happens in their sessions. Only the owner can open one to talk (the page decides that; the database enforces it).
//
// What they do: they sit at their desk facing the screen and type. Every so often one stands up, walks round the wing or goes to the lounge
// for a coffee, then comes back and sits down again. An agent that is working or thinking stays in its chair.

import type { AvatarStyle } from './types';
import { advance, facing, findPath, nearestOpenTile, reachable } from './world';
import { defaultAvatar } from './render';
import { ACTIVITY_SPOTS, BOARDROOM, BREAK_SPOTS, CFO_POST, DESK_SLOTS, SEAT_PLAN, WING, type ActivitySpot } from './wing';
import { breakWeights, dueMeal, isCoffeeRush, isNight, pickBreak, propFor, type OfficeClock, type Prop } from './routine';

export { BOARDROOM, BREAK_SPOTS, CFO_POST, DESK_SLOTS, WING } from './wing';

/** The CFO stands at his post in the boardroom instead of sitting at a desk. */
export const standsAtPost = (_slug: string): boolean => false;   // the Chief of Staff has his own office and desk now

export type AgentStatus = 'offline' | 'idle' | 'working' | 'thinking' | 'waiting_approval' | 'walking' | 'meeting';
export interface AgentInfo { id: string; slug: string; name: string; title: string; color: string; status: AgentStatus; department?: string; activity?: string }

/** The slot of an agent is its place in the list sorted by department then name (stable for everyone). */
export function sortAgents<T extends { department?: string; name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.department ?? '').localeCompare(b.department ?? '') || a.name.localeCompare(b.name));
}

/** Which desk each agent sits at: the planned seat of its job (SEAT_PLAN) when it has one and the seat is free, otherwise the first free seat. */
export function assignSeats(agents: { id: string; slug: string }[]): Map<string, number> {
  const out = new Map<string, number>();
  const taken = new Set<number>();
  for (const a of agents) {
    const want = SEAT_PLAN[a.slug];
    if (want !== undefined && want >= 0 && want < DESK_SLOTS.length && !taken.has(want)) { out.set(a.id, want); taken.add(want); }
  }
  let next = 0;
  for (const a of agents) {
    if (out.has(a.id)) continue;
    while (taken.has(next) && next < DESK_SLOTS.length) next++;
    out.set(a.id, next);
    taken.add(next);
  }
  return out;
}

/** Where an agent sits: the middle of its chair, which is just below the desk. */
export function deskStand(slot: number): { x: number; y: number } {
  const d = DESK_SLOTS[slot % DESK_SLOTS.length];
  return { x: d.x + 1.5, y: d.y + 1.5 };
}

const walkable = new WeakMap<boolean[][], boolean[][]>();
/**
 * The floor plan as the executives walk it: the same, except that their own chairs are open (a chair blocks everyone else, but its owner
 * can get up from it and sit down in it). Worked out once per floor plan.
 */
export function deskWalkable(solid: boolean[][]): boolean[][] {
  let w = walkable.get(solid);
  if (!w) {
    w = solid.map((row) => row.slice());
    for (const d of DESK_SLOTS) if (w[d.y + 1]) w[d.y + 1][d.x + 1] = false;
    for (const sp of ACTIVITY_SPOTS) if (sp.sit && w[Math.floor(sp.y)]) w[Math.floor(sp.y)][Math.floor(sp.x)] = false;   // a seat they may walk onto
    walkable.set(solid, w);
  }
  return w;
}

const placeCache = new WeakMap<boolean[][], { x: number; y: number }[]>();
/**
 * Places an executive can walk out to, so the wing does not look crowded: every third open tile of the building and the gardens it can
 * reach from its chair (not too far), spread out. Worked out once per floor plan.
 */
export function placesToVisit(solid: boolean[][], from: { x: number; y: number }): { x: number; y: number }[] {
  let out = placeCache.get(solid);
  if (!out) {
    out = [];
    const reach = reachable(solid, from.x, from.y);
    for (let y = 2; y < solid.length - 1; y += 3) {
      for (let x = 2; x < (solid[0]?.length ?? 0) - 1; x += 3) {
        if (solid[y][x] === false && reach.has(x + ',' + y) && Math.hypot(x - from.x, y - from.y) < 48) out.push({ x: x + 0.5, y: y + 0.5 });
      }
    }
    placeCache.set(solid, out);
  }
  return out;
}

/** Only the first name goes on the tag. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/**
 * Standing places round the boardroom table, nearest the table first: open tiles of the boardroom, taken one at a time so that two people
 * never share one. Works from the real floor plan, so whatever furniture is in the room is respected. Fewer open tiles than people: the
 * extra people share the last places.
 */
export function meetingSpots(solid: boolean[][], n: number): { x: number; y: number }[] {
  const cx = (BOARDROOM.x0 + BOARDROOM.x1) / 2 + 0.5, cy = (BOARDROOM.y0 + BOARDROOM.y1) / 2 + 0.5;
  const open: { x: number; y: number }[] = [];
  for (let y = BOARDROOM.y0; y <= BOARDROOM.y1; y++) for (let x = BOARDROOM.x0; x <= BOARDROOM.x1; x++) if (solid[y]?.[x] === false) open.push({ x: x + 0.5, y: y + 0.5 });
  open.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy) || a.x - b.x || a.y - b.y);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < Math.max(n, 1); i++) out.push(open[Math.min(i, open.length - 1)] ?? { x: cx, y: cy });
  return out;
}

const GENDER: Record<string, 'female' | 'male'> = {
  cfo: 'male', finance_head: 'male', controller: 'male', treasury: 'female', payroll: 'female', revenue: 'male', fpa: 'female',
  ops_head: 'male', tasks_head: 'male', people_head: 'female', compliance_head: 'female', product_head: 'female', marketing_head: 'female', engineering_head: 'male', ndi_head: 'female',
};

/** Man or woman, where we know (for a new hire without a look of their own it is left open). */
export function agentGender(slug: string): 'female' | 'male' | undefined { return GENDER[slug.replace(/_\d+$/, '')]; }

type Look = Partial<AvatarStyle>;
const SUIT_SHOES = { shoes: 1, shoeColor: '#111827' };
/**
 * Everyone has their own look: a different face, hair, build of outfit and colours, dressed for work. A fixed table, so everybody sees
 * the same person at the same desk. (An agent that is not in the table gets a look made from its name.)
 */
const LOOKS: Record<string, Look> = {
  cfo: { skin: '#5b3a29', hair: '#0b0b0b', hairStyle: 0, beard: 1, outfit: 2, jacket: 1, jacketColor: '#0a0a10', inner: '#ffffff', tie: 1, tieColor: '#d4af37', glasses: 1, pants: '#0a0a10', shoes: 1, shoeColor: '#000000' },
  finance_head: { skin: '#e0ac69', hair: '#6b4423', hairStyle: 0, beard: 0, outfit: 2, jacket: 1, jacketColor: '#374151', inner: '#e0f2fe', tie: 1, tieColor: '#0e7490', glasses: 0, pants: '#1f2937', ...SUIT_SHOES },
  controller: { skin: '#c68642', hair: '#6b7280', hairStyle: 3, beard: 3, outfit: 2, jacket: 4, jacketColor: '#78350f', inner: '#f1f5f9', tie: 2, tieColor: '#7f1d1d', glasses: 1, pants: '#292524', ...SUIT_SHOES },
  treasury: { skin: '#8d5524', hair: '#111827', hairStyle: 8, beard: 0, outfit: 2, jacket: 1, jacketColor: '#7f1d1d', inner: '#fafaf9', tie: 0, glasses: 0, extra: 2, pants: '#1c1917', ...SUIT_SHOES },
  payroll: { skin: '#f1c27d', hair: '#92400e', hairStyle: 2, beard: 0, outfit: 4, shirt: '#be185d', jacket: 0, glasses: 1, pants: '#1f2937', ...SUIT_SHOES },
  revenue: { skin: '#7a4a2f', hair: '#111827', hairStyle: 5, beard: 1, outfit: 2, jacket: 1, jacketColor: '#1e3a8a', inner: '#f8fafc', tie: 1, tieColor: '#ca8a04', glasses: 0, pants: '#0f172a', ...SUIT_SHOES },
  fpa: { skin: '#ffdbac', hair: '#d6b370', hairStyle: 1, beard: 0, outfit: 4, shirt: '#e2e8f0', jacket: 1, jacketColor: '#0f766e', inner: '#f8fafc', tie: 0, glasses: 1, pants: '#134e4a', ...SUIT_SHOES },
  ops_head: { skin: '#a0693f', hair: '#1f2937', hairStyle: 0, beard: 2, outfit: 2, jacket: 1, jacketColor: '#334155', inner: '#f1f5f9', tie: 1, tieColor: '#15803d', glasses: 0, pants: '#1e293b', shoes: 2, shoeColor: '#44403c' },
  tasks_head: { skin: '#e0ac69', hair: '#7c2d12', hairStyle: 4, beard: 0, outfit: 0, shirt: '#1d4ed8', jacket: 3, jacketColor: '#111827', tie: 0, glasses: 1, extra: 1, pants: '#334155', shoes: 0, shoeColor: '#f8fafc' },
  people_head: { skin: '#8d5524', hair: '#0b0b0b', hairStyle: 7, beard: 0, outfit: 3, shirt: '#7c3aed', jacket: 0, tie: 0, glasses: 0, extra: 2, pants: '#1f2937', ...SUIT_SHOES },
  compliance_head: { skin: '#e0ac69', hair: '#9ca3af', hairStyle: 8, beard: 0, outfit: 2, jacket: 1, jacketColor: '#111827', inner: '#e5e7eb', tie: 3, tieColor: '#b91c1c', glasses: 1, pants: '#111827', ...SUIT_SHOES },
  product_head: { skin: '#c68642', hair: '#0b0b0b', hairStyle: 6, beard: 0, outfit: 6, shirt: '#ea580c', jacket: 0, tie: 0, glasses: 0, extra: 2, pants: '#1c1917', ...SUIT_SHOES },
  marketing_head: { skin: '#f1c27d', hair: '#9a3412', hairStyle: 1, beard: 0, outfit: 3, shirt: '#db2777', jacket: 1, jacketColor: '#f8fafc', inner: '#fdf2f8', tie: 0, glasses: 0, pants: '#9d174d', ...SUIT_SHOES },
  engineering_head: { skin: '#ffdbac', hair: '#92400e', hairStyle: 4, beard: 3, outfit: 1, shirt: '#0891b2', jacket: 3, jacketColor: '#0b132b', tie: 0, glasses: 1, extra: 1, pants: '#1e293b', shoes: 0, shoeColor: '#e2e8f0' },
  ndi_head: { skin: '#7a4a2f', hair: '#1c1917', hairStyle: 10, beard: 0, outfit: 5, shirt: '#047857', jacket: 0, tie: 0, glasses: 0, extra: 2, pants: '#064e3b', ...SUIT_SHOES },
};

/** A professional look, the same for everyone who sees it: a hand-made look for each executive, or one made from the name for a new hire. */
const avatarCache = new Map<string, AvatarStyle>();
export function agentAvatar(a: Pick<AgentInfo, 'slug' | 'color'>): AvatarStyle {
  // the same object every frame (it is looked up 60 times a second, and the drawing code caches by it)
  const k = a.slug + '|' + a.color;
  let v = avatarCache.get(k);
  if (!v) { v = makeAvatar(a); avatarCache.set(k, v); }
  return v;
}
function makeAvatar(a: Pick<AgentInfo, 'slug' | 'color'>): AvatarStyle {
  const base = defaultAvatar('agent:' + a.slug, agentGender(a.slug));
  const look = LOOKS[a.slug];
  if (look) return { ...base, accessory: 0, hat: 0, costume: 0, aid: 0, bottom: 0, ...look };
  const head = a.slug === 'cfo' || a.slug.endsWith('_head');
  return { ...base, shirt: /^#[0-9a-fA-F]{6}$/.test(a.color) ? a.color : base.shirt, outfit: head ? 2 : base.outfit, jacket: head ? 1 : 0, accessory: 0, hat: 0, costume: 0, aid: 0, beard: agentGender(a.slug) === 'male' ? base.beard : 0 };
}

/** The colour of the status dot beside the name. */
export function statusDot(status: AgentStatus): string {
  switch (status) {
    case 'working': return '#3b82f6';
    case 'thinking': return '#38bdf8';
    case 'waiting_approval': return '#f59e0b';
    case 'walking': return '#0ea5e9';
    case 'meeting': return '#60a5fa';
    case 'idle': return '#22c55e';
    default: return '#9ca3af';
  }
}

export type AgentMode = 'desk' | 'wander' | 'owner' | 'meeting';

/** How long an agent sits after coming back, and between checks while idle (seconds): short enough that the wing is alive. */
export const SIT_SECONDS = { min: 120, spread: 180 };
export const IDLE_CHECK_SECONDS = { min: 40, spread: 80 };
/** How many may be away from their desks at once for a stroll or a break. A purposeful trip (to the owner or a colleague) ignores the limit. */
export const MAX_AWAY = 3;
/** The chance, at each check, that someone who prefers the chair gets up anyway. Nobody stays at their desk all day: everyone has a coffee, uses the toilet, rests on the sofa. */
export const HOMEBODY_GETS_UP = 0.3;

/** Where agents stand round a target (the owner or a colleague): a ring about 2 tiles out, at least 1.5 tiles between any two, at most 3 near the owner, the rest wait about 4 tiles out. */
export const SLOT_RING = 2;
export const SLOT_QUEUE = 4;
export const SLOT_GAP = 1.5;
export const MAX_NEAR_OWNER = 3;
/** They say their piece and leave: 60 to 90 s after arriving at the owner. The same items do not bring them back for 15 minutes; a new item does. */
export const STAY_SECONDS = { min: 60, spread: 30 };
export const REVISIT_SECONDS = 900;

export function idSeed(id: string): number {
  let h = 5;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

/** A free spot on a ring round `target`: open floor, not the target's own tile, and 1.5 tiles from everyone in `occupied`. Each agent starts at its own angle, so they spread out. */
export function pickSlot(solid: boolean[][], target: { x: number; y: number }, occupied: { x: number; y: number }[], radius: number, seed: number): { x: number; y: number } | null {
  for (let k = 0; k < 12; k++) {
    const ang = ((seed % 12) + k) * (Math.PI / 6);
    const t = nearestOpenTile(solid, target.x + Math.cos(ang) * radius, target.y + Math.sin(ang) * radius, [target], 1);
    if (!t || Math.hypot(t.x - target.x, t.y - target.y) < 1.2) continue;
    if (occupied.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < SLOT_GAP)) continue;
    return t;
  }
  return null;
}

/** Should this agent go to the owner now? It has something for him, and it is either a new item or the 15 minutes since its last visit are over. */
export function wantsOwnerNow(intent: { wantsOwner: boolean; itemIds?: string[] } | undefined, visited: { ids: string[]; until: number } | undefined, now: number): boolean {
  if (!intent?.wantsOwner) return false;
  if (!visited || now >= visited.until) return true;
  return (intent.itemIds ?? []).some((id) => !visited.ids.includes(id));
}
export interface AgentSim {
  id: string;
  x: number; y: number; vx: number; vy: number;
  dir: 0 | 1 | 2 | 3;
  moving: boolean;
  /** sitting in its chair, facing the desk, typing */
  seated: boolean;
  mode: AgentMode;
  home: { x: number; y: number };
  route: { x: number; y: number }[];
  thinkAt: number;
  stuck: number;
  /** what it is doing at a spot in the rooms (a coffee, the toilet, a rest on the sofa): which way it faces and whether it sits there */
  act?: Pick<ActivitySpot, 'kind' | 'face' | 'sit'> | { kind: 'stretch' | 'sleep'; face: 0 | 1 | 2 | 3; sit: boolean };
  /** current speed in tiles per second: it speeds up from a standstill and slows down before it stops */
  speed: number;
  /** how far it has walked, in strides: drives the walk cycle so the feet never slide */
  gait: number;
  /** the meal it last ate (a key that changes every day and every meal), so it eats each meal once */
  ate?: string;
  /** on a trip outside (the gardens, the building): rain sends it back in */
  outing?: boolean;
  /** what it is holding at the moment (a cup, a plate), and the colleague it is chatting with */
  prop?: Prop;
  talkWith?: string;
  /** has no desk: stands at its post (the CFO) */
  stands?: boolean;
  /** the colleague it last walked over to, and for which message: one trip per message */
  trip?: { key: string; to: string };
  /** the spot it is standing at or walking to beside its target */
  dest?: { x: number; y: number };
  /** when it got to the owner, and how long it stays */
  arrivedAt?: number;
  stayFor?: number;
  /** the items of its last visit to the owner, and when it may come back for them */
  visited?: { ids: string[]; until: number };
}

const SPEED = 2.2; // tiles per second: unhurried
/** How fast they pick up speed and brake (tiles per second, per second), the slowest they creep while braking, and how many walk-cycle radians one tile of walking is. */
export const ACCEL = 6.5;
export const DECEL = 8;
const MIN_SPEED = 0.45;
export const GAIT_PER_TILE = 3.4;
/** Closer than this, with someone ahead on the path, an agent eases off and steps aside. */
export const AHEAD_R = 1.25;

export function initAgentSim(id: string, home: { x: number; y: number }, now = 0): AgentSim {
  // they start in their chairs; the first one gets up after a while, the others at different times
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return { id, x: home.x, y: home.y, vx: 0, vy: 0, speed: 0, gait: 0, dir: 3, moving: false, seated: true, mode: 'desk', home, route: [], thinkAt: now + 150 + (h % 500), stuck: 0 };
}

export interface AgentCtx {
  solid: boolean[][];
  /** where the owner's character is, when the viewer is the owner (so agents who want him walk up to him) */
  owner: { x: number; y: number } | null;
  meetingSpot: { x: number; y: number };
  rand: () => number;
  /** where an executive may walk out to now and then (see placesToVisit); none: it stays in the wing and the lounge */
  places?: { x: number; y: number }[];
  /** the other executives and where they are now (so one can walk over to a colleague for a chat) */
  others?: { id: string; x: number; y: number; dest?: { x: number; y: number }; /** standing still (not walking) */ still?: boolean }[];
  /** the office's clock (meals, coffee breaks, night); without it the day has no rhythm */
  clock?: OfficeClock;
  /** it is raining: nobody goes out, they watch it from the window */
  raining?: boolean;
  /** how many executives are away from their desks right now (so that never more than two are up at once) */
  away?: number;
  /** why each agent has a reason to walk (see world/intents.ts): to the owner, or over to a colleague */
  intents?: Record<string, { wantsOwner: boolean; itemIds?: string[]; title?: string; visit?: { to: string; key: string } }>;
  /** where the huddle bell stands, and (for the agent who rings it, while the huddle is due) today's huddle key */
  bell?: { x: number; y: number };
  huddle?: { key: string };
}

/** What an agent is doing, from its public status: the same rule for everybody. Working or thinking means staying in the chair. */
export function modeFor(status: AgentStatus, ownerHere: boolean, wantsOwner = false): AgentMode {
  if (status === 'meeting') return 'meeting';
  // something waits for the owner (a decision, a question, an update): walk up to him while he is in the office
  if (wantsOwner && ownerHere) return 'owner';
  if ((status === 'walking' || status === 'waiting_approval') && ownerHere) return 'owner';
  if (status === 'working' || status === 'thinking' || status === 'waiting_approval') return 'desk';
  return 'wander'; // idle, walking, or not in a session right now: sits, and now and then gets up
}

/** Tell the others in this frame where I am heading, so two agents deciding in the same frame do not pick the same spot. */
function publishDest(a: AgentSim, ctx: AgentCtx): void {
  const me = ctx.others?.find((o) => o.id === a.id);
  if (me) me.dest = a.dest;
}

function setRoute(a: AgentSim, ctx: AgentCtx, tx: number, ty: number): void {
  a.route = findPath(ctx.solid, a.x, a.y, tx, ty) ?? [];
  a.stuck = 0;
  a.act = undefined;
  if (a.route.length > 0) a.seated = false;   // it gets up from wherever it was sitting
}

/** How many seconds the current route takes to walk. */
function routeSeconds(a: AgentSim): number {
  let d = 0, px = a.x, py = a.y;
  for (const w of a.route) { d += Math.hypot(w.x - px, w.y - py); px = w.x; py = w.y; }
  return d / SPEED;
}

function onWingFloor(x: number, y: number): boolean {
  return x >= WING.x0 && x <= WING.x1 + 1 && y >= WING.y0 && y <= WING.y1 + 1;
}

/** Advance one agent by dt seconds. `now` is seconds; `status` is its public status. */
export function stepAgent(a: AgentSim, dt: number, now: number, status: AgentStatus, ctx: AgentCtx): void {
  const intent = ctx.intents?.[a.id];
  const mode = modeFor(status, ctx.owner !== null, wantsOwnerNow(intent, a.visited, now));
  if (mode !== a.mode) {
    a.mode = mode;
    a.route = [];
    a.thinkAt = now;
    a.arrivedAt = undefined; a.stayFor = undefined; a.dest = undefined;
  }

  // rain: whoever is out on a trip outside turns round and goes back in at once
  if (a.mode === 'wander' && ctx.raining && a.outing) {
    a.outing = false; a.dest = undefined;
    setRoute(a, ctx, a.home.x, a.home.y);
    a.thinkAt = now + routeSeconds(a) + SIT_SECONDS.min + ctx.rand() * SIT_SECONDS.spread;
  }

  // follow the route
  if (a.route.length > 0) {
    const wp = a.route[0];
    const dx = wp.x - a.x, dy = wp.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.18) {
      a.route.shift();
    } else {
      const ux = dx / dist, uy = dy / dist;
      // brake over the last stretch of the route instead of stopping dead
      let target = SPEED;
      const stopDist = (a.speed * a.speed) / (2 * DECEL) + 0.05;
      let left = dist;
      for (let i = 1; i < a.route.length && left <= stopDist; i++) left += Math.hypot(a.route[i].x - a.route[i - 1].x, a.route[i].y - a.route[i - 1].y);
      if (left <= stopDist) target = Math.max(MIN_SPEED, Math.sqrt(2 * DECEL * Math.max(0, left - 0.05)));
      // polite: when someone is ahead on the path, ease off and step to the right (head-on, both go right and pass); never through them or the furniture (advance() keeps out of solid tiles)
      let sx = 0, sy = 0, ease = 1;
      const others = ctx.others;
      if (others) {
        for (let i = 0; i < others.length; i++) {
          const o = others[i];
          if (o.id === a.id) continue;
          const rx = o.x - a.x, ry = o.y - a.y;
          const d2 = rx * rx + ry * ry;
          if (d2 > AHEAD_R * AHEAD_R || d2 < 1e-6) continue;
          const d = Math.sqrt(d2);
          if ((rx * ux + ry * uy) / d < 0.3) continue;   // behind or beside: no need
          const side = rx * -uy + ry * ux > 0.25 ? -1 : 1;   // they are to my right: go left, otherwise right
          const push = (AHEAD_R - d) / AHEAD_R;
          sx += -uy * side * push; sy += ux * side * push;
          ease = Math.min(ease, d < 0.8 ? 0.4 : 0.75);
        }
      }
      target *= ease;
      a.speed = a.speed < target ? Math.min(target, a.speed + ACCEL * dt) : Math.max(target, a.speed - DECEL * dt);
      const lat = Math.hypot(sx, sy);
      const k = lat > 1 ? 1 / lat : 1;
      const vx = ux * a.speed + sx * k * 1.6, vy = uy * a.speed + sy * k * 1.6;
      const next = advance(ctx.solid, a.x, a.y, vx, vy, dt);
      const moved = Math.hypot(next.x - a.x, next.y - a.y);
      a.stuck = a.speed > 0.3 && moved < a.speed * dt * 0.2 ? a.stuck + dt : 0;
      a.x = next.x; a.y = next.y;
      a.vx = vx; a.vy = vy;
      a.gait += moved * GAIT_PER_TILE;
      a.dir = facing(ux, uy, a.dir);
      a.moving = true;
      a.seated = false;
      a.prop = undefined; a.talkWith = undefined;
      if (a.stuck > 1.2) { a.route = []; a.stuck = 0; a.thinkAt = now + 0.5; }
      return;
    }
  }
  a.moving = false;
  a.vx = 0; a.vy = 0; a.speed = 0;

  // at its chair (and not off to a meeting or to the owner): sit down square on the chair, facing the desk
  const dHome = Math.hypot(a.home.x - a.x, a.home.y - a.y);
  if ((a.mode === 'desk' || a.mode === 'wander') && a.route.length === 0 && dHome < 0.35) {
    a.x = a.home.x; a.y = a.home.y;
    a.dir = a.stands ? 0 : 3;
    a.seated = !a.stands;
    a.outing = false;
  } else if (a.act && a.route.length === 0) {
    a.dir = a.act.face;
    a.seated = a.act.sit;
  } else {
    a.seated = false;
  }
  a.prop = a.act ? propFor(a.act.kind) : undefined;
  chat(a, ctx, dHome);
  if (now < a.thinkAt) return;

  // decide where to go next
  if (a.mode === 'meeting') {
    if (Math.hypot(ctx.meetingSpot.x - a.x, ctx.meetingSpot.y - a.y) > 0.5) setRoute(a, ctx, ctx.meetingSpot.x, ctx.meetingSpot.y);
    a.dir = 0;
    a.thinkAt = now + 1.5;
  } else if (a.mode === 'owner' && ctx.owner) {
    const own = ctx.owner;
    const dOwner = Math.hypot(own.x - a.x, own.y - a.y);
    const others = (ctx.others ?? []).filter((o) => o.id !== a.id);
    const occupied = others.flatMap((o) => (o.dest ? [o, o.dest] : [o]));
    const nearCount = others.filter((o) => Math.hypot(o.x - own.x, o.y - own.y) < 3.2 || (o.dest && Math.hypot(o.dest.x - own.x, o.dest.y - own.y) < 3.2)).length;
    const inRing = dOwner <= 3.2;
    // at most three stand near him; the rest wait further out and move up when a place frees
    const radius = inRing || nearCount < MAX_NEAR_OWNER ? SLOT_RING : SLOT_QUEUE;
    const keeps = a.dest && Math.hypot(a.x - a.dest.x, a.y - a.dest.y) < 0.9 && Math.abs(Math.hypot(a.dest.x - own.x, a.dest.y - own.y) - radius) < 1.3 && !occupied.some((o) => Math.hypot(o.x - a.dest!.x, o.y - a.dest!.y) < SLOT_GAP);
    if (!keeps) {
      const slot = pickSlot(ctx.solid, own, occupied, radius, idSeed(a.id));
      if (slot) { a.dest = slot; publishDest(a, ctx); setRoute(a, ctx, slot.x, slot.y); }
    } else {
      a.dir = facing(own.x - a.x, own.y - a.y, a.dir);
    }
    // they say their piece and leave
    if (inRing && a.route.length === 0) {
      a.arrivedAt ??= now;
      a.stayFor ??= STAY_SECONDS.min + ctx.rand() * STAY_SECONDS.spread;
      if (now - a.arrivedAt >= a.stayFor) {
        a.visited = { ids: intent?.itemIds ?? [], until: now + REVISIT_SECONDS };
        a.mode = 'wander'; a.route = []; a.arrivedAt = undefined; a.stayFor = undefined; a.dest = undefined; a.thinkAt = now;
        return;
      }
    }
    a.thinkAt = now + 2;
  } else if (a.mode === 'wander') {
    const night = ctx.clock ? isNight(ctx.clock) : false;
    const due = ctx.clock && !night ? dueMeal(a.id, ctx.clock) : null;
    if (a.act?.kind === 'sleep' && !night) a.act = undefined;   // morning: it wakes up
    if (night) {
      // night: nobody is at work; whoever is not busy dozes off, on the sofa when there is a free place, otherwise in the chair
      if (a.act?.kind === 'sleep') a.thinkAt = now + 20;
      else {
        const taken = (ctx.others ?? []).filter((o) => o.id !== a.id).flatMap((o) => (o.dest ? [o.dest] : [o]));
        const seats = ACTIVITY_SPOTS.filter((sp) => sp.kind === 'lounge' && !taken.some((o) => Math.hypot(o.x - sp.x, o.y - sp.y) < 0.9));
        const seat = seats.length ? seats[idSeed(a.id) % seats.length] : undefined;
        if (seat) {
          setRoute(a, ctx, seat.x, seat.y);
          a.act = { kind: 'sleep', face: seat.face, sit: true };
          a.dest = { x: seat.x, y: seat.y }; publishDest(a, ctx);
          a.thinkAt = now + routeSeconds(a) + 20;
        } else if (dHome >= 0.35) { a.dest = undefined; setRoute(a, ctx, a.home.x, a.home.y); a.thinkAt = now + routeSeconds(a) + 1; }
        else { a.act = { kind: 'sleep', face: 3, sit: true }; a.thinkAt = now + 20; }
      }
    } else if (dHome >= 0.35) {
      // been away long enough: back to the chair for a good sit
      a.dest = undefined;
      setRoute(a, ctx, a.home.x, a.home.y);
      a.thinkAt = now + routeSeconds(a) + SIT_SECONDS.min + ctx.rand() * SIT_SECONDS.spread;
    } else if (ctx.huddle && ctx.bell && a.trip?.key !== 'bell:' + ctx.huddle.key) {
      // huddle time: over to the bell to ring it (a purposeful trip: always allowed), then back to the chair
      const t = nearestOpenTile(ctx.solid, ctx.bell.x, ctx.bell.y, [], 3);
      a.trip = { key: 'bell:' + ctx.huddle.key, to: 'bell' };
      if (t) { setRoute(a, ctx, t.x, t.y); a.thinkAt = now + routeSeconds(a) + 8; } else a.thinkAt = now + 10;
    } else if (visitTarget(a, intent, ctx)) {
      // it wrote to a colleague a moment ago: over to them, a good chat, then back (always allowed, even when others are away)
      const pal = visitTarget(a, intent, ctx)!;
      const occupied = (ctx.others ?? []).filter((o) => o.id !== a.id).flatMap((o) => (o.dest ? [o, o.dest] : [o]));
      const t = pickSlot(ctx.solid, pal, occupied, SLOT_RING, idSeed(a.id)) ?? nearestOpenTile(ctx.solid, pal.x + 0.9, pal.y + 0.9, [{ x: pal.x, y: pal.y }], 3);
      a.dest = t ?? undefined;
      publishDest(a, ctx);
      a.trip = { key: intent!.visit!.key, to: pal.id };
      if (t) { setRoute(a, ctx, t.x, t.y); a.thinkAt = now + routeSeconds(a) + 15 + ctx.rand() * 20; } else a.thinkAt = now + 10;
    } else if (due && a.ate !== due.key && (ctx.away ?? 0) < MAX_AWAY) {
      // meal time (breakfast, lunch, the afternoon snack): to a seat at the kitchen table with a plate, or, when both stools are taken, a bite at its own desk. Once per meal per day.
      a.ate = due.key;
      const [lo, hi] = due.meal.eat;
      const dur = lo + ctx.rand() * (hi - lo);
      const taken = (ctx.others ?? []).filter((o) => o.id !== a.id).flatMap((o) => (o.dest ? [o.dest] : [o]));
      const seats = ACTIVITY_SPOTS.filter((sp) => sp.kind === 'eat' && !taken.some((o) => Math.hypot(o.x - sp.x, o.y - sp.y) < 0.9));
      const spot = seats.length ? seats[idSeed(a.id) % seats.length] : undefined;
      if (spot) {
        setRoute(a, ctx, spot.x, spot.y);
        a.act = { kind: 'eat', face: spot.face, sit: spot.sit };
        a.dest = { x: spot.x, y: spot.y }; publishDest(a, ctx);
        a.thinkAt = now + routeSeconds(a) + dur;
      } else {
        a.act = { kind: 'eat', face: 3, sit: true };
        a.thinkAt = now + dur;
      }
    } else if (!(isRestless(a.id) || ctx.rand() < HOMEBODY_GETS_UP) || (ctx.away ?? 0) >= MAX_AWAY) {
      // most of the time they stay in the chair (the calm ones get up less often, but everybody does: coffee, the toilet, the sofa); and no more than MAX_AWAY are away from their desks at once
      a.thinkAt = now + IDLE_CHECK_SECONDS.min + ctx.rand() * IDLE_CHECK_SECONDS.spread;
    } else if (ctx.rand() < (ctx.raining || (ctx.clock && isCoffeeRush(ctx.clock)) ? 0.85 : 0.55)) {
      // something to do in the rooms: coffee or a drink of water, the toilet, a sit on the sofa, a look out of the window (more in the rain). It walks there, sits or stands as the spot asks, stays a while, then goes back to its chair.
      // At the coffee rush it looks for company: the free place nearest to someone already there, so small groups form and chat.
      const taken = (ctx.others ?? []).filter((o) => o.id !== a.id).flatMap((o) => (o.dest ? [o.dest] : [o]));
      const free = ACTIVITY_SPOTS.filter((sp) => sp.kind !== 'eat' && !taken.some((o) => Math.hypot(o.x - sp.x, o.y - sp.y) < 0.9));
      const kind = pickBreak(ctx.rand(), breakWeights(ctx.clock, !!ctx.raining));
      let pool = free.filter((sp) => sp.kind === kind);
      if (!pool.length) pool = free;
      let spot: ActivitySpot | undefined;
      if (ctx.clock && isCoffeeRush(ctx.clock) && taken.length > 0 && (kind === 'coffee' || kind === 'cooler')) {
        let best = Infinity;
        for (const sp of pool) { let d = Infinity; for (const o of taken) d = Math.min(d, Math.hypot(o.x - sp.x, o.y - sp.y)); if (d < best) { best = d; spot = sp; } }
      } else spot = pool[Math.floor(ctx.rand() * pool.length) % Math.max(1, pool.length)];
      if (spot) {
        setRoute(a, ctx, spot.x, spot.y);
        a.act = { kind: spot.kind, face: spot.face, sit: spot.sit };
        a.dest = { x: spot.x, y: spot.y };
        publishDest(a, ctx);
        a.thinkAt = now + routeSeconds(a) + spot.seconds[0] + ctx.rand() * (spot.seconds[1] - spot.seconds[0]);
      } else a.thinkAt = now + 20;
    } else if (!ctx.raining && ctx.places && ctx.places.length > 0 && ctx.rand() < 0.4) {
      // out of the wing: a walk to somewhere else in the building or the gardens, a pause there, then back to the chair (never in the rain)
      const spot = ctx.places[Math.floor(ctx.rand() * ctx.places.length) % ctx.places.length];
      setRoute(a, ctx, spot.x, spot.y);
      a.outing = true;
      a.thinkAt = now + routeSeconds(a) + 10 + ctx.rand() * 25;
    } else if (ctx.rand() < 0.5 && (ctx.others ?? []).some((o) => o.id !== a.id)) {
      // a chat: over to a colleague, wherever they are, and a few minutes of talking
      const pals = (ctx.others ?? []).filter((o) => o.id !== a.id);
      const pal = pals[Math.floor(ctx.rand() * pals.length) % pals.length];
      const t = nearestOpenTile(ctx.solid, pal.x + 0.9, pal.y + 0.9, [{ x: pal.x, y: pal.y }], 3);
      if (t) { setRoute(a, ctx, t.x, t.y); a.thinkAt = now + routeSeconds(a) + 8 + ctx.rand() * 14; } else a.thinkAt = now + 10;
    } else {
      // stretch the legs: a walk to somewhere on the wing floor
      const t = nearestOpenTile(ctx.solid, WING.x0 + ctx.rand() * (WING.x1 - WING.x0), WING.y0 + ctx.rand() * (WING.y1 - WING.y0), [], 3);
      if (t && onWingFloor(t.x, t.y)) { setRoute(a, ctx, t.x, t.y); a.act = { kind: 'stretch', face: 0, sit: false }; a.thinkAt = now + routeSeconds(a) + 3 + ctx.rand() * 6; } else a.thinkAt = now + 10;
    }
  } else {
    // desk: be in the chair
    if (dHome >= 0.35) setRoute(a, ctx, a.home.x, a.home.y);
    a.thinkAt = now + 3;
  }
}

/**
 * Chatting: an agent standing about (at the coffee machine, the water cooler, a window, or beside a colleague it came to see) with another who is standing still close by turns to
 * them and talks. Two or three people at the same place make a little group. Sitting, sleeping, the toilet and a stretch are left alone.
 */
function chat(a: AgentSim, ctx: AgentCtx, dHome: number): void {
  a.talkWith = undefined;
  if (a.mode !== 'wander' || a.moving || a.route.length > 0 || dHome < 0.35 || !ctx.others) return;
  const k = a.act?.kind;
  if (k === 'sleep' || k === 'toilet' || k === 'stretch' || k === 'lounge') return;
  if (a.act?.sit && k !== 'eat') return;
  let best = 2.6, who: { id: string; x: number; y: number } | undefined;
  for (let i = 0; i < ctx.others.length; i++) {
    const o = ctx.others[i];
    if (o.id === a.id || o.still === false) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d < best && d > 0.2) { best = d; who = o; }
  }
  if (!who) return;
  a.talkWith = who.id;
  if (!a.act?.sit) a.dir = facing(who.x - a.x, who.y - a.y, a.dir);
}

/** The colleague this agent should walk over to now: it wrote to them recently (an intent), that message has not had its trip yet, and they are in the office. */
export function visitTarget(a: Pick<AgentSim, 'id' | 'trip'>, intent: { visit?: { to: string; key: string } } | undefined, ctx: Pick<AgentCtx, 'others'>): { id: string; x: number; y: number } | undefined {
  const v = intent?.visit;
  if (!v || a.trip?.key === v.key || v.to === a.id) return undefined;
  return (ctx.others ?? []).find((o) => o.id === v.to);
}

/** About three in four of the team are the kind who get up to walk about (the rest stay at their desks all day): a fixed trait of each person, so two are usually up at once. */
export function isRestless(id: string): boolean {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return h % 100 < 75;
}
