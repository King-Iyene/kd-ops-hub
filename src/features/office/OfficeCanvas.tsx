import { WING_COLOR, WING_LABEL, type WingState } from './world/wingGlow';
import { drawRoomGlow } from './world/wingFx';
import { SUITE_ROOMS } from './world/wing';
import { houseRoofs, insideRoof } from './world/buildings';
import { houseArt } from './world/houseArt';
import { WING } from './world/wing';
import { setAgentReporting } from './world/reporting';
import { useEffect, useRef } from 'react';
import type { AvatarStyle, Item, ItemType, MapDef, Zone } from './world/types';
import { AID_SPEED } from './world/avatarAids';
import { collides, INTERACTIVE, SEAT_TYPES, seatAt, itemCells, ITEM_DEFS, RIDE_SPEED, isRoom, itemSize, nearestInteractive, WALK_SPEED, advance, buildSolid, extrapolate, facing, findPath, lineClear, smoothRoute, tilesOfPeople, nearestOpenTile, reachable, inputVelocity, zoneAt } from './world/world';
import { TILE, defaultAvatar, depth, drawBall, drawFloor, drawItems, officePets, drawLighting, drawPerson, drawRoofRoom, drawVignette, drawWallSlab, drawWalls, drawZoneLabels, type DrawPerson } from './world/render';
import type { PeerMotion, Who } from './useOffice';
import { peerVisible, type Motion } from './world/netSync';
import { dotColor } from './status';
import { createHud, HUD_SHOW_MS, perf, smoothNow } from './world/perfStats';
import { stackTags } from './world/nameTags';
import { drawGroundWeather, drawSky } from './world/skyfx';
import { lightning, rainFor, seasonFor, skyState, type SeasonMode, type TimeMode } from './world/sky';
import { zoneParts } from './world/clock';
import type { OfficeClock } from './world/routine';
import { ambient, soundLevel } from './ambient';
import { drawSciFiGlow, seatPods } from './world/scifi';
import type { AgentIntent } from './world/intents';
import { BELL, HUDDLE, huddleDue } from './world/huddle';
import { CFO_POST, standsAtPost, agentAvatar, agentGender, deskStand, deskWalkable, firstName, placesToVisit, initAgentSim, meetingSpots, sortAgents, assignSeats, statusDot, stepAgent, type AgentInfo, type AgentSim } from './world/agents';
import { applyPetCmd, applyPetSnap, goHome, initPet, petBus, stableAuthority, type AuthorityState, petCmdFor, petRegistry, petSnap, playTick, stepPet, type PetCmd, type PetSnap, type PetState } from './world/pets';

import { figureImage } from './agentArt';
import { sheetFor } from './world/figures';
import type { EditTool } from './EditorPanel';
export type { EditTool };

interface Props {
  map: MapDef;
  /** the AI executives, shown at their desks in the Executive Wing and walking about (everybody sees them) */
  agents?: AgentInfo[];
  /** the viewer is the owner: agents who want him walk up to his character */
  isOwner?: boolean;
  /** why executives walk (owner only): who has something for him, and who is off to talk to a colleague */
  agentIntents?: Record<string, AgentIntent>;
  /** the head of people has rung the huddle bell (once a day): play the sound and tell everyone */
  onHuddle?: () => void;
  /** when set, each frame writes where every agent stands on screen (canvas pixels) for the label overlay; leave unset and nothing is computed */
  spotsRef?: React.MutableRefObject<{ id: string; x: number; y: number }[]>;
  /** the glow over the agents' wing, the same for everyone */
  wingState?: WingState | null;
  /** an agent's character was clicked */
  onAgentClick?: (id: string) => void;
  /** the office being shown (people announced in a different office are hidden) */
  spaceId: string | null;
  items: Item[];
  me: { id: string; uid: string; name: string; avatar: AvatarStyle };
  /** testing only: draw other windows of my own account too */
  showOwnTabs: boolean;
  roster: Who[];
  peers: React.MutableRefObject<Map<string, PeerMotion>>;
  /** send a pet message to everyone in the office, and the messages that arrived from them */
  sendPet: (payload: unknown) => void;
  petInbox: React.MutableRefObject<unknown[]>;
  /** live cameras by person id, drawn as bubbles above their heads */
  bubbles: React.MutableRefObject<Map<string, HTMLVideoElement>>;
  /** ids of people talking now ('' is me) */
  speaking: React.MutableRefObject<Set<string>>;
  update: (m: Motion, dir: 0 | 1 | 2 | 3, now: number) => void;
  onZone: (zone: Zone | null) => void;
  /** may I walk into this meeting room? (false while it is locked and nobody has let me in) */
  canEnter: (roomId: string) => boolean;
  /** I walked into a locked door */
  onBlocked: (zone: Zone) => void;
  /** "go to" a spot: walk there (a new key means a new request) */
  jump: { key: number; x: number; y: number } | null;
  /** the person I am following (walk toward them automatically), if any */
  follow: string | null;
  /** stop following once I have reached them ("go to" a person) */
  followOnce: boolean;
  onFollowEnd: () => void;
  /** a click (not a drag) on the map outside edit mode */
  onMapClick: (tile: { x: number; y: number }) => void;
  /** the pointer rests on an office or a seat (null when it leaves) */
  onHoverZone: (h: { zoneId: string; cx: number; cy: number } | null) => void;
  /** the map's canvas, so a recording can film it */
  canvasEl?: React.MutableRefObject<HTMLCanvasElement | null>;
  /** the pointer rests on someone (null when it leaves them) */
  onHoverPerson: (h: { personId: string; isMe: boolean; cx: number; cy: number; near: boolean } | null) => void;
  /** right-click: where, which tile, and the person under the pointer (if any) */
  onContext: (c: { cx: number; cy: number; wx: number; wy: number; personId: string | null; isMe: boolean }) => void;
  /** while editing, the rectangle that can be changed (an owner may only change their own office) */
  editArea: { x: number; y: number; w: number; h: number } | null;
  /** a counter: when it changes the view returns to my avatar */
  recenter: number;
  /** offices with notes or gifts waiting for me: how many, and the gift (shown as a little sticky note by the door) */
  noteDesks?: Record<string, { n: number; gift: string | null }>;
  /** size of the video bubbles over people (1 is normal) */
  bubbleScale: number;
  /** ambient sound (water, fire, footsteps) on or off */
  sound: boolean;
  /** the hour (auto follows Lagos time) and the season (auto follows the Nigerian calendar) */
  timeMode: TimeMode;
  seasonMode: SeasonMode;
  /** the thing you are standing next to that you can press F on (null when none) */
  onNear: (item: Item | null) => void;
  /** F pressed (or the thing clicked): open it */
  onInteract: (item: Item) => void;
  /** pinch to zoom: multiply the zoom by this */
  onZoomBy: (factor: number) => void;
  /** walk to a spot (a double click, or a tap on a phone) */
  onWalkTo: (x: number, y: number) => void;
  /** I am on a power bike, and getting on or off */
  riding: boolean;
  /** my own status, so my dot changes the moment I pick one */
  myStatus?: string;
  /** which kind of vehicle each vehicle item is, and the one I am on */
  vehicleKinds?: Record<string, 'bike' | 'kart'>;
  rideKind?: 'bike' | 'kart';
  /** pos is where you are when you get off, so the vehicle stays there */
  /** I started or stopped dancing */
  onDance?: (on: boolean) => void;
  /** ghost mode (G): fade and walk through things */
  onGhost?: (on: boolean) => void;
  onRide: (on: boolean, bikeId?: string, pos?: { x: number; y: number; dir: number }) => void;
  /** emoji reactions floating over people, by person id */
  emotes: React.MutableRefObject<Map<string, { e: string; until: number }>>;
  onPortal: (target: 'team' | 'mine') => void;
  dark: boolean;
  zoom: number;
  /** edit mode: walking is off and clicks place or remove furniture */
  editing: boolean;
  tool: EditTool;
  ghost: (tile: { x: number; y: number }) => { ok: boolean };
  /** furniture picked up with the Move tool (drawn following the pointer) */
  held?: { item: Item; dx: number; dy: number; copy?: boolean } | null;
  onTile: (tile: { x: number; y: number }) => void;
  /** edit mode: right-click (turns the piece being carried) */
  onSecondary?: () => void;
}

/** puffs of smoke left behind bikes (shared by every rider on screen) */
const smoke: { x: number; y: number; t: number; r: number; dust?: boolean }[] = [];
const smokeAt = new Map<string, number>();
/** a ring that spreads from the spot you clicked to walk to */
const ripples: { x: number; y: number; t: number }[] = [];

function typing(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

/** The world: draws the office and moves you with WASD or the arrow keys. All state lives in refs so the loop never re-renders React. */
/** The walking grid for a layout, remembered until the walls or furniture change (it was being rebuilt on every frame). */
let solidMemo: { map: MapDef; items: Item[]; solid: boolean[][] } | null = null;
function cachedSolid(map: MapDef, items: Item[]): boolean[][] {
  if (solidMemo && solidMemo.map === map && solidMemo.items === items) return solidMemo.solid;
  const solid = buildSolid(map, items);
  solidMemo = { map, items, solid };
  return solid;
}

/** when each following pet next makes a sound (ms) */
const petVoiceAt = new Map<string, number>();
/** the shared-pet bookkeeping of this window: when it started, when the pets' runner was last heard, when I last sent, and the newest state of each pet that arrived */
const petSync: { current: { since: number; heardAt: number; sentAt: number; targets: Map<string, PetSnap>; auth: AuthorityState } } = { current: { since: 0, heardAt: 0, sentAt: 0, targets: new Map(), auth: { cur: null, since: 0 } } };
/** each pet has its own voice: a steady pitch worked out from its id (big and deep, or small and high) */
const petPitch = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return 0.82 + (h % 1000) / 1000 * 0.42; };

export function OfficeCanvas(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const meRef = useRef({ x: props.map.spawn.x, y: props.map.spawn.y, dir: 0 as 0 | 1 | 2 | 3, vx: 0, vy: 0, sx: 0, sy: 0 });
  const keys = useRef(new Set<string>());
  const zoneId = useRef<string | null>('__none__');
  const portalCooldown = useRef(0);
  const lastJump = useRef(0);
  const zoomShown = useRef(props.zoom);
  const roofAlpha = useRef(new Map<string, number>());
  /** where the camera is looking: it glides after me instead of being glued to me, and jumps straight there after a teleport */
  const camFocus = useRef<{ x: number; y: number } | null>(null);
  /** the furniture sorted back to front, remembered until it changes */
  const sortCache = useRef<{ src: Item[]; rugs: Item[]; rest: Item[]; pets: Item[] } | null>(null);
  /** how far the view has been dragged away from following me, in pixels */
  const pan = useRef({ x: 0, y: 0 });
  const pulseAt = useRef(-1e9);
  // "find me": bring the view back to my avatar and show where it is
  useEffect(() => { pan.current = { x: 0, y: 0 }; if (props.recenter > 0) pulseAt.current = performance.now(); }, [props.recenter]);
  const drawFailed = useRef(false);
  const walkGoal = useRef<{ x: number; y: number } | null>(null);
  const route = useRef<{ x: number; y: number }[]>([]);
  const lastPlan = useRef(0);
  /** where I was when I last made headway on an automatic walk (so a long way round a wall is not mistaken for being stuck) */
  const autoStuck = useRef<{ t: number; x: number; y: number } | null>(null);
  const hover = useRef<{ x: number; y: number } | null>(null);
  const cam = useRef({ ox: 0, oy: 0, scale: 1 });
  /** true while the KD Ops desktop app has the Office on a hidden tab */
  const tabHidden = useRef(false);

  useEffect(() => {
    ambient.setEnabled(props.sound);
  }, [props.sound]);
  useEffect(() => () => ambient.stop(), []);
  // in the desktop app, the office's own sounds stop while the window is hidden in the tray (calls and alerts keep working)
  useEffect(() => {
    const desk = typeof window === 'undefined' ? undefined : (window as unknown as { kdDesktop?: { onVisible?: (cb: (v: boolean) => void) => () => void; onActive?: (cb: (v: boolean) => void) => () => void } }).kdDesktop;
    if (!desk) return;
    // the KD Ops app keeps this page running in a hidden tab: then nothing is drawn (only a slow beat) and the sounds stop
    const on = () => ambient.setQuiet(document.visibilityState === 'hidden' || tabHidden.current);
    const watch = desk.onActive ?? desk.onVisible; // the newer app also tells us when it is not in front
    const off = watch?.((v) => { tabHidden.current = !v; on(); });
    document.addEventListener('visibilitychange', on);
    on();
    return () => { off?.(); document.removeEventListener('visibilitychange', on); ambient.setQuiet(false); };
  }, []);

  // a new office: start at its entrance, except when you open or refresh the page, then you are back where you last stood
  const nearRef = useRef<Item | null>(null);
  /** a pet close enough that F calls it (follow me) or tells it to stay */
  const nearPetRef = useRef<string | null>(null);
  const lastHoverPush = useRef(0);
  /** dancing (press X); any walking, sitting or riding stops it */
  const danceRef = useRef(false);
  // ghost mode (G)
  const ghostRef = useRef(false);
  const ghostLanding = useRef(false);
  /** the seat I am sitting on (its tile centre), and a seat I am walking to */
  const sitRef = useRef<{ x: number; y: number } | null>(null);
  const wantSit = useRef<string | null>(null);
  /** the minimap: where it is on screen (null when hidden), whether it is shown, and its cached picture of the building */
  const miniRect = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const miniOn = useRef((() => { try { return localStorage.getItem('kd:office:minimap') === '1'; } catch { return false; } })());
  const miniPic = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  useEffect(() => {
    const toggle = () => { miniOn.current = !miniOn.current; try { localStorage.setItem('kd:office:minimap', miniOn.current ? '1' : '0'); } catch { /* fine */ } };
    window.addEventListener('kd-office-minimap', toggle);
    return () => window.removeEventListener('kd-office-minimap', toggle);
  }, []);
  const standRef = useRef<() => void>(() => undefined);
  const sitRef2 = useRef<(item: Item, tile?: { x: number; y: number }) => void>(() => undefined);
  const petFx = useRef<{ x: number; y: number; born: number; e: string }[]>([]);
  const lastBolt = useRef(-1);
  const firstEnter = useRef(true);
  const lastSaved = useRef(0);
  useEffect(() => {
    let start = { x: props.map.spawn.x, y: props.map.spawn.y };
    if (firstEnter.current) {
      try {
        const saved = JSON.parse(localStorage.getItem('kd:office:pos:' + props.spaceId) ?? 'null') as { x: number; y: number; t: number } | null;
        if (saved && Date.now() - saved.t < 7 * 24 * 3600_000 && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
          const solid = cachedSolid(props.map, props.items);
          const cx = Math.floor(saved.x);
          const cy = Math.floor(saved.y);
          if (cy >= 0 && cy < solid.length && cx >= 0 && cx < (solid[0]?.length ?? 0) && !solid[cy][cx]) start = { x: saved.x, y: saved.y };
        }
      } catch { /* start at the entrance */ }
    }
    firstEnter.current = false;
    meRef.current = { x: start.x, y: start.y, dir: 0, vx: 0, vy: 0, sx: 0, sy: 0 };
    zoneId.current = '__none__';
    portalCooldown.current = performance.now() + 800; // do not bounce straight back through the door we just used
  }, [props.spaceId]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      ambient.resume();
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'f' && !propsRef.current.editing) {
        if (sitRef.current) { e.preventDefault(); standRef.current(); return; }
        if (propsRef.current.riding) { e.preventDefault(); propsRef.current.onRide(false, undefined, { x: meRef.current.x, y: meRef.current.y, dir: meRef.current.dir }); return; }
        const near = nearRef.current;
        if (!near && nearPetRef.current) {
          const pet = petRegistry.get(nearPetRef.current);
          if (pet) { e.preventDefault(); petBus.queue.push({ kind: petCmdFor(pet, propsRef.current.me.id), id: pet.id }); return; }
        }
        if (near) { e.preventDefault(); if (near.t === 'bike' || near.t === 'kart') propsRef.current.onRide(true, near.id); else if (SEAT_TYPES.includes(near.t)) sitRef2.current(near); else propsRef.current.onInteract(near); return; }
      }
      if (k === 'g' && !propsRef.current.editing && !propsRef.current.riding && !sitRef.current) {
        e.preventDefault();
        // Hold G: ghost while the key is down (key repeat is ignored), back to normal on release.
        if (!ghostRef.current) { ghostRef.current = true; propsRef.current.onGhost?.(true); }
        return;
      }
      if (k === 'x' && !propsRef.current.editing && !propsRef.current.riding && !sitRef.current) { e.preventDefault(); danceRef.current = !danceRef.current; propsRef.current.onDance?.(danceRef.current); return; }
      if (k === 'm') { miniOn.current = !miniOn.current; try { localStorage.setItem('kd:office:minimap', miniOn.current ? '1' : '0'); } catch { /* fine */ } return; }
      if (k === 'shift') { keys.current.add('shift'); return; }
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(k)) {
        keys.current.add(k);
        e.preventDefault();
      }
    };
    const endGhost = () => {
      if (!ghostRef.current) return;
      ghostRef.current = false;
      ghostLanding.current = true; // coming back: step out of anything I am inside
      propsRef.current.onGhost?.(false);
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.current.delete(k);
      if (k === 'g') endGhost();
    };
    const blur = () => { keys.current.clear(); endGhost(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    if (propsRef.current.canvasEl) propsRef.current.canvasEl.current = canvas;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let last = performance.now();
    let w = 0;
    let h = 0;

    // sharpness steps down by itself when the frames are slow (a big screen at 2x draws four times as many pixels)
    const QUALITY = [1.5, 1, 0.75];
    let qualityLevel = 0;
    let whoFor: unknown = null;
    let whoMap = new Map<string, (typeof props.roster)[number]>();
    let qualityAt = 0;
    let msAvg = 16;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, QUALITY[qualityLevel], smoothNow() ? 1 : 9);
      perf.dpr = dpr; perf.quality = qualityLevel;
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const toTile = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      const { ox, oy, scale } = cam.current;
      return { x: Math.floor((e.clientX - r.left - ox) / (TILE * scale)), y: Math.floor((e.clientY - r.top - oy) / (TILE * scale)) };
    };
    const drag = { down: false, moved: false, sx: 0, sy: 0, px: 0, py: 0 };
    // after you let go of a drag the map keeps gliding for a moment, then eases to a stop
    const inertia = { x: 0, y: 0 };
    const setCursor = (c: string) => { if (canvas.style.cursor !== c) canvas.style.cursor = c; };
    const painting = () => { const t = propsRef.current.tool; return propsRef.current.editing && (t === 'wall' || t === 'unwall' || t === 'floor'); };
    let lastPaint = '';
    let dragPick: string | null = null; // edit mode: a piece picked up by pressing on it, placed when the button is let go on another tile
    const hoverId = { current: null as string | null };
    const hoverZoneId = { current: null as string | null };
    const personAt = (e: MouseEvent) => {
      const p = propsRef.current;
      const r = canvas.getBoundingClientRect();
      const { ox, oy, scale } = cam.current;
      const wx = (e.clientX - r.left - ox) / (TILE * scale);
      const wy = (e.clientY - r.top - oy) / (TILE * scale);
      const solid = cachedSolid(p.map, p.items);
      const who = new Map(p.roster.map((q) => [q.id, q]));
      const m = meRef.current;
      let best: { id: string; isMe: boolean; d: number; x: number; y: number } | null = null;
      const consider = (id: string, isMe: boolean, x: number, y: number) => {
        const dx = wx - x;
        const dy = wy - (y - 0.6);
        if (Math.abs(dx) > 0.6 || dy < -1 || dy > 0.9) return;
        const d = Math.hypot(dx, dy);
        if (!best || d < best.d) best = { id, isMe, d, x, y };
      };
      for (const [id, pm] of p.peers.current) {
        const info = who.get(id);
        if (!peerVisible({ known: !!info, otherOffice: !!info?.spaceId && info.spaceId !== p.spaceId, ownWindow: !p.showOwnTabs && info?.uid === p.me.uid, ageMs: Date.now() - pm.at })) continue;
        const pos = extrapolate(solid, { x: pm.x, y: pm.y, vx: pm.vx, vy: pm.vy, at: pm.at }, Date.now());
        consider(id, false, pos.x, pos.y);
      }
      consider(p.me.id, true, m.x, m.y);
      const hit = best as { id: string; isMe: boolean; x: number; y: number } | null;
      return hit ? { id: hit.id, isMe: hit.isMe, near: Math.hypot(hit.x - m.x, hit.y - m.y) <= 8, headX: r.left + ox + hit.x * TILE * scale, headY: r.top + oy + (hit.y - 1.6) * TILE * scale } : null;
    };
    const agentSims = new Map<string, AgentSim>();
    const agentAt = (e: MouseEvent): string | null => {
      const p = propsRef.current;
      if (!p.agents || p.agents.length === 0) return null;
      const r = canvas.getBoundingClientRect();
      const { ox, oy, scale } = cam.current;
      const wx = (e.clientX - r.left - ox) / (TILE * scale);
      const wy = (e.clientY - r.top - oy) / (TILE * scale);
      let best: { id: string; d: number } | null = null;
      for (const [id, s] of agentSims) {
        const dx = wx - s.x, dy = wy - (s.y - 0.6);
        if (Math.abs(dx) > 0.8 || dy < -1.3 || dy > 1.1) continue;
        const d = Math.hypot(dx, dy);
        if (!best || d < best.d) best = { id, d };
      }
      return (best as { id: string } | null)?.id ?? null;
    };
    const petAt = (e: MouseEvent): PetState | null => {
      const r = canvas.getBoundingClientRect();
      const { ox, oy, scale } = cam.current;
      const wx = (e.clientX - r.left - ox) / (TILE * scale);
      const wy = (e.clientY - r.top - oy) / (TILE * scale);
      let best: PetState | null = null;
      let bd = 0.75;
      for (const pet of petRegistry.values()) {
        const d = Math.hypot(wx - pet.x, wy - (pet.y - 0.3));
        if (d < bd) { best = pet; bd = d; }
      }
      return best;
    };
    const move = (e: MouseEvent) => {
      if (!propsRef.current.editing && !drag.down) {
        const h = personAt(e);
        const hadHover = hoverId.current !== null;
        hoverId.current = h ? h.id : null;
        // while the pointer is on someone, keep telling the page where it is, so their card appears right by it
        const nowMs = performance.now();
        const pushOk = nowMs - lastHoverPush.current > 90;
        if (h) { if (pushOk || !hadHover) { lastHoverPush.current = nowMs; propsRef.current.onHoverPerson({ personId: h.id, isMe: h.isMe, cx: e.clientX, cy: e.clientY, near: h.near }); } }
        else if (hadHover) propsRef.current.onHoverPerson(null);
        // an office or a seat under the pointer (but never while someone is being hovered)
        let zid: string | null = null;
        if (!h) {
          const r = canvas.getBoundingClientRect();
          const { ox, oy, scale } = cam.current;
          const z = zoneAt(propsRef.current.map, (e.clientX - r.left - ox) / (TILE * scale), (e.clientY - r.top - oy) / (TILE * scale));
          if (z && z.kind === 'office') zid = z.id;
        }
        // while over an office or seat, keep telling the page where the pointer is, so the card appears right by it
        if (zid) { if (zid !== hoverZoneId.current || performance.now() - lastHoverPush.current > 90) { lastHoverPush.current = performance.now(); propsRef.current.onHoverZone({ zoneId: zid, cx: e.clientX, cy: e.clientY }); } }
        else if (hoverZoneId.current) propsRef.current.onHoverZone(null);
        hoverZoneId.current = zid;
      }
      hover.current = toTile(e);
      if (!drag.down) {
        const mr = miniRect.current;
        const cr0 = canvas.getBoundingClientRect();
        if (mr && !propsRef.current.editing && e.clientX - cr0.left >= mr.x && e.clientX - cr0.left <= mr.x + mr.w && e.clientY - cr0.top >= mr.y && e.clientY - cr0.top <= mr.y + mr.h) setCursor('pointer');
        else if (propsRef.current.editing) setCursor('crosshair');
        else {
          const t = hover.current;
          const onItem = propsRef.current.items.some((i) => INTERACTIVE[i.t] && t.x >= i.x && t.y >= i.y && t.x < i.x + itemSize(i).w && t.y < i.y + itemSize(i).h);
          setCursor(hoverId.current || hoverZoneId.current || onItem || petAt(e) ? 'pointer' : 'grab');
        }
        return;
      }
      if (painting()) {
        const t = toTile(e);
        const key = `${t.x},${t.y}`;
        if (key !== lastPaint) { lastPaint = key; propsRef.current.onTile(t); }
        return;
      }
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
      if (drag.moved && !propsRef.current.editing) {
        const nx = drag.px + dx, ny = drag.py + dy;
        inertia.x = inertia.x * 0.5 + (nx - pan.current.x) * 0.5;
        inertia.y = inertia.y * 0.5 + (ny - pan.current.y) * 0.5;
        pan.current = { x: nx, y: ny };
        setCursor('grabbing');
      }
    };
    const down = (e: MouseEvent) => {
      ambient.resume();
      if (e.button !== 0) return;
      const mr = miniRect.current;
      if (mr && !propsRef.current.editing) {
        const cr = canvas.getBoundingClientRect();
        const mx = e.clientX - cr.left - mr.x, my = e.clientY - cr.top - mr.y;
        if (mx >= 0 && my >= 0 && mx <= mr.w && my <= mr.h) {
          const tx = (mx / mr.w) * propsRef.current.map.w, ty = (my / mr.h) * propsRef.current.map.h;
          ripples.push({ x: Math.floor(tx) + 0.5, y: Math.floor(ty) + 0.5, t: performance.now() });
          propsRef.current.onWalkTo(Math.floor(tx) + 0.5, Math.floor(ty) + 0.5);
          pan.current = { x: 0, y: 0 };
          return;
        }
      }
      drag.down = true;
      drag.moved = false;
      inertia.x = 0; inertia.y = 0;
      drag.sx = e.clientX;
      drag.sy = e.clientY;
      drag.px = pan.current.x;
      drag.py = pan.current.y;
      if (painting()) { const t = toTile(e); lastPaint = `${t.x},${t.y}`; propsRef.current.onTile(t); }
      dragPick = null;
      const pe = propsRef.current;
      if (pe.editing && pe.tool === 'move' && !pe.held) { const t = toTile(e); if (pe.ghost(t).ok) { pe.onTile(t); dragPick = `${t.x},${t.y}`; } } // press on a piece to pick it up, then drag it
    };
    const up = (e: MouseEvent) => {
      if (!drag.down) return;
      drag.down = false;
      if (propsRef.current.editing) setCursor('crosshair'); else setCursor('grab');
      if (!drag.moved) { inertia.x = 0; inertia.y = 0; }
      if (dragPick) { const k = dragPick; dragPick = null; const t = toTile(e); if (`${t.x},${t.y}` !== k) propsRef.current.onTile(t); return; } // let go on another tile: put it down there
      if (drag.moved || painting()) return;
      if (!propsRef.current.editing) {
        const pet = petAt(e);
        if (pet) { petBus.queue.push({ kind: petCmdFor(pet, propsRef.current.me.id), id: pet.id }); return; }
        const ag = agentAt(e);
        if (ag) { propsRef.current.onAgentClick?.(ag); return; }
      }
      if (propsRef.current.editing) { propsRef.current.onTile(toTile(e)); return; }
      const ct = toTile(e);
      const seat = propsRef.current.items.find((i) => SEAT_TYPES.includes(i.t) && ct.x >= i.x && ct.y >= i.y && ct.x < i.x + itemSize(i).w && ct.y < i.y + itemSize(i).h);
      if (seat && !propsRef.current.riding) { sitRef2.current(seat, ct); return; }
      propsRef.current.onMapClick(ct);
    };
    const dbl = (e: MouseEvent) => {
      pan.current = { x: 0, y: 0 };
      if (propsRef.current.editing) return;
      const t = toTile(e);
      const seat = propsRef.current.items.find((i) => SEAT_TYPES.includes(i.t) && t.x >= i.x && t.y >= i.y && t.x < i.x + itemSize(i).w && t.y < i.y + itemSize(i).h);
      if (seat && !propsRef.current.riding) { sitRef2.current(seat, t); return; }
      ripples.push({ x: t.x + 0.5, y: t.y + 0.5, t: performance.now() });
      propsRef.current.onWalkTo(t.x + 0.5, t.y + 0.5);
    };
    const ctxMenu = (e: MouseEvent) => {
      e.preventDefault();
      const p = propsRef.current;
      if (p.editing) { p.onSecondary?.(); return; }
      const r = canvas.getBoundingClientRect();
      const { ox, oy, scale } = cam.current;
      const wx = (e.clientX - r.left - ox) / (TILE * scale);
      const wy = (e.clientY - r.top - oy) / (TILE * scale);
      const solid = cachedSolid(p.map, p.items);
      const who = new Map(p.roster.map((q) => [q.id, q]));
      let best: { id: string; isMe: boolean; d: number } | null = null;
      const consider = (id: string, isMe: boolean, x: number, y: number) => {
        const dx = wx - x;
        const dy = wy - (y - 0.6);
        if (Math.abs(dx) > 0.6 || dy < -1 || dy > 0.9) return;
        const d = Math.hypot(dx, dy);
        if (!best || d < best.d) best = { id, isMe, d };
      };
      for (const [id, pm] of p.peers.current) {
        const info = who.get(id);
        if (!peerVisible({ known: !!info, otherOffice: !!info?.spaceId && info.spaceId !== p.spaceId, ownWindow: !p.showOwnTabs && info?.uid === p.me.uid, ageMs: Date.now() - pm.at })) continue;
        const pos = extrapolate(solid, { x: pm.x, y: pm.y, vx: pm.vx, vy: pm.vy, at: pm.at }, Date.now());
        consider(id, false, pos.x, pos.y);
      }
      const m = meRef.current;
      consider(p.me.id, true, m.x, m.y);
      const hit = best as { id: string; isMe: boolean } | null;
      const pet = petAt(e);
      p.onContext({ cx: e.clientX, cy: e.clientY, wx, wy, personId: pet ? 'pet:' + pet.id : hit ? hit.id : null, isMe: !pet && !!hit && hit.isMe });
    };
    const leave = () => { hover.current = null; drag.down = false; if (hoverId.current) { hoverId.current = null; propsRef.current.onHoverPerson(null); } if (hoverZoneId.current) { hoverZoneId.current = null; propsRef.current.onHoverZone(null); } };
    canvas.addEventListener('mousemove', move);
    canvas.addEventListener('mouseleave', leave);
    canvas.addEventListener('mousedown', down);
    canvas.addEventListener('mouseup', up);
    // touch: drag to pan, pinch to zoom, tap to walk or open things, press and hold for the menu
    const pseudo = (x: number, y: number) => ({ clientX: x, clientY: y, preventDefault() { /* nothing to cancel */ } }) as unknown as MouseEvent;
    let touch: { x: number; y: number; px: number; py: number; moved: boolean; timer: number | null } | null = null;
    let pinch: number | null = null;
    const pinchDist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const tap = (cx: number, cy: number) => {
      const p = propsRef.current;
      const e = pseudo(cx, cy);
      const tile = toTile(e);
      if (p.editing) { p.onTile(tile); return; }
      const pet = petAt(e);
      if (pet) { petBus.queue.push({ kind: petCmdFor(pet, propsRef.current.me.id), id: pet.id }); return; }
      const ag = agentAt(e);
      if (ag) { p.onAgentClick?.(ag); return; }
      const who = personAt(e);
      if (who) { p.onHoverPerson({ personId: who.id, isMe: who.isMe, cx, cy, near: who.near }); return; }
      p.onHoverPerson(null);
      const item = p.items.find((i) => INTERACTIVE[i.t] && tile.x >= i.x && tile.y >= i.y && tile.x < i.x + itemSize(i).w && tile.y < i.y + itemSize(i).h);
      if (item) {
        if (SEAT_TYPES.includes(item.t)) { sitRef2.current(item, tile); return; }
        if (item.t !== 'bike' && item.t !== 'kart') { p.onMapClick(tile); return; }
        const m = meRef.current;
        if (Math.hypot(item.x + 0.5 - m.x, item.y + 0.5 - m.y) < 3) p.onRide(!p.riding, item.id, { x: m.x, y: m.y, dir: m.dir }); else p.onWalkTo(item.x + 0.5, item.y + 1.5);
        return;
      }
      const r = canvas.getBoundingClientRect();
      const { ox, oy, scale } = cam.current;
      const z = zoneAt(p.map, (cx - r.left - ox) / (TILE * scale), (cy - r.top - oy) / (TILE * scale));
      if (z && z.kind === 'office') { p.onHoverZone({ zoneId: z.id, cx, cy }); return; }
      p.onHoverZone(null);
      ripples.push({ x: tile.x + 0.5, y: tile.y + 0.5, t: performance.now() });
      p.onWalkTo(tile.x + 0.5, tile.y + 0.5);
    };
    const tStart = (e: TouchEvent) => {
      ambient.resume();
      if (e.touches.length === 2) {
        pinch = pinchDist(e);
        if (touch?.timer) window.clearTimeout(touch.timer);
        touch = null;
        return;
      }
      const t = e.touches[0];
      touch = { x: t.clientX, y: t.clientY, px: pan.current.x, py: pan.current.y, moved: false, timer: null };
      touch.timer = window.setTimeout(() => {
        if (touch && !touch.moved) { const held = touch; touch = null; ctxMenu(pseudo(held.x, held.y)); }
      }, 550);
    };
    const tMove = (e: TouchEvent) => {
      e.preventDefault();
      if (e.touches.length === 2 && pinch) {
        const d = pinchDist(e);
        propsRef.current.onZoomBy(d / pinch);
        pinch = d;
        return;
      }
      if (!touch) return;
      const t = e.touches[0];
      const dx = t.clientX - touch.x;
      const dy = t.clientY - touch.y;
      if (Math.abs(dx) + Math.abs(dy) > 10) { touch.moved = true; if (touch.timer) window.clearTimeout(touch.timer); }
      if (touch.moved && !propsRef.current.editing) pan.current = { x: touch.px + dx, y: touch.py + dy };
    };
    const tEnd = (e: TouchEvent) => {
      e.preventDefault();
      if (e.touches.length < 2) pinch = null;
      if (!touch) return;
      const t = touch;
      touch = null;
      if (t.timer) window.clearTimeout(t.timer);
      if (!t.moved) tap(t.x, t.y);
    };
    canvas.addEventListener('touchstart', tStart, { passive: false });
    canvas.addEventListener('touchmove', tMove, { passive: false });
    canvas.addEventListener('touchend', tEnd, { passive: false });
    canvas.addEventListener('touchcancel', tEnd, { passive: false });
    canvas.addEventListener('dblclick', dbl);
    canvas.addEventListener('contextmenu', ctxMenu);

    let slowAt = 0;
    let lastDraw = 0;
    let wasSmooth = smoothNow();
    let slowSince = 0;
    let fpsFrames = 0;
    let fpsAt = 0;
    let lastAgentT = 0;
    // the daily huddle bell: a clock rule checked once a second
    let huddleKey: string | null = null, huddleCheckAt = 0, huddleRung: string | null = null, bellUntil = 0;
    // the office's own clock (Lagos time, the same for everybody) for the executives' meals, coffee breaks and sleep; looked up once a second
    let officeClock: OfficeClock | undefined, officeClockAt = 0;
    // speech bubbles of the executives this frame: red "needs you" (with the item on hover) and grey "talking to"
    const agentBubbles: { x: number; y: number; kind: 'needs' | 'chat'; text: string }[] = [];
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Smooth mode: about 30 pictures a second (every other beat of a 60 Hz screen)
      const smooth = smoothNow();
      if (smooth !== wasSmooth) { wasSmooth = smooth; resize(); }
      if (smooth && !tabHidden.current && now - lastDraw < 28) return;
      const work0 = performance.now();
      perf.frameMs += ((now - lastDraw) - perf.frameMs) * 0.1;
      lastDraw = now;
      fpsFrames += 1;
      if (!fpsAt) fpsAt = now;
      if (now - fpsAt >= 1000) { perf.fps = Math.round((fpsFrames * 1000) / (now - fpsAt)); fpsFrames = 0; fpsAt = now; }
      // on a hidden tab nobody is looking: draw about 4 times a second instead of 60, so the tab you are in stays fast
      if (tabHidden.current) { if (now - slowAt < 250) return; slowAt = now; }
      const p = propsRef.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      const frameMs = now - last;
      if (frameMs > 0 && frameMs < 400 && !tabHidden.current) {
        msAvg += (frameMs - msAvg) * 0.04;
        if (msAvg > 26 && now - qualityAt > 4000 && qualityLevel < QUALITY.length - 1) { qualityLevel++; qualityAt = now; msAvg = 16; resize(); }
        // already as soft as it goes and still slow for a good while: switch Smooth mode on by itself
        if (qualityLevel === QUALITY.length - 1 && msAvg > 38 && !perf.smooth && !perf.autoSmooth) { if (!slowSince) slowSince = now; else if (now - slowSince > 6000) perf.autoSmooth = true; } else slowSince = 0;
      }
      last = now;
      const solid = cachedSolid(p.map, p.items);
      const me = meRef.current;
      /** where the other people in this space stand right now (they are solid: you cannot walk through them) */
      const peerBodies = () => {
        // the lookup of who is who is rebuilt only when the people list changes, not on every frame
        if (whoFor !== p.roster) { whoFor = p.roster; whoMap = new Map(p.roster.map((q) => [q.id, q])); }
        const who = whoMap;
        const bodies: { x: number; y: number }[] = [];
        for (const [id, pm] of p.peers.current) {
          const info = who.get(id);
          if (!info || info.uid === p.me.uid || (info.spaceId && info.spaceId !== p.spaceId)) continue;
          bodies.push(extrapolate(solid, { x: pm.x, y: pm.y, vx: pm.vx, vy: pm.vy, at: pm.at }, Date.now()));
        }
        return bodies;
      };

      // "go to a spot": a new request sets a walking goal (the route is worked out below)
      const j = p.jump;
      if (j && j.key !== lastJump.current) { lastJump.current = j.key; walkGoal.current = { x: j.x, y: j.y }; route.current = []; }

      // walking
      if (!p.editing) {
        const k = keys.current;
        // sitting: helpers that need this frame's walls and people
        const peerBodies = () => {
          const who2 = new Map(p.roster.map((q) => [q.id, q]));
          const out: { x: number; y: number }[] = [];
          for (const [id, pm] of p.peers.current) {
            const info = who2.get(id);
            if (!info || info.uid === p.me.uid || (info.spaceId && info.spaceId !== p.spaceId)) continue;
            out.push(extrapolate(solid, { x: pm.x, y: pm.y, vx: pm.vx, vy: pm.vy, at: pm.at }, Date.now()));
          }
          return out;
        };
        standRef.current = () => {
          const s0 = sitRef.current;
          if (!s0) return;
          const bodies = peerBodies();
          const order: [number, number][] = me.dir === 3 ? [[0, -1], [1, 0], [-1, 0], [0, 1]] : me.dir === 1 ? [[-1, 0], [0, 1], [0, -1], [1, 0]] : me.dir === 2 ? [[1, 0], [0, 1], [0, -1], [-1, 0]] : [[0, 1], [1, 0], [-1, 0], [0, -1]];
          let placed = false;
          for (const [dx, dy] of order) {
            const nx = s0.x + dx, ny = s0.y + dy;
            if (solid[Math.floor(ny)]?.[Math.floor(nx)] !== false) continue;
            if (bodies.some((q) => Math.hypot(q.x - nx, q.y - ny) < 0.8)) continue;
            me.x = nx; me.y = ny; me.sx = 0; me.sy = 0;
            placed = true;
            break;
          }
          if (!placed) {
            // every tile around the seat is taken (a chair at the end of a table, against a wall): the nearest free floor, not left stuck in the chair
            const free = nearestOpenTile(solid, s0.x, s0.y, bodies, 5);
            if (free) { me.x = free.x; me.y = free.y; me.sx = 0; me.sy = 0; }
          }
          sitRef.current = null;
          wantSit.current = null;
        };
        sitRef2.current = (item, tile) => {
          if (sitRef.current) return;
          const bodies = peerBodies();
          // the seat tile nearest to where I am (or the one tapped), if nobody is in it
          const cells = itemCells(item).filter((c) => !bodies.some((q) => Math.hypot(q.x - (c.x + 0.5), q.y - (c.y + 0.5)) < 0.8));
          if (!cells.length) { ripples.push({ x: item.x + 0.5, y: item.y + 0.5, t: performance.now() }); return; }
          const pick = (tile && cells.find((c) => c.x === tile.x && c.y === tile.y)) ?? cells.sort((a, b) => Math.hypot(a.x + 0.5 - me.x, a.y + 0.5 - me.y) - Math.hypot(b.x + 0.5 - me.x, b.y + 0.5 - me.y))[0];
          const dSeat = Math.hypot(pick.x + 0.5 - me.x, pick.y + 0.5 - me.y);
          if (dSeat < 1 || (dSeat < 2.1 && lineClear(solid, me.x, me.y, pick.x + 0.5, pick.y + 0.5))) {
            me.x = pick.x + 0.5; me.y = pick.y + 0.5; me.sx = 0; me.sy = 0; me.vx = 0; me.vy = 0;
            sitRef.current = { x: me.x, y: me.y };
            walkGoal.current = null; route.current = []; wantSit.current = null;
          } else {
            wantSit.current = item.id;
            propsRef.current.onWalkTo(pick.x + 0.5, pick.y + 0.5);
          }
        };
        // arrived next to the seat I was walking to: sit down
        if (wantSit.current && !sitRef.current) {
          const it = p.items.find((q) => q.id === wantSit.current);
          if (!it) wantSit.current = null;
          else if (!walkGoal.current && !p.follow) wantSit.current = null;
          else if (itemCells(it).some((c) => Math.hypot(c.x + 0.5 - me.x, c.y + 0.5 - me.y) < 1.3)) sitRef2.current(it);
        }
        let v = inputVelocity(k.has('arrowleft') || k.has('a'), k.has('arrowright') || k.has('d'), k.has('arrowup') || k.has('w'), k.has('arrowdown') || k.has('s'));
        if (sitRef.current) {
          if (v.vx !== 0 || v.vy !== 0) standRef.current();
          else if (walkGoal.current) standRef.current();
          if (sitRef.current) v = { vx: 0, vy: 0 };
        }
        // automatic walking: toward a person being followed, or toward a spot. Any key press cancels.
        const pm = p.follow ? p.peers.current.get(p.follow) : undefined;
        const goal = p.follow
          ? pm ? { ...extrapolate(solid, { x: pm.x, y: pm.y, vx: pm.vx, vy: pm.vy, at: pm.at }, Date.now()), stop: 1.5 } : null
          : walkGoal.current ? { ...walkGoal.current, stop: 0.3 } : null;
        if (goal || p.follow) {
          if (v.vx !== 0 || v.vy !== 0 || !goal) {
            // pressed a key, or the person we follow left
            walkGoal.current = null;
            route.current = [];
            if (p.follow) p.onFollowEnd();
          } else {
            const dist = Math.hypot(goal.x - me.x, goal.y - me.y);
            if (dist <= goal.stop) {
              route.current = [];
              autoStuck.current = null;
              if (!p.follow) walkGoal.current = null;
              else if (p.followOnce) p.onFollowEnd(); // "go to" a person: stop when we get there
            } else {
              if (ghostRef.current) { route.current = []; } else if (!route.current.length || now - lastPlan.current > 500) {
                // go round people standing in the way (a doorway with somebody in it); if there is no way round them, plan as if they were not there
                const people = k.has('shift') ? null : tilesOfPeople(peerBodies(), p.map.w);
                let r = (people && people.size ? findPath(solid, me.x, me.y, goal.x, goal.y, people) : null) ?? findPath(solid, me.x, me.y, goal.x, goal.y);
                if (!r) {
                  // no way to that exact spot (it is inside something, or shut off): go to the nearest place that can be reached, or stay put.
                  // Walking straight at it is what left people stuck against a wall.
                  let best: { x: number; y: number } | null = null;
                  let bd = Infinity;
                  for (const key of reachable(solid, me.x, me.y)) {
                    const [tx, ty] = key.split(',').map(Number);
                    const dd = Math.hypot(tx + 0.5 - goal.x, ty + 0.5 - goal.y);
                    if (dd < bd) { bd = dd; best = { x: tx + 0.5, y: ty + 0.5 }; }
                  }
                  r = best && bd + 0.5 < dist ? findPath(solid, me.x, me.y, best.x, best.y) : null;
                  if (!r) {
                    walkGoal.current = null;
                    if (p.follow) p.onFollowEnd();
                    r = [{ x: me.x, y: me.y }];
                  }
                }
                // cut the corners: straight lines where they are open instead of tile by tile along the wall
                route.current = smoothRoute(solid, me, r);
                lastPlan.current = now;
              }
              while (route.current.length > 1 && Math.hypot(route.current[0].x - me.x, route.current[0].y - me.y) < 0.25) route.current.shift();
              // where to head: the next waypoint (always the middle of a tile). With no waypoints left we are in the target's own tile:
              // head for the exact spot only if that tile is open, kept clear of the tile's edge so a wall next to it cannot trap us.
              // A target that is itself solid (a lounger, an umbrella, the sea) is never walked into: we stop beside it.
              const gtx = Math.floor(goal.x);
              const gty = Math.floor(goal.y);
              const goalOpen = solid[gty]?.[gtx] === false;
              const cl = (n: number, lo: number) => Math.min(lo + 0.68, Math.max(lo + 0.32, n));
              const w: { x: number; y: number } | null = route.current.length ? route.current[0] : ghostRef.current ? { x: goal.x, y: goal.y } : goalOpen ? { x: cl(goal.x, gtx), y: cl(goal.y, gty) } : null;
              if (!w || (route.current.length <= 1 && Math.hypot(w.x - me.x, w.y - me.y) < (route.current.length ? 0.25 : 0.1))) {
                // arrived as near as the floor allows
                route.current = [];
                autoStuck.current = null;
                if (!p.follow) walkGoal.current = null;
                else if (p.followOnce) p.onFollowEnd();
                v = { vx: 0, vy: 0 };
              } else {
                // if the straight way to the next point is not open (a doorway, a corner), first line up with the middle of my own tile, so I do not clip the wall
                let aimX = w.x;
                let aimY = w.y;
                if (route.current.length && !lineClear(solid, me.x, me.y, w.x, w.y)) {
                  const cx = Math.floor(me.x) + 0.5;
                  const cy = Math.floor(me.y) + 0.5;
                  if (Math.hypot(cx - me.x, cy - me.y) > 0.1) { aimX = cx; aimY = cy; }
                }
                const dx = aimX - me.x;
                const dy = aimY - me.y;
                const d = Math.hypot(dx, dy) || 1;
                v = { vx: (dx / d) * WALK_SPEED, vy: (dy / d) * WALK_SPEED };
                // no real progress for a while: give up rather than push into a wall forever
                const st = autoStuck.current;
                if (!st || Math.hypot(me.x - st.x, me.y - st.y) > 0.5) autoStuck.current = { t: now, x: me.x, y: me.y };
                else if (now - st.t > 1800) {
                  autoStuck.current = null;
                  route.current = [];
                  if (p.follow) p.onFollowEnd(); else walkGoal.current = null;
                }
              }
            }
          }
        }
        if (p.riding) v = { vx: v.vx * RIDE_SPEED, vy: v.vy * RIDE_SPEED };
        else if (p.me.avatar.aid) { const k = AID_SPEED[p.me.avatar.aid] ?? 1; v = { vx: v.vx * k, vy: v.vy * k }; }
        me.vx = v.vx;
        me.vy = v.vy;
        const ease = 1 - Math.exp(-dt * 15);
        me.sx += (v.vx - me.sx) * ease;
        me.sy += (v.vy - me.sy) * ease;
        if (v.vx === 0 && Math.abs(me.sx) < 0.08) me.sx = 0;
        if (v.vy === 0 && Math.abs(me.sy) < 0.08) me.sy = 0;
        // a ghost drifts through walls, furniture and people (but not into a locked or private room: that check is below)
        const ghost = ghostRef.current;
        if (ghostLanding.current) {
          ghostLanding.current = false;
          if (collides(solid, me.x, me.y)) { const f = nearestOpenTile(solid, me.x, me.y, [], 8); if (f) { me.x = f.x; me.y = f.y; me.sx = 0; me.sy = 0; } }
        }
        const np = sitRef.current ? { x: me.x, y: me.y }
          : ghost ? { x: Math.min(p.map.w - 0.4, Math.max(0.4, me.x + me.sx * dt)), y: Math.min(p.map.h - 0.4, Math.max(0.4, me.y + me.sy * dt)) }
          : advance(solid, me.x, me.y, me.sx, me.sy, dt);
        // a locked meeting room is a closed door: stay where we are (the page knocks for us)
        const nz = zoneAt(p.map, np.x, np.y);
        if (nz && isRoom(nz) && !p.canEnter(nz.id)) {
          const cz = zoneAt(p.map, me.x, me.y);
          if (!cz || cz.id !== nz.id) {
            np.x = me.x;
            np.y = me.y;
            p.onBlocked(nz);
            walkGoal.current = null;
            route.current = [];
          }
        }
        // people are solid: you cannot walk through someone (hold Shift to slip through them)
        if (!k.has('shift') && !ghost && (np.x !== me.x || np.y !== me.y)) {
          const bodies = peerBodies();
          const R = 0.8;
          const blockedAt = (x: number, y: number) => bodies.some((q) => {
            const dn = Math.hypot(x - q.x, y - q.y);
            return dn < R && dn < Math.hypot(me.x - q.x, me.y - q.y);
          });
          if (blockedAt(np.x, np.y)) {
            if (!blockedAt(np.x, me.y)) np.y = me.y;
            else if (!blockedAt(me.x, np.y)) np.x = me.x;
            else { np.x = me.x; np.y = me.y; }
          }
        }
        // if a wall stopped us completely, we are not really moving (so we send "stop", not a walk into a wall)
        const stuck = (v.vx !== 0 || v.vy !== 0) && np.x === me.x && np.y === me.y;
        me.x = np.x;
        me.y = np.y;
        me.dir = facing(v.vx, v.vy, me.dir);
        {
          let under = 'wood';
          for (const z of p.map.zones) if (z.floor && me.x >= z.x && me.x < z.x + z.w && me.y >= z.y && me.y < z.y + z.h) under = z.floor;
          if (p.items.some((i) => i.t === 'sand' && me.x >= i.x && me.x < i.x + itemSize(i).w && me.y >= i.y && me.y < i.y + itemSize(i).h)) under = 'sand';
          ambient.setSurface(under);
        }
        ambient.update({ x: me.x, y: me.y }, p.items, Math.hypot(me.sx, me.sy) > 0.25, now, p.riding);
        if (now - lastSaved.current > 1500) {
          lastSaved.current = now;
          try { localStorage.setItem('kd:office:pos:' + p.spaceId, JSON.stringify({ x: me.x, y: me.y, t: Date.now() })); } catch { /* fine */ }
        }
        p.update({ x: me.x, y: me.y, vx: stuck ? 0 : v.vx, vy: stuck ? 0 : v.vy }, me.dir, now);
      } else {
        me.vx = 0;
        me.vy = 0;
        p.update({ x: me.x, y: me.y, vx: 0, vy: 0 }, me.dir, now);
      }

      // rooms and doors
      const z = zoneAt(p.map, me.x, me.y);
      const zid = z ? z.id : null;
      if (zid !== zoneId.current) {
        zoneId.current = zid;
        ambient.setRoom(zid);
        p.onZone(z);
      }
      if (z && z.kind === 'portal' && z.target && now > portalCooldown.current && !p.editing) {
        portalCooldown.current = now + 1500;
        p.onPortal(z.target);
      }

      // camera: follow me, but never show past the edges (centre the map if it is smaller than the window)
      // the zoom glides to its new value instead of jumping
      zoomShown.current += (p.zoom - zoomShown.current) * (1 - Math.exp(-dt * 9));
      const scale = zoomShown.current;
      const mapW = p.map.w * TILE * scale;
      const mapH = p.map.h * TILE * scale;
      // follow me, plus however far the view was dragged, with a few tiles of room past every edge (so the rooms along the edge can be seen)
      const pad = TILE * scale * 4;
      if (!drag.down && (Math.abs(inertia.x) > 0.2 || Math.abs(inertia.y) > 0.2)) {
        pan.current = { x: pan.current.x + inertia.x, y: pan.current.y + inertia.y };
        inertia.x *= 0.91; inertia.y *= 0.91;
      } else if (!drag.down) { inertia.x = 0; inertia.y = 0; }
      const cf = camFocus.current;
      if (!cf || Math.hypot(me.x - cf.x, me.y - cf.y) > 14) camFocus.current = { x: me.x, y: me.y };
      else { const kc = 1 - Math.exp(-dt * (p.riding ? 18 : 7.5)); cf.x += (me.x - cf.x) * kc; cf.y += (me.y - cf.y) * kc; }
      const focus = camFocus.current ?? me;
      let ox = w / 2 - focus.x * TILE * scale + pan.current.x;
      let oy = h / 2 - focus.y * TILE * scale + pan.current.y;
      ox = mapW + 2 * pad <= w ? (w - mapW) / 2 : Math.min(pad, Math.max(w - mapW - pad, ox));
      oy = mapH + 2 * pad <= h ? (h - mapH) / 2 : Math.min(pad, Math.max(h - mapH - pad, oy));
      cam.current = { ox, oy, scale };

      // draw
      // the office pets: each one wanders, follows, fetches and reacts to you
      {
        const living = new Set<string>();
        for (const it of p.items) {
          if (it.t !== 'dog' && it.t !== 'cat') continue;
          living.add(it.id);
          if (!petRegistry.has(it.id)) petRegistry.set(it.id, initPet(it.id, it.t, it.x, it.y));
        }
        for (const id of [...petRegistry.keys()]) if (!living.has(id)) { petRegistry.delete(id); officePets.delete(id); }
        // One live animal for everybody: the person with the lowest connection id runs the pets and tells the others where
        // they are; everybody else just draws what they are told. Commands from anyone go to everyone, and the runner applies them.
        const myId = p.me.id;
        const sync = petSync.current;
        if (!sync.since) sync.since = now;
        const present = p.roster.filter((r) => r.spaceId === p.spaceId).map((r) => r.id);
        const elected = stableAuthority(sync.auth, present, myId, now);
        const cmds: { cmd: PetCmd; who: string; at: { x: number; y: number; dir: 0 | 1 | 2 | 3 } }[] = [];
        for (const raw of p.petInbox.current.splice(0)) {
          const m = raw as { k?: unknown; c?: unknown; id?: unknown; w?: unknown; x?: unknown; y?: unknown; d?: unknown; a?: unknown; p?: unknown };
          if (m.k === 'c' && typeof m.id === 'string' && typeof m.w === 'string' && typeof m.x === 'number' && typeof m.y === 'number' && (m.c === 'pet' || m.c === 'call' || m.c === 'stay' || m.c === 'ball' || m.c === 'treat')) {
            cmds.push({ cmd: { kind: m.c, id: m.id }, who: m.w, at: { x: m.x, y: m.y, dir: (m.d === 1 || m.d === 2 || m.d === 3 ? m.d : 0) as 0 | 1 | 2 | 3 } });
          } else if (m.k === 's' && typeof m.a === 'string' && m.a !== myId && Array.isArray(m.p) && (m.a === elected || m.a < myId)) {
            // the lowest id wins: a runner who hears from a lower id hands the pets over
            sync.heardAt = now;
            for (const sn of m.p as PetSnap[]) if (sn && typeof sn.id === 'string') { sn.at = now; sync.targets.set(sn.id, sn); }
          }
        }
        for (const cmd of petBus.queue.splice(0)) {
          cmds.push({ cmd, who: myId, at: { x: me.x, y: me.y, dir: me.dir } });
          p.sendPet({ k: 'c', c: cmd.kind, id: cmd.id, w: myId, x: Math.round(me.x * 100) / 100, y: Math.round(me.y * 100) / 100, d: me.dir });
        }
        // if the person who should run the pets has not been heard for a few seconds (a paused tab), this window runs them
        const runner = elected === myId || now - Math.max(sync.heardAt, sync.since) > 9000;
        for (const c of cmds) {
          const pet = petRegistry.get(c.cmd.id);
          if (!pet) continue;
          // the runner changes the pet; everyone else only shows the hearts and plays the sound (on a copy), then sees the result arrive
          const res = applyPetCmd(runner ? pet : { ...pet }, c.cmd, now, c.at, solid, c.who);
          if (res.hearts) petFx.current.push({ x: pet.x, y: pet.y - 1.2, born: now, e: c.cmd.kind === 'treat' ? '🦴' : '❤️' });
          if (res.sound) ambient.pet(pet.kind, res.sound, 1, petPitch(pet.id));
        }
        if (runner) playTick(petRegistry.values(), now, dt, Math.random);
        for (const pet of petRegistry.values()) {
          const was = pet.happyUntil;
          if (runner) {
            // it follows (and brings the ball back to) the person who called it, wherever that person is
            const ctl = pet.ctl === myId ? { x: me.x, y: me.y, dir: me.dir, speed: Math.hypot(me.sx, me.sy) } : pet.ctl ? p.peers.current.get(pet.ctl) : undefined;
            if ((pet.mode === 'follow' || pet.mode === 'fetch' || pet.mode === 'return') && !ctl) goHome(pet); // they left
            stepPet(pet, dt, now, ctl ? { x: ctl.x, y: ctl.y, dir: ctl.dir, speed: 'speed' in ctl ? ctl.speed : Math.hypot(ctl.vx, ctl.vy) } : { x: pet.x, y: pet.y }, solid, Math.random, petRegistry);
          } else {
            const target = sync.targets.get(pet.id);
            if (target) applyPetSnap(pet, target, now, dt);
          }
          // a pet that is following me barks or meows now and then, louder the closer it is
          if (pet.mode === 'follow' && !p.editing) {
            const dme = Math.hypot(pet.x - me.x, pet.y - me.y);
            const at = petVoiceAt.get(pet.id);
            if (at === undefined) petVoiceAt.set(pet.id, now + 1500 + Math.random() * 2500);
            else if (now >= at && dme < 9) {
              petVoiceAt.set(pet.id, now + 4500 + Math.random() * 7000);
              ambient.pet(pet.kind, pet.dashing ? 'happy' : pet.kind === 'dog' ? 'bark' : 'meow', Math.max(0.2, 1 - dme / 9), petPitch(pet.id));
              petFx.current.push({ x: pet.x, y: pet.y - 1.2, born: now, e: pet.kind === 'dog' ? '🐾' : '💬' });
            } else if (now >= at) petVoiceAt.set(pet.id, now + 2000);
          }
          if (pet.mode === 'play' && now - pet.fxAt > 900) {
            pet.fxAt = now;
            petFx.current.push({ x: pet.x, y: pet.y - 1.1, born: now, e: pet.kind === 'dog' ? '💨' : '😼' });
            if (Math.random() < 0.35) ambient.pet(pet.kind, pet.kind === 'dog' ? 'bark' : 'meow', 1, petPitch(pet.id));
          }
          if (pet.happyUntil > was + 500 && pet.mode === 'wander') petFx.current.push({ x: pet.x, y: pet.y - 1.2, born: now, e: '❤️' });
          officePets.set(pet.id, { x: pet.x, y: pet.y, face: pet.face, view: pet.view, moving: pet.moving, carrying: pet.carrying, awake: pet.kind === 'cat' ? pet.moving || pet.mode !== 'wander' || pet.happyUntil > now || pet.wait < 1.4 : true });
        }
        // the runner tells everyone where the pets are (often while something is going on, now and then when it is quiet)
        if (runner && petRegistry.size > 0) {
          const busy = [...petRegistry.values()].some((q) => q.moving || q.mode !== 'wander' || q.happyUntil > now);
          if (now - sync.sentAt > (busy ? 150 : 2500)) {
            sync.sentAt = now;
            p.sendPet({ k: 's', a: myId, p: [...petRegistry.values()].map((q) => petSnap(q, now)) });
          }
        }
      }
      const theme = { dark: p.dark };
      ctx.fillStyle = p.dark ? '#0b1020' : '#cbd5e1';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      // only what is on screen is drawn: the tiles, and the furniture inside the window (with a little margin)
      const view = { x0: Math.floor(-ox / scale / TILE) - 1, y0: Math.floor(-oy / scale / TILE) - 1, x1: Math.ceil((w - ox) / scale / TILE) + 1, y1: Math.ceil((h - oy) / scale / TILE) + 1 };
      const onScreen = (it: Item) => {
        // a pet is where it is now (it may have followed me far from the spot it was placed), not where it started
        if (it.t === 'dog' || it.t === 'cat') { const lv = officePets.get(it.id); if (lv) return lv.x + 2 >= view.x0 && lv.x - 2 <= view.x1 && lv.y + 3 >= view.y0 && lv.y - 3 <= view.y1; }
        const zs = itemSize(it);
        return it.x + zs.w + 2 >= view.x0 && it.x - 2 <= view.x1 && it.y + zs.h + 3 >= view.y0 && it.y - 3 <= view.y1;
      };
      try {
      drawFloor(ctx, p.map, theme, now, view);
      drawSciFiGlow(ctx, p.map, now, view, p.wingState, p.isOwner && p.agents ? seatPods(p.agents, p.agentIntents) : undefined);
      {
        const seasonNow = seasonFor(p.seasonMode, Date.now());
        if (!smooth) drawGroundWeather(ctx, p.map, seasonNow, rainFor(p.seasonMode, seasonNow, Date.now()), now, view);
      }

      // people, with identity from the lobby; positions of others are worked out from their last message
      const who = new Map(p.roster.map((r) => [r.id, r]));
      const people: DrawPerson[] = [];
      for (const [id, pm] of p.peers.current) {
        const pos = extrapolate(solid, { x: pm.x, y: pm.y, vx: pm.vx, vy: pm.vy, at: pm.at }, Date.now());
        const info = who.get(id);
        // people we have just heard moving here are shown even if the online list is a moment behind; never another window of me;
        // someone who walked into another office stops being shown once their last movement here is old
        if (!peerVisible({ known: !!info, otherOffice: !!info?.spaceId && info.spaceId !== p.spaceId, ownWindow: !p.showOwnTabs && info?.uid === p.me.uid, ageMs: Date.now() - pm.at })) continue;
        people.push({
          x: pos.x, y: pos.y, dir: pm.dir, moving: (pm.vx !== 0 || pm.vy !== 0) && Date.now() - pm.at < 3000,
          name: info?.name ?? '', avatar: info?.avatar ?? defaultAvatar(id), isMe: false, id, bubbleScale: p.bubbleScale, seated: !info?.riding && !(pm.vx || pm.vy) && !!seatAt(p.items, pos.x, pos.y), riding: !!info?.riding, dancing: !!info?.dancing, phantom: !!info?.phantom, dot: dotColor(info?.status), vehicle: (info?.bike && propsRef.current.vehicleKinds?.[info.bike]) || 'bike', bubble: p.bubbles.current.get(id), speaking: p.speaking.current.has(id), 
        });
      }
      // the AI executives: a small local simulation from their public status (no network, no cost)
      if (p.agents && p.agents.length > 0) {
        const nowS = now / 1000;
        const dtA = Math.min(0.1, lastAgentT ? Math.max(0, nowS - lastAgentT) : 0);
        lastAgentT = nowS;
        agentBubbles.length = 0;
        const ordered = sortAgents(p.agents);
        const seats = assignSeats(ordered);
        const spots = meetingSpots(solid, ordered.length);
        const walk = deskWalkable(solid);
        const ctxA = { solid: walk, intents: p.isOwner ? p.agentIntents : undefined, owner: p.isOwner ? { x: me.x, y: me.y } : null, meetingSpot: spots[0], rand: Math.random, places: placesToVisit(walk, deskStand(0)), away: [...agentSims.values()].filter((o) => !o.stands && !o.seated && Math.hypot(o.x - o.home.x, o.y - o.home.y) > 1.5).length, others: [...agentSims.values()].map((o) => ({ id: o.id, x: o.x, y: o.y, dest: o.dest, still: !o.moving })), clock: officeClock, raining: rainFor(p.seasonMode, seasonFor(p.seasonMode, Date.now()), Date.now()) > 0.3 };
        if (now - huddleCheckAt > 1000) { huddleCheckAt = now; huddleKey = huddleDue(new Date(), huddleRung); }
        if (now - officeClockAt > 1000 || !officeClock) { officeClockAt = now; const z = zoneParts('Africa/Lagos', Date.now()); officeClock = { h: z.h, m: z.m, day: Math.floor((Date.now() + 3600_000) / 86_400_000) }; }
        (ctxA as { bell?: { x: number; y: number } }).bell = BELL;
        const seenIds = new Set<string>();
        ordered.forEach((a, i) => {
          seenIds.add(a.id);
          const home = deskStand(seats.get(a.id) ?? i);
          let s = agentSims.get(a.id);
          if (!s) { s = initAgentSim(a.id, home, nowS); agentSims.set(a.id, s); }
          s.home = home;
          ctxA.meetingSpot = spots[i];
          (ctxA as { huddle?: { key: string } }).huddle = a.slug === HUDDLE.ringerSlug && huddleKey ? { key: huddleKey } : undefined;
          stepAgent(s, dtA, nowS, a.status, ctxA);
          // at the bell: ring it once, play the sound and tell everyone
          if (s.trip?.to === 'bell' && !s.moving && Math.hypot(BELL.x - s.x, BELL.y - s.y) < 2.6 && s.trip.key !== 'bell:' + huddleRung) {
            huddleRung = s.trip.key.slice(5);
            bellUntil = Date.now() + 4000;
            p.onHuddle?.();
          }
          if (s.trip?.to === 'bell' && Date.now() < bellUntil && !s.moving) agentBubbles.push({ x: s.x, y: s.y, kind: 'chat', text: 'Huddle time' });
          // a small bubble while it is at the owner (!) or talking to a colleague it came to see
          const partner = s.trip ? agentSims.get(s.trip.to) : undefined;
          if (s.mode === 'owner' && !s.moving && Math.hypot(me.x - s.x, me.y - s.y) < 3.4) agentBubbles.push({ x: s.x, y: s.y, kind: 'needs', text: 'Needs you: ' + (ctxA.intents?.[a.id]?.title ?? 'something is waiting') });
          else if (partner && !s.moving && !s.seated && Math.hypot(partner.x - s.x, partner.y - s.y) < 3.4) agentBubbles.push({ x: s.x, y: s.y, kind: 'chat', text: 'Talking to ' + firstName(p.agents.find((x) => x.id === s.trip!.to)?.name ?? 'a colleague') });
          people.push({ x: s.x, y: s.y, dir: s.dir, moving: s.moving, seated: s.seated, typing: s.seated && !s.act, executive: true, gait: s.gait, speed: s.speed, act: s.act?.kind, talking: !!s.talkWith, prop: s.prop, art: figureImage(a.name), sheet: sheetFor(a.slug, agentGender(a.slug)), name: firstName(a.name), avatar: agentAvatar(a), isMe: false, id: 'agent:' + a.id, dot: statusDot(a.status), bubbleScale: p.bubbleScale });
        });
        if (p.spotsRef) { const out = p.spotsRef.current; out.length = 0; for (const [id, sim] of agentSims) out.push({ id, x: ox + sim.x * TILE * scale, y: oy + (sim.y - 0.5) * TILE * scale }); }
        setAgentReporting(agentBubbles.some((b) => b.kind === 'needs'));
        for (const id of [...agentSims.keys()]) if (!seenIds.has(id)) agentSims.delete(id);
        // the sound of the room: the keyboards of everyone seated near me
        let typing = 0;
        for (const s of agentSims.values()) if (s.seated) typing += soundLevel(Math.hypot(s.x - me.x, s.y - me.y), 12);
        ambient.typing(Math.min(1, typing), now);
      } else if (agentSims.size > 0) agentSims.clear();
      if (danceRef.current && (Math.hypot(me.sx, me.sy) > 0.25 || sitRef.current || p.riding || p.editing)) { danceRef.current = false; p.onDance?.(false); }
      people.push({ x: me.x, y: me.y, dir: me.dir, dancing: danceRef.current, moving: Math.hypot(me.sx, me.sy) > 0.25, name: p.me.name, avatar: p.me.avatar, isMe: true, id: p.me.id, phantom: ghostRef.current, seated: !!sitRef.current && !p.riding, riding: p.riding, vehicle: p.rideKind ?? 'bike', bubbleScale: p.bubbleScale, bubble: p.bubbles.current.get(p.me.id), speaking: p.speaking.current.has(''), dot: dotColor(p.myStatus ?? who.get(p.me.id)?.status) });

      // trails: smoke behind a rider, a little dust at the feet of anyone walking, and the ring where you clicked
      for (const q of people) {
        if (!q.moving) continue;
        const last = smokeAt.get(q.id ?? '') ?? 0;
        const rider = !!q.riding;
        if (now - last < (rider ? 70 : 140)) continue;
        smokeAt.set(q.id ?? '', now);
        const back = q.dir === 0 ? [0, -1] : q.dir === 3 ? [0, 1] : q.dir === 1 ? [1, 0] : [-1, 0];
        if (rider) smoke.push({ x: q.x * TILE + back[0] * 15 + (Math.random() - 0.5) * 4, y: q.y * TILE + 8 + back[1] * 7 + (Math.random() - 0.5) * 3, t: now, r: 2 + Math.random() * 2 });
        else smoke.push({ x: q.x * TILE + back[0] * 5 + (Math.random() - 0.5) * 6, y: q.y * TILE + 11 + back[1] * 3, t: now, r: 1.2 + Math.random() * 1.2, dust: true });
      }
      while (smoke.length && now - smoke[0].t > 900) smoke.shift();
      if (smoke.length > 160) smoke.splice(0, smoke.length - 160);
      for (const sp of smoke) {
        const life = sp.dust ? 480 : 900;
        const age = (now - sp.t) / life;
        if (age >= 1) continue;
        ctx.fillStyle = sp.dust ? `rgba(205,190,160,${(0.28 * (1 - age)).toFixed(3)})` : `rgba(148,163,184,${(0.5 * (1 - age)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y - age * (sp.dust ? 6 : 14), sp.r + age * (sp.dust ? 3 : 6), 0, Math.PI * 2);
        ctx.fill();
      }
      // the place I am walking to stays marked until I get there
      if (walkGoal.current && !p.editing) {
        const wg = walkGoal.current;
        const pulse = (now / 700) % 1;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.fillStyle = 'rgba(59,130,246,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(wg.x * TILE, wg.y * TILE + 6, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.globalAlpha = 1 - pulse;
        ctx.beginPath(); ctx.ellipse(wg.x * TILE, wg.y * TILE + 6, 11 + pulse * 12, 5.5 + pulse * 6, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        const bobY = Math.sin(now / 220) * 2;
        ctx.fillStyle = '#3b82f6'; ctx.beginPath(); ctx.moveTo(wg.x * TILE, wg.y * TILE - 1 + bobY); ctx.lineTo(wg.x * TILE - 5, wg.y * TILE - 9 + bobY); ctx.lineTo(wg.x * TILE + 5, wg.y * TILE - 9 + bobY); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.restore();
      }
      while (ripples.length && now - ripples[0].t > 700) ripples.shift();
      for (const rp of ripples) {
        const age = (now - rp.t) / 700;
        ctx.strokeStyle = `rgba(255,255,255,${(0.7 * (1 - age)).toFixed(3)})`;
        ctx.lineWidth = 2.5 * (1 - age) + 0.5;
        ctx.beginPath();
        ctx.ellipse(rp.x * TILE, rp.y * TILE + 4, 4 + age * 24, 2 + age * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // items and people drawn together so someone walking behind a desk is hidden by it
      if (!sortCache.current || sortCache.current.src !== p.items) {
        const sorted = [...p.items].sort((a, b) => depth(a) - depth(b));
        // the walls of the agents' office (the Executive Suite) are solid blocks with height, in depth order with the furniture and people; nothing else in the building is changed
        const slabs: Item[] = [];
        if (p.map.zones.some((z) => z.id === 'execwing')) {
          for (let ty = 11; ty <= 31; ty++) for (let tx = 32; tx <= 61; tx++) {
            if (!p.map.walls[ty]?.[tx]) continue;
            slabs.push({ id: `slab-${tx}-${ty}`, t: 'wallslab', x: tx, y: ty, r: p.map.walls[ty + 1]?.[tx] ? 0 : 1 });
          }
        }
        // the department houses and Campus North's rooms: their walls stand tall too (the south-facing edge of the building has windows)
        for (const r of houseRoofs(p.map)) {
          for (let ty = r.y0; ty <= r.y1; ty++) for (let tx = r.x0; tx <= r.x1; tx++) {
            if (!p.map.walls[ty]?.[tx]) continue;
            const id = `slab-${tx}-${ty}`;
            if (slabs.some((q) => q.id === id)) continue;
            slabs.push({ id, t: 'wallslab', x: tx, y: ty, r: p.map.walls[ty + 1]?.[tx] ? 0 : 1 });
          }
        }
        const rest = [...sorted.filter((i) => i.t !== 'rug' && i.t !== 'dog' && i.t !== 'cat'), ...slabs].sort((a, b) => depth(a) - depth(b));
        sortCache.current = { src: p.items, rugs: sorted.filter((i) => i.t === 'rug'), rest, pets: sorted.filter((i) => i.t === 'dog' || i.t === 'cat') };
      }
      const rugs = sortCache.current.rugs.filter(onScreen);
      drawItems(ctx, rugs, theme, now);
      drawWalls(ctx, p.map, theme, now, view);
      const rest = sortCache.current.rest;
      // people outside the view are not drawn at all (with a crowd most of them are off screen)
      perf.online = p.roster.length;
      const sortedPeople = people.filter((q) => q.isMe || (q.x >= view.x0 - 3 && q.x <= view.x1 + 3 && q.y >= view.y0 - 4 && q.y <= view.y1 + 4)).sort((a, b) => a.y - b.y);
      perf.drawn = sortedPeople.length;
      // tags of people standing close together are stepped up so each can be read
      if (sortedPeople.length > 1) { const lifts = stackTags(sortedPeople, TILE); for (let i = 0; i < sortedPeople.length; i++) sortedPeople[i].tagLift = lifts[i]; }
      // pets move, so their depth is worked out each frame
      const petList = sortCache.current.pets.filter(onScreen).sort((a, b) => depth(a) - depth(b));
      let qi = 0;
      let pi = 0;
      for (const it of rest) {
        // anyone whose feet are above the middle of this piece is behind it, so they are drawn first
        while (pi < sortedPeople.length && sortedPeople[pi].y < depth(it) - 0.5) {
          drawPerson(ctx, sortedPeople[pi], now, theme);
          pi += 1;
        }
        while (qi < petList.length && depth(petList[qi]) < depth(it)) { drawItems(ctx, [petList[qi]], theme, now); qi += 1; }
        if (it.t === 'wallslab') { if (onScreen(it)) { drawWallSlab(ctx, it.x, it.y, it.r === 1, it.y === 31 || it.y === 11, theme.dark); } }
        else if (onScreen(it)) drawItems(ctx, [it], theme, now);
      }
      for (; qi < petList.length; qi++) drawItems(ctx, [petList[qi]], theme, now);
      for (; pi < sortedPeople.length; pi++) drawPerson(ctx, sortedPeople[pi], now, theme);
      // the roofs of the houses: shut from outside, open while I am inside (or zoomed in close)
      {
        const me = meRef.current;
        for (const r of houseRoofs(p.map)) {
          if (r.x1 + 1 < view.x0 || r.x0 > view.x1 || r.y1 + 2 < view.y0 || r.y0 - 2 > view.y1) continue;
          const want = insideRoof(r, me.x, me.y) || zoomShown.current >= 1.8 ? 0 : 1;
          const cur = roofAlpha.current.get(r.id) ?? want;
          const next = cur + (want - cur) * 0.14;
          roofAlpha.current.set(r.id, Math.abs(next - want) < 0.01 ? want : next);
          const a = roofAlpha.current.get(r.id) ?? want;
          const art = houseArt(r.id);
          if (!art) { drawRoofRoom(ctx, r, theme, a, { accent: null, status: null, main: false }); continue; }
          if (a <= 0.01) continue;
          // the picture of the 3D roof, with the name of the house on a plate in front
          const rx = r.x0 * TILE, rw = (r.x1 - r.x0 + 1) * TILE;
          // a department house is a whole building seen from the front (its door faces south): the picture stands on the south wall and rises above it; the rooms of Campus North are roofs seen from above
          const front = r.id.startsWith('house-dept-');
          const rh = front ? art.naturalHeight * rw / art.naturalWidth : (r.y1 - r.y0 + 1) * TILE;
          const ry = front ? (r.y1 + 1) * TILE - rh + 6 : r.y0 * TILE - 22;
          ctx.save(); ctx.globalAlpha = a;
          ctx.drawImage(art, rx, ry, rw, rh);
          const bw = Math.min(rw - 24, 190), bx = rx + rw / 2 - bw / 2, by = front ? ry - 4 : ry + rh - 34;
          ctx.fillStyle = theme.dark ? 'rgba(15,18,24,0.84)' : 'rgba(255,255,255,0.9)';
          ctx.beginPath(); ctx.roundRect(bx, by, bw, 20, 7); ctx.fill();
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 11px system-ui, sans-serif';
          ctx.fillStyle = theme.dark ? '#e6e8eb' : '#1c2024';
          ctx.fillText(r.title.toUpperCase(), bx + bw / 2, by + 10);
          ctx.restore();
        }
      }

      // emoji reactions float up above the person and fade
      const nowMs = Date.now();
      for (const sp of sortedPeople) {
        const em = sp.id ? p.emotes.current.get(sp.id) : undefined;
        if (!em || em.until < nowMs) continue;
        const age = 1 - (em.until - nowMs) / 3500;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - age) * 3);
        ctx.font = '26px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(em.e, sp.x * TILE + Math.sin(age * 9) * 3, sp.y * TILE - 56 - age * 34);
        ctx.restore();
      }

      // the executives' speech bubbles; hover one to read what it is about
      for (const b of agentBubbles) {
        const bx = b.x * TILE, by = b.y * TILE - 58;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx - 14, by - 22, 28, 20, 8);
        ctx.moveTo(bx - 4, by - 2); ctx.lineTo(bx, by + 5); ctx.lineTo(bx + 4, by - 2);
        ctx.closePath();
        ctx.fillStyle = b.kind === 'needs' ? '#dc2626' : '#f8fafc';
        ctx.fill();
        ctx.strokeStyle = b.kind === 'needs' ? '#7f1d1d' : '#475569';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = b.kind === 'needs' ? '#fff' : '#334155';
        ctx.font = '700 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.kind === 'needs' ? '!' : '…', bx, by - 11);
        const hv = hover.current;
        if (hv && Math.abs(hv.x - b.x) < 1 && hv.y > b.y - 2.8 && hv.y < b.y + 0.3) {
          ctx.font = '600 11px system-ui, sans-serif';
          const w = ctx.measureText(b.text).width + 16;
          ctx.fillStyle = 'rgba(15,23,42,0.94)';
          ctx.beginPath(); ctx.roundRect(bx - w / 2, by - 52, w, 22, 8); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.fillText(b.text, bx, by - 41);
        }
        ctx.restore();
      }

      // the agents' wing wears one flat colour for what they are doing, so everybody sees it, whether or not they can see the agents
      if (p.wingState) {
        const col = WING_COLOR[p.wingState];
        // the colour of the agents' state is the RING of each room and of the whole office: a thin line of light that breathes softly and slowly (no roof, no wash over the floors)
        SUITE_ROOMS.forEach((r, i) => drawRoomGlow(ctx, r.x0 * TILE, r.y0 * TILE, (r.x1 - r.x0 + 1) * TILE, (r.y1 - r.y0 + 1) * TILE, p.wingState!, col, now, i * 1.3));
        // signs above the doors of the suite's rooms, on the wall beside each doorway (never over furniture)
        ctx.save();
        ctx.font = '700 8px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const sg of [{ t: 'LOUNGE', x0: 33, x1: 34 }, { t: 'KITCHEN', x0: 37, x1: 40 }, { t: 'WC', x0: 43, x1: 45 }, { t: 'BOARDROOM', x0: 48, x1: 53 }]) {
          const sx = ((sg.x0 + sg.x1 + 1) / 2) * TILE, sy = 23 * TILE + TILE / 2;
          const sw = ctx.measureText(sg.t).width + 12;
          ctx.fillStyle = 'rgba(20,23,27,0.9)';
          ctx.beginPath(); ctx.roundRect(sx - sw / 2, sy - 7, sw, 14, 4); ctx.fill();
          ctx.fillStyle = col;
          ctx.fillRect(sx - sw / 2 + 4, sy + 4, sw - 8, 1.5);
          ctx.fillStyle = '#e6e8eb';
          ctx.fillText(sg.t, sx, sy - 0.5);
        }
        ctx.restore();

        // one small label on the open floor
        ctx.save();
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const label = WING_LABEL[p.wingState];
        const lw = ctx.measureText(label).width + 26;
        const lx = WING.x0 * TILE + 12, ly = (WING.y0 - 1) * TILE + (TILE - 20) / 2;
        ctx.fillStyle = 'rgba(20,23,27,0.92)';
        ctx.beginPath(); ctx.roundRect(lx, ly, lw, 20, 6); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(lx + 0.5, ly + 0.5, lw - 1, 19, 6); ctx.stroke();
        // a shape per state as well as a colour, so it reads without colour: circle = standing by, triangle = working, diamond = waiting for you, dash = offline
        ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 2;
        const gx = lx + 11, gy = ly + 10;
        ctx.beginPath();
        if (p.wingState === 'idle') ctx.arc(gx, gy, 3.8, 0, Math.PI * 2);
        else if (p.wingState === 'working') { ctx.moveTo(gx - 3.6, gy - 4); ctx.lineTo(gx + 4.4, gy); ctx.lineTo(gx - 3.6, gy + 4); ctx.closePath(); }
        else if (p.wingState === 'needs') { ctx.moveTo(gx, gy - 4.6); ctx.lineTo(gx + 4.2, gy); ctx.lineTo(gx, gy + 4.6); ctx.lineTo(gx - 4.2, gy); ctx.closePath(); }
        else { ctx.moveTo(gx - 4, gy); ctx.lineTo(gx + 4, gy); }
        if (p.wingState === 'offline') ctx.stroke(); else ctx.fill();
        ctx.fillStyle = '#e6e8eb';
        ctx.fillText(label, lx + 20, ly + 10.5);
        ctx.restore();
      }

      // the huddle bell on the lounge floor: it swings while it rings
      if (p.agents && p.agents.length > 0) {
        const ringing = Date.now() < bellUntil;
        ctx.save();
        ctx.translate(BELL.x * TILE, BELL.y * TILE - 6);
        if (ringing) ctx.rotate(Math.sin(now / 55) * 0.35);
        ctx.font = '20px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔔', 0, 0);
        ctx.restore();
      }

      for (const pet of petRegistry.values() as Iterable<PetState>) if (pet.ball) drawBall(ctx, pet.ball, now);
      petFx.current = petFx.current.filter((f) => now - f.born < 1500);
      for (const f of petFx.current) {
        const age = (now - f.born) / 1500;
        ctx.save();
        ctx.globalAlpha = 1 - age;
        ctx.font = '18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.e, f.x * TILE + Math.sin(age * 8) * 4, f.y * TILE - age * 34);
        ctx.restore();
      }

      // "find me": rings spreading out from my avatar and a tag over it
      if (now - pulseAt.current < 2600) {
        const age = (now - pulseAt.current) / 2600;
        const px0 = me.x * TILE;
        const py0 = me.y * TILE;
        ctx.save();
        for (let k = 0; k < 3; k++) {
          const ph = ((age * 3 + k / 3) % 1);
          ctx.strokeStyle = `rgba(250,204,21,${((1 - ph) * (1 - age * 0.6)).toFixed(3)})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(px0, py0 - 4, 14 + ph * 70, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = Math.min(1, (1 - age) * 2.2);
        ctx.font = '800 12px system-ui, sans-serif';
        const lab = 'You are here';
        const lw = ctx.measureText(lab).width + 22;
        const by = py0 - 62 + Math.sin(now / 160) * 3;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.roundRect(px0 - lw / 2, by - 12, lw, 24, 12);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(px0 - 6, by + 11);
        ctx.lineTo(px0, by + 19);
        ctx.lineTo(px0 + 6, by + 11);
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lab, px0, by + 0.5);
        ctx.restore();
      }

      // something to press F on? show a little prompt over it
      if (p.riding && !p.editing) {
        ctx.save();
        ctx.font = '700 10px system-ui, sans-serif';
        const lab = 'F  Get off';
        const lw = ctx.measureText(lab).width + 16;
        const gx = me.x * TILE;
        const gy = me.y * TILE - 66;
        ctx.fillStyle = 'rgba(15,23,42,0.82)';
        ctx.beginPath();
        ctx.roundRect(gx - lw / 2, gy - 9, lw, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lab, gx, gy + 0.5);
        ctx.restore();
      }
      const nearIt = p.editing || p.riding || sitRef.current ? null : nearestInteractive(p.items, me.x, me.y);
      if ((nearIt?.id ?? null) !== (nearRef.current?.id ?? null)) { nearRef.current = nearIt; p.onNear(nearIt); }
      // everything you can use around you gets a faint dashed outline, so you can see what is accessible; the one the F is for glows
      if (!p.editing && !p.riding && !sitRef.current) {
        for (const it of p.items) {
          if (!INTERACTIVE[it.t] || SEAT_TYPES.includes(it.t) || it.id === nearIt?.id) continue;
          const zs = itemSize(it);
          const dx = Math.max(it.x - me.x, 0, me.x - (it.x + zs.w));
          const dy = Math.max(it.y - me.y, 0, me.y - (it.y + zs.h));
          const dd = Math.hypot(dx, dy);
          if (dd > 4.5) continue;
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.lineDashOffset = -now / 120;
          ctx.strokeStyle = `rgba(251,191,36,${0.55 * (1 - dd / 4.5)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(it.x * TILE - 2, it.y * TILE - 2, zs.w * TILE + 4, zs.h * TILE + 4, 7);
          ctx.stroke();
          ctx.restore();
        }
      }
      if (nearIt) {
        const sz = itemSize(nearIt);
        // the one the F is for: a bright glow round it
        ctx.save();
        ctx.fillStyle = `rgba(251,191,36,${0.1 + Math.sin(now / 240) * 0.04})`;
        ctx.beginPath();
        ctx.roundRect(nearIt.x * TILE - 3, nearIt.y * TILE - 3, sz.w * TILE + 6, sz.h * TILE + 6, 8);
        ctx.fill();
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -now / 80;
        ctx.strokeStyle = `rgba(251,191,36,${0.8 + Math.sin(now / 240) * 0.2})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      // a pet close by (and nothing else to press F on): F makes it follow me, or stay
      nearPetRef.current = null;
      if (!nearIt && !p.editing && !p.riding && !sitRef.current) {
        let bp: PetState | null = null;
        let bpd = 1.7;
        for (const pet of petRegistry.values()) { const d = Math.hypot(pet.x - me.x, pet.y - me.y); if (d < bpd) { bpd = d; bp = pet; } }
        if (bp) {
          nearPetRef.current = bp.id;
          ctx.save();
          ctx.font = '700 10px system-ui, sans-serif';
          const lab = bp.mode === 'follow' ? 'Stay here' : 'Follow me';
          const lw = ctx.measureText(lab).width + 16;
          const gx = bp.x * TILE;
          const gy = bp.y * TILE - 30 + Math.sin(now / 280) * 2;
          ctx.fillStyle = 'rgba(15,23,42,0.88)';
          ctx.beginPath(); ctx.roundRect(gx - lw / 2, gy - 9, lw, 18, 9); ctx.fill();
          ctx.fillStyle = '#fbbf24';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(lab, gx, gy + 0.5);
          ctx.restore();
        }
      }

      // a sticky note (or a gift) by the door of my office when somebody has left me something
      if (p.noteDesks) {
        for (const z of p.map.zones) {
          const nd = p.noteDesks[z.id];
          if (!nd) continue;
          const nx = (z.x + 0.9) * TILE, ny = (z.y + z.h - 1.1) * TILE + Math.sin(now / 420 + z.x) * 2;
          ctx.save();
          ctx.translate(nx, ny);
          ctx.rotate(-0.12);
          ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(2, 3, 20, 20);
          ctx.fillStyle = '#fde047'; ctx.fillRect(0, 0, 20, 20);
          ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(20, 14); ctx.lineTo(20, 20); ctx.fill();
          ctx.fillStyle = 'rgba(15,23,42,0.45)'; ctx.fillRect(3, 5, 12, 1.5); ctx.fillRect(3, 9, 10, 1.5); ctx.fillRect(3, 13, 7, 1.5);
          ctx.restore();
          if (nd.gift) { ctx.font = '15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(nd.gift, nx + 24, ny + 4); }
          if (nd.n > 1) { ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(nx + 20, ny, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '700 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(nd.n), nx + 20, ny + 0.5); }
        }
      }
      const stageZone = p.map.zones.find((z) => z.id === 'stage');
      const onStage = !!stageZone && people.some((q) => q.x >= stageZone.x && q.x < stageZone.x + stageZone.w && q.y >= stageZone.y && q.y < stageZone.y + stageZone.h);
      drawLighting(ctx, p.map, p.items.filter(onScreen), theme, now, onStage);
      // the executive building glows in the colour of what the agents are doing (everybody sees this); and, for the owner who sees the agents, each agent that is working, talking
      // or meeting glows softly on the floor, and two who are talking are joined by a thin line of light
      if (p.wingState && p.map.zones.some((z) => z.id === 'execwing')) {
        const base = WING_COLOR[p.wingState];
        const pulse = p.wingState === 'working' || p.wingState === 'needs' ? 0.6 + 0.4 * Math.sin(now / 2400) : p.wingState === 'offline' ? 0.25 : 0.55;
        ctx.save();
        // a wide soft halo first, then a thick bright core line on top, so the status colour is easy to see from far away
        ctx.strokeStyle = base; ctx.shadowColor = base; ctx.shadowBlur = 46 * pulse + 24; ctx.globalAlpha = 0.45 * pulse + 0.3; ctx.lineWidth = 14;
        ctx.strokeRect(32 * TILE - 2, 11 * TILE - 24, 30 * TILE + 4, 21 * TILE + 26);
        ctx.shadowBlur = 20 * pulse + 10; ctx.globalAlpha = 1; ctx.lineWidth = 6;
        ctx.strokeRect(32 * TILE - 2, 11 * TILE - 24, 30 * TILE + 4, 21 * TILE + 26);
        // a thin near-white centre makes the line look lit from inside
        ctx.shadowBlur = 0; ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.55; ctx.lineWidth = 2;
        ctx.strokeRect(32 * TILE - 2, 11 * TILE - 24, 30 * TILE + 4, 21 * TILE + 26);
        ctx.restore();
      }
      // (the agents themselves never glow: what they are doing shows in the rings of the office, in their status ring and in their speech bubbles)
      drawZoneLabels(ctx, p.map.zones.filter((z) => z.x + z.w >= view.x0 && z.x <= view.x1 && z.y + z.h >= view.y0 && z.y <= view.y1), theme);

      // edit mode: grid, the build area and a preview of what is about to be placed
      if (p.editing) {
        const b = p.editArea ?? p.map.buildArea;
        ctx.strokeStyle = 'rgba(99,102,241,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = b.x; x <= b.x + b.w; x++) { ctx.moveTo(x * TILE, b.y * TILE); ctx.lineTo(x * TILE, (b.y + b.h) * TILE); }
        for (let y = b.y; y <= b.y + b.h; y++) { ctx.moveTo(b.x * TILE, y * TILE); ctx.lineTo((b.x + b.w) * TILE, y * TILE); }
        ctx.stroke();
        const hv = hover.current;
        if (p.held) {
          // the piece being carried: its old spot is dashed, and an outline follows the pointer
          const sz = itemSize(p.held.item);
          ctx.save();
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = 'rgba(245,158,11,0.95)';
          ctx.lineWidth = 2;
          ctx.strokeRect(p.held.item.x * TILE + 1, p.held.item.y * TILE + 1, sz.w * TILE - 2, sz.h * TILE - 2);
          ctx.restore();
          if (hv) {
            const ok = p.ghost(hv).ok;
            const gx = (hv.x - p.held.dx) * TILE, gy = (hv.y - p.held.dy) * TILE;
            ctx.globalAlpha = 0.72;
            drawItems(ctx, [{ ...p.held.item, x: hv.x - p.held.dx, y: hv.y - p.held.dy }], theme, now);
            ctx.globalAlpha = 1;
            ctx.fillStyle = ok ? 'rgba(34,197,94,0.28)' : 'rgba(239,68,68,0.34)';
            ctx.fillRect(gx, gy, sz.w * TILE, sz.h * TILE);
            ctx.strokeStyle = ok ? 'rgba(34,197,94,0.95)' : 'rgba(239,68,68,0.95)';
            ctx.lineWidth = 2;
            ctx.strokeRect(gx + 1, gy + 1, sz.w * TILE - 2, sz.h * TILE - 2);
          }
        } else if (hv && p.tool === 'move') {
          const res = p.ghost(hv);
          ctx.fillStyle = res.ok ? 'rgba(245,158,11,0.3)' : 'rgba(148,163,184,0.18)';
          ctx.fillRect(hv.x * TILE, hv.y * TILE, TILE, TILE);
        } else if (hv && p.tool) {
          const res = p.ghost(hv);
          ctx.fillStyle = p.tool === 'erase' ? 'rgba(239,68,68,0.35)' : res.ok ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)';
          ctx.fillRect(hv.x * TILE, hv.y * TILE, TILE, TILE);
        }
      }
      } catch (err) {
        if (!drawFailed.current) { drawFailed.current = true; console.error('office draw failed', err); }
      }
      ctx.restore();
      {
        const wall = Date.now();
        const sky = skyState(p.timeMode, wall);
        const season = seasonFor(p.seasonMode, wall);
        const rain = rainFor(p.seasonMode, season, wall);
        const bolt = lightning(rain, wall);
        if (bolt.id !== lastBolt.current) {
          if (bolt.id >= 0) ambient.thunder();
          lastBolt.current = bolt.id;
        }
        ambient.setWeather(rain, season === 'harmattan' ? 1 : 0);
        drawSky(ctx, w, h, sky, season, rain, bolt.strength, now);
      }
      drawVignette(ctx, w, h, p.dark);
      // the minimap: the whole campus in a corner, with the rooms, everyone, and what you can see; click it to walk there
      if (!p.editing && miniOn.current && w > 560 && p.map.w * p.map.h > 1500) {
        const mw = Math.min(210, Math.round(w * 0.2));
        const mh = Math.round(mw * (p.map.h / p.map.w));
        const mx0 = 14, my0 = 14;
        miniRect.current = { x: mx0, y: my0, w: mw, h: mh };
        const key = p.map.w + 'x' + p.map.h + ':' + p.items.length + ':' + p.map.zones.length + ':' + (p.dark ? 1 : 0);
        if (!miniPic.current || miniPic.current.key !== key) {
          const cv = document.createElement('canvas');
          cv.width = mw * 2; cv.height = mh * 2;
          const c2 = cv.getContext('2d')!;
          const k2 = (mw * 2) / p.map.w;
          const FLOORS: Record<string, string> = { wood: '#d8c3a0', grass: '#7bb35f', stone: '#c3c8cf', gray: '#aab2bd', carpet: '#9aa0e0', sand: '#ecdca6', scifi: '#0f1a2e' };
          c2.fillStyle = '#7bb35f';
          c2.fillRect(0, 0, cv.width, cv.height);
          for (const z of p.map.zones) {
            if (z.floor) { c2.fillStyle = FLOORS[z.floor] ?? '#d8c3a0'; c2.fillRect(z.x * k2, z.y * k2, z.w * k2, z.h * k2); }
            if (z.kind === 'meeting' || z.kind === 'lounge') { c2.fillStyle = z.kind === 'meeting' ? 'rgba(99,102,241,0.28)' : 'rgba(245,158,11,0.3)'; c2.fillRect(z.x * k2, z.y * k2, z.w * k2, z.h * k2); }
          }
          for (const it of p.items) {
            if (it.t === 'pond' || it.t === 'sea' || it.t === 'waterfall') { const sz = itemSize(it); c2.fillStyle = '#5aa9e6'; c2.fillRect(it.x * k2, it.y * k2, sz.w * k2, sz.h * k2); }
            else if (it.t === 'sand') { const sz = itemSize(it); c2.fillStyle = '#ecdca6'; c2.fillRect(it.x * k2, it.y * k2, sz.w * k2, sz.h * k2); }
            else if (it.t === 'tree' || it.t === 'palm' || it.t === 'pinetree') { c2.fillStyle = '#2f7d4a'; c2.fillRect(it.x * k2, it.y * k2, Math.max(1.6, k2), Math.max(1.6, k2)); }
          }
          c2.fillStyle = '#475569';
          for (let y = 0; y < p.map.h; y++) for (let x = 0; x < p.map.w; x++) if (p.map.walls[y][x]) c2.fillRect(x * k2, y * k2, Math.max(1, k2), Math.max(1, k2));
          c2.font = '700 ' + Math.max(7, Math.round(k2 * 2.2)) + 'px system-ui, sans-serif';
          c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillStyle = 'rgba(15,23,42,0.75)';
          for (const z of p.map.zones) if ((z.kind === 'meeting' || z.kind === 'lounge') && z.w * k2 > 30) c2.fillText(z.name.length > 14 ? z.name.slice(0, 13) + '.' : z.name, (z.x + z.w / 2) * k2, (z.y + z.h / 2) * k2);
          miniPic.current = { key, canvas: cv };
        }
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = 'rgba(15,23,42,0.55)';
        ctx.beginPath(); ctx.roundRect(mx0 - 4, my0 - 4, mw + 8, mh + 8, 10); ctx.fill();
        ctx.save();
        ctx.beginPath(); ctx.roundRect(mx0, my0, mw, mh, 7); ctx.clip();
        ctx.drawImage(miniPic.current.canvas, mx0, my0, mw, mh);
        const ks = mw / p.map.w;
        // what the screen shows right now
        const cm = cam.current;
        const vx = (-cm.ox / (TILE * cm.scale)) * ks, vy = (-cm.oy / (TILE * cm.scale)) * ks;
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.2;
        ctx.strokeRect(mx0 + vx, my0 + vy, (w / (TILE * cm.scale)) * ks, (h / (TILE * cm.scale)) * ks);
        const whoM = new Map(p.roster.map((q) => [q.id, q]));
        for (const [id, pm] of p.peers.current) {
          const info = whoM.get(id);
          if (!info || info.uid === p.me.uid || (info.spaceId && info.spaceId !== p.spaceId)) continue;
          ctx.fillStyle = '#ff8a3d';
          ctx.beginPath(); ctx.arc(mx0 + pm.x * ks, my0 + pm.y * ks, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        const mm = meRef.current;
        const pulse = 3 + Math.sin(now / 260) * 0.9;
        ctx.strokeStyle = 'rgba(250,204,21,0.8)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(mx0 + mm.x * ks, my0 + mm.y * ks, pulse + 1.5, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(mx0 + mm.x * ks, my0 + mm.y * ks, 3, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.restore();
      } else miniRect.current = null;
      perf.workMs += ((performance.now() - work0) - perf.workMs) * 0.1;
    };
    raf = requestAnimationFrame(frame);

    // Ctrl + Alt + P: a small readout of how the Office is running here (made outside React, so it costs nothing when hidden)
    let hud: { el: HTMLElement; update: () => void } | null = null;
    let hudTimer = 0;
    let hudHide = 0;
    const closeHud = () => { window.clearTimeout(hudHide); if (hud) { hud.el.remove(); hud = null; window.clearInterval(hudTimer); } };
    // it goes away by itself a few seconds after it opened, unless the pointer is resting on it (then it waits until the pointer leaves)
    const armHud = (ms: number) => { window.clearTimeout(hudHide); hudHide = window.setTimeout(closeHud, ms); };
    const toggleHud = () => {
      if (hud) { closeHud(); return; }
      hud = createHud();
      hud.el.style.pointerEvents = 'auto';
      hud.el.addEventListener('mouseenter', () => window.clearTimeout(hudHide));
      hud.el.addEventListener('mouseleave', () => armHud(2500));
      document.body.appendChild(hud.el);
      hudTimer = window.setInterval(() => hud?.update(), 500);
      armHud(HUD_SHOW_MS);
    };
    const hudKey = (e: KeyboardEvent) => { if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); toggleHud(); } };
    window.addEventListener('keydown', hudKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', hudKey);
      closeHud();
      ro.disconnect();
      canvas.removeEventListener('mousemove', move);
      canvas.removeEventListener('mouseleave', leave);
      canvas.removeEventListener('mousedown', down);
      canvas.removeEventListener('mouseup', up);
      canvas.removeEventListener('dblclick', dbl);
      canvas.removeEventListener('touchstart', tStart);
      canvas.removeEventListener('touchmove', tMove);
      canvas.removeEventListener('touchend', tEnd);
      canvas.removeEventListener('touchcancel', tEnd);
      canvas.removeEventListener('contextmenu', ctxMenu);
    };
  }, []);

  return <canvas ref={canvasRef} className="h-full w-full touch-none select-none outline-none" style={{ cursor: props.editing ? 'crosshair' : 'grab' }} />;
}
