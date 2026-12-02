// The agents' office in real 3D (WebGL, three.js, loaded only when you open it). A cutaway building you can orbit and zoom: solid back walls, a roof that closes when you zoom out, real lights and
// soft shadows, curved furniture (a round boardroom table, a curved kitchen bar, round rugs), a staircase up to a gallery, glass, and people who walk, sit, use the toilet, make coffee, rest on the
// sofa, visit Hale in his office and meet in the boardroom. It runs the same agent simulation as the office map, so what they do here is what they do there.
// Everyone can open it; only the owner (who can see the agents) sees them.
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type * as THREE_NS from 'three';
import type { Item, MapDef } from './world/types';
import { ITEM_DEFS, buildSolid } from './world/world';
import { agentAvatar, assignSeats, deskStand, deskWalkable, initAgentSim, meetingSpots, sortAgents, statusDot, stepAgent, type AgentCtx, type AgentInfo, type AgentSim } from './world/agents';
import { WING_COLOR, WING_LABEL, type WingState } from './world/wingGlow';
import type { Roof } from './world/buildings';

const X0 = 32, Y0 = 11, GW = 30, GH = 21;     // the suite on the map, in tiles (1 tile = 1 metre here)
const WALL = 3.2;
export interface Office3DProps { map: MapDef; items: Item[]; agents: AgentInfo[]; wingState: WingState | null; /** why each agent has somewhere to walk (to a colleague who wrote to them, or to the owner): the same as on the map, owner only */ intents?: AgentCtx['intents']; onClose: () => void }
export type { Roof };

export default function AgentOffice3D({ map, items, agents, wingState, intents, onClose }: Office3DProps) {
  const host = useRef<HTMLDivElement | null>(null);
  const live = useRef({ agents, wingState, intents });
  live.current = { agents, wingState, intents };

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import('three');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      const { RoundedBoxGeometry } = await import('three/examples/jsm/geometries/RoundedBoxGeometry.js');
      if (disposed || !host.current) return;
      const el = host.current;

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      el.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#10141a');
      scene.fog = new THREE.Fog('#10141a', 70, 140);
      const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 300);
      const controls = new OrbitControls(camera, renderer.domElement);
      const target = new THREE.Vector3(GW / 2, 0.5, GH / 2);
      controls.target.copy(target); controls.enableDamping = true; controls.dampingFactor = 0.08;
      controls.minDistance = 10; controls.maxDistance = 100; controls.maxPolarAngle = Math.PI / 2.15; controls.minPolarAngle = 0.25;
      camera.position.set(GW * 0.9, 36, GH * 1.95);
      controls.update();

      // light: a soft sky, a warm sun with shadows, and a few warm lamps inside
      scene.add(new THREE.HemisphereLight('#cfe0ff', '#3a3228', 0.85));
      const sun = new THREE.DirectionalLight('#fff1dc', 2.1);
      sun.position.set(GW * 0.2, 30, -GH * 0.3); sun.target.position.set(GW / 2, 0, GH / 2);
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      const sc = sun.shadow.camera as THREE_NS.OrthographicCamera; sc.left = -26; sc.right = 26; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 90; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
      scene.add(sun, sun.target);
      for (const [lx, lz] of [[6, 4], [GW - 5, GH - 5], [GW * 0.5, GH * 0.45]] as const) { const pl = new THREE.PointLight('#ffd9a0', 24, 16, 1.6); pl.position.set(lx, 2.8, lz); scene.add(pl); }

      // materials
      const std = (color: string, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
      const M = {
        plaster: std('#e4e0d8', 0.9), plasterDark: std('#cfcac1', 0.9), oak: std('#b88f62', 0.55), walnut: std('#6b4a32', 0.5), carpet: std('#2d343d', 0.95), carpetBoard: std('#3a4558', 0.95),
        tile: std('#cfd3d8', 0.35), white: std('#f1f2f4', 0.4), steel: std('#9aa3ad', 0.35, 0.8), black: std('#1b2027', 0.4), fabric: std('#4a5b88', 0.9), fabric2: std('#7a8a6a', 0.9),
        leaf: std('#3f7d4e', 0.8), leaf2: std('#5a9d66', 0.8), pot: std('#9a5b3c', 0.7), screen: new THREE.MeshStandardMaterial({ color: '#0e1218', emissive: '#2f6fb5', emissiveIntensity: 0.9, roughness: 0.3 }),
        glass: new THREE.MeshPhysicalMaterial({ color: '#bcd8ee', roughness: 0.05, transmission: 0, transparent: true, opacity: 0.32, metalness: 0.1 }), red: std('#b6382f', 0.5), blue: std('#3b82c4', 0.5), wood2: std('#c9a878', 0.55),
      };
      const mesh = (g: THREE_NS.BufferGeometry, m: THREE_NS.Material, x = 0, y = 0, z = 0, shadow = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o; };
      const box = (w: number, h: number, d: number, m: THREE_NS.Material, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
      const rbox = (w: number, h: number, d: number, m: THREE_NS.Material, x = 0, y = 0, z = 0, r = 0.04) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y + h / 2, z);
      const cyl = (rt: number, rb: number, h: number, m: THREE_NS.Material, x = 0, y = 0, z = 0, seg = 28) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y + h / 2, z);

      const tx = (lx: number) => lx, tz = (ly: number) => ly;      // a tile (local) → world
      const toLocal = (x: number, y: number) => ({ lx: x - X0, ly: y - Y0 });

      // floors, per room
      const floorPlane = (x0: number, y0: number, x1: number, y1: number, m: THREE_NS.Material) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 1, y1 - y0 + 1), m); p.rotation.x = -Math.PI / 2; p.position.set(x0 - X0 + (x1 - x0 + 1) / 2, 0.001, y0 - Y0 + (y1 - y0 + 1) / 2); p.receiveShadow = true; scene.add(p); };
      const grid = (base: string, line: string) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.strokeStyle = line; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
      const tex = (base: string, line: string, w: number, h: number) => { const t = grid(base, line); t.repeat.set(w, h); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); };
      floorPlane(32, 11, 61, 31, tex('#2c333c', '#262c34', GW, GH));
      floorPlane(54, 11, 61, 18, tex('#b88f62', '#a9835a', 8, 8));
      floorPlane(32, 24, 38, 31, tex('#b88f62', '#a9835a', 7, 8));
      floorPlane(39, 24, 49, 31, tex('#cfd3d8', '#bfc4ca', 11, 8));
      floorPlane(50, 24, 61, 31, tex('#3a4558', '#343e4f', 12, 8));

      // walls: thin walls along each run; the two back walls (north and west) stand tall and show windows, the near walls are cut down so you can see in
      const wallGroups = { north: new THREE.Group(), south: new THREE.Group(), west: new THREE.Group(), east: new THREE.Group(), inner: new THREE.Group() };
      Object.values(wallGroups).forEach((g) => scene.add(g));
      const wallAt = (x: number, y: number) => !!map.walls[y]?.[x];
      for (let ly = 0; ly < GH; ly++) for (let lx = 0; lx < GW; lx++) {
        const x = lx + X0, y = ly + Y0; if (!wallAt(x, y)) continue;
        const hE = wallAt(x + 1, y), hW = wallAt(x - 1, y), hN = wallAt(x, y - 1), hS = wallAt(x, y + 1);
        const grp = y === Y0 ? wallGroups.north : y === Y0 + GH - 1 ? wallGroups.south : x === X0 ? wallGroups.west : x === X0 + GW - 1 ? wallGroups.east : wallGroups.inner;
        const m = grp === wallGroups.inner ? M.plasterDark : M.plaster;
        const cx = lx + 0.5, cz = ly + 0.5;
        if (hE || hW || !(hN || hS)) { const w = 1 + (hE ? 0 : 0), part = box(w, WALL, 0.28, m, cx, 0, cz); grp.add(part); }
        if (hN || hS) grp.add(box(0.28, WALL, 1, m, cx, 0, cz));
        if (grp === wallGroups.north && lx % 3 === 1 && !hN) { const win = mesh(new THREE.PlaneGeometry(1.6, 1.3), new THREE.MeshStandardMaterial({ color: '#cfe6ff', emissive: '#8fc0f0', emissiveIntensity: 0.7 }), cx, 1.7, cz + 0.15, false); grp.add(win); }
      }
      // the west wall along its whole length (the open floor has none on the map): doorways to the courtyard stay open
      for (let ly = 1; ly < GH; ly++) { const door = (ly >= 4 && ly <= 6) || ly === 16 || ly === 17; if (door || wallAt(X0, ly + Y0)) continue; wallGroups.west.add(box(0.28, WALL, 1, M.plaster, 0.5, 0, ly + 0.5)); if (ly % 3 === 1 && ly < GH - 2) wallGroups.west.add(mesh(new THREE.PlaneGeometry(1.6, 1.3), new THREE.MeshStandardMaterial({ color: '#cfe6ff', emissive: '#8fc0f0', emissiveIntensity: 0.7 }), 0.65, 1.7, ly + 0.5, false)); }
      wallGroups.west.children.forEach((c) => { if (c instanceof THREE.Mesh && c.geometry instanceof THREE.PlaneGeometry) c.rotation.y = Math.PI / 2; });
      // skirting along the inner walls
      for (const g of Object.values(wallGroups)) g.children.forEach((c) => { c.castShadow = true; });

      // curved glass: the boardroom's north-east corner is a half-round glass bay
      const bay = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2.6, 36, 1, true, Math.PI * 0.5, Math.PI), M.glass); bay.position.set(GW - 3.2, 1.3, 20.6); bay.material.side = THREE.DoubleSide; scene.add(bay);

      // a staircase and a gallery: stairs up the west side of the open floor to a landing along the north wall, with a glass balustrade
      const stairs = new THREE.Group(); scene.add(stairs);
      const STEPS = 14, RISE = 0.18, RUN = 0.3, SW = 1.5;
      for (let i = 0; i < STEPS; i++) stairs.add(rbox(SW, RISE, RUN, M.oak, 1.4, i * RISE, 3.1 + i * RUN, 0.015), rbox(SW, 0.02, RUN, M.black, 1.4, i * RISE + RISE - 0.02, 3.1 + i * RUN, 0.005));
      const top = STEPS * RISE;
      stairs.add(rbox(4.2, 0.2, 3.2, M.oak, 3.1, top - 0.2, 7.9 + 0.0 - 4.0 + 0.0, 0.03));
      const rail = (x0: number, z0: number, x1: number, z1: number, y: number, h = 0.95) => { const len = Math.hypot(x1 - x0, z1 - z0); const g = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.03), M.glass); g.position.set((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2); g.rotation.y = -Math.atan2(z1 - z0, x1 - x0); g.castShadow = false; stairs.add(g); stairs.add(mesh(new THREE.BoxGeometry(len, 0.04, 0.05), M.steel, (x0 + x1) / 2, y + h, (z0 + z1) / 2, false).rotateY(-Math.atan2(z1 - z0, x1 - x0))); };
      rail(0.65, 3.1, 0.65, 3.1 + STEPS * RUN, 0.0); rail(2.15, 3.1, 2.15, 3.1 + STEPS * RUN, 0.0);

      // furniture
      const furniture = new THREE.Group(); scene.add(furniture);
      const place = (o: THREE_NS.Object3D, it: Item, w: number, d: number) => { o.position.x += it.x - X0 + w / 2; o.position.z += it.y - Y0 + d / 2; furniture.add(o); return o; };
      const spots: THREE_NS.Vector3[] = [];
      void spots;
      for (const it of items) {
        if (it.x < X0 || it.x > X0 + GW || it.y < Y0 || it.y > Y0 + GH) continue;
        const def = ITEM_DEFS[it.t]; if (!def || it.t === 'wallslab') continue;
        const rot = (it.r ?? 0) % 2 === 1; const w = rot ? def.h : def.w, d = rot ? def.w : def.h;
        const g = new THREE.Group(); const rotY = -((it.r ?? 0) * Math.PI) / 2;
        const add = (o: THREE_NS.Object3D) => g.add(o);
        switch (it.t) {
          case 'desk': add(rbox(w - 0.05, 0.05, d - 0.05, M.wood2, 0, 0.72, 0, 0.02)); for (const [px, pz] of [[-0.9, -0.3], [0.9, -0.3], [-0.9, 0.3], [0.9, 0.3]]) add(box(0.05, 0.72, 0.05, M.steel, px * (w / 2 - 0.1) / 0.9, 0, pz)); break;
          case 'computer': add(rbox(0.5, 0.32, 0.03, M.screen, 0, 0.9, -0.15, 0.01)); add(box(0.05, 0.14, 0.05, M.steel, 0, 0.74, -0.15)); add(rbox(0.38, 0.015, 0.14, M.black, 0, 0.745, 0.08, 0.005)); break;
          case 'dualmonitor': for (const px of [-0.28, 0.28]) { add(rbox(0.5, 0.32, 0.03, M.screen, px, 0.9, -0.15, 0.01)); add(box(0.05, 0.14, 0.05, M.steel, px, 0.74, -0.15)); } break;
          case 'ultrawide': add(rbox(0.9, 0.3, 0.03, M.screen, 0, 0.9, -0.15, 0.01)); add(box(0.05, 0.14, 0.05, M.steel, 0, 0.74, -0.15)); break;
          case 'papers': add(box(0.3, 0.012, 0.22, M.white, 0, 0.745, 0)); break;
          case 'mug': add(cyl(0.05, 0.045, 0.09, M.white, 0, 0.745, 0, 16)); break;
          case 'laptop': add(rbox(0.34, 0.02, 0.23, M.steel, 0, 0.745, 0.05, 0.01)); add(rbox(0.34, 0.22, 0.012, M.black, 0, 0.76, -0.07, 0.005)); break;
          case 'globe': add(mesh(new THREE.SphereGeometry(0.12, 20, 16), M.blue, 0, 0.9, 0)); add(cyl(0.015, 0.015, 0.12, M.steel, 0, 0.745, 0, 8)); break;
          case 'chair': add(cyl(0.22, 0.24, 0.07, M.black, 0, 0.42, 0)); add(rbox(0.46, 0.08, 0.46, M.black, 0, 0.46, 0, 0.03)); add(rbox(0.44, 0.5, 0.07, M.black, 0, 0.55, 0.22, 0.03)); add(cyl(0.025, 0.025, 0.4, M.steel, 0, 0.05, 0, 8)); add(cyl(0.22, 0.22, 0.02, M.steel, 0, 0.03, 0, 5)); break;
          case 'plant': case 'flowers': case 'monstera': case 'tree': case 'palm': add(cyl(0.2, 0.15, 0.32, M.pot, 0, 0, 0, 20)); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; add(mesh(new THREE.SphereGeometry(0.2 + (i % 3) * 0.03, 12, 10), i % 2 ? M.leaf : M.leaf2, Math.cos(a) * 0.14, 0.62 + (i % 3) * 0.16, Math.sin(a) * 0.14)); } break;
          case 'lamp': add(cyl(0.015, 0.015, 1.55, M.steel, 0, 0, 0, 8)); add(cyl(0.19, 0.12, 0.2, new THREE.MeshStandardMaterial({ color: '#f6e6b8', emissive: '#f6d98a', emissiveIntensity: 0.9 }), 0, 1.5, 0, 20)); add(cyl(0.14, 0.16, 0.03, M.steel, 0, 0, 0, 20)); break;
          case 'sofa': case 'loveseat': case 'armchair': { const long = Math.max(def.w, def.h), shortS = Math.min(def.w, def.h) || 1; add(rbox(long, 0.42, shortS * 0.95, M.fabric, 0, 0.05, 0, 0.1)); add(rbox(long, 0.55, 0.22, M.fabric, 0, 0.3, shortS * 0.36, 0.09)); add(rbox(0.22, 0.34, shortS * 0.9, M.fabric, -long / 2 + 0.11, 0.3, 0, 0.08)); add(rbox(0.22, 0.34, shortS * 0.9, M.fabric, long / 2 - 0.11, 0.3, 0, 0.08)); for (let i = 0; i < Math.max(1, Math.round(long)); i++) add(rbox(long / Math.max(1, Math.round(long)) - 0.06, 0.14, shortS * 0.6, M.fabric2, -long / 2 + (i + 0.5) * (long / Math.max(1, Math.round(long))), 0.46, -0.06, 0.06)); break; }
          case 'coffeetable': case 'sidetable': add(rbox(def.w * 0.95, 0.05, def.h * 0.9, M.walnut, 0, 0.38, 0, 0.02)); for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(box(0.04, 0.38, 0.04, M.black, px * (def.w * 0.45 - 0.05), 0, pz * (def.h * 0.4 - 0.05))); break;
          case 'table': case 'conference': case 'longtable': case 'worktable': add(rbox(w * 0.96, 0.07, d * 0.92, M.walnut, 0, 0.7, 0, 0.03)); add(rbox(w * 0.8, 0.7, 0.12, M.black, 0, 0, 0, 0.02)); break;
          case 'roundtable': add(cyl(0.7, 0.7, 0.06, M.white, 0, 0.72, 0, 40)); add(cyl(0.06, 0.1, 0.72, M.steel, 0, 0, 0, 12)); add(cyl(0.3, 0.3, 0.03, M.steel, 0, 0, 0, 24)); break;
          case 'stool': case 'barstool': add(cyl(0.18, 0.18, 0.06, M.blue, 0, 0.5, 0, 24)); add(cyl(0.025, 0.025, 0.5, M.steel, 0, 0, 0, 8)); add(cyl(0.18, 0.18, 0.02, M.steel, 0, 0, 0, 20)); break;
          case 'whiteboard': add(rbox(def.w * 0.95, 1.0, 0.04, M.white, 0, 1.0, 0, 0.01)); add(rbox(def.w * 0.95 + 0.04, 0.03, 0.05, M.steel, 0, 0.99, 0, 0.01)); break;
          case 'tv': add(rbox(def.w * 0.95, 0.62, 0.05, M.screen, 0, 1.15, 0, 0.01)); break;
          case 'frame': add(rbox(0.7, 0.55, 0.04, M.walnut, 0, 1.3, 0, 0.01)); break;
          case 'noticeboard': add(rbox(def.w * 0.95, 0.8, 0.04, M.wood2, 0, 1.2, 0, 0.01)); break;
          case 'shelf': add(rbox(def.w * 0.95, 2.1, 0.4, M.walnut, 0, 0, 0, 0.02)); for (let i = 0; i < 4; i++) { add(box(def.w * 0.9, 0.025, 0.36, M.wood2, 0, 0.35 + i * 0.5, 0.01)); for (let b = 0; b < 6; b++) add(box(0.06, 0.28, 0.2, std(['#c0392b', '#2e86c1', '#27ae60', '#d4ac0d', '#7d3c98', '#e67e22'][(b + i) % 6], 0.7), -def.w * 0.4 + b * 0.22, 0.37 + i * 0.5, 0.03)); } break;
          case 'fridge': add(rbox(0.78, 1.8, 0.7, M.white, 0, 0, 0, 0.04)); add(box(0.02, 0.5, 0.03, M.steel, 0.3, 1.1, 0.36)); break;
          case 'counter': case 'sink': add(rbox(def.w * 0.98, 0.88, 0.62, M.plasterDark, 0, 0, 0, 0.02)); add(rbox(def.w, 0.05, 0.66, M.white, 0, 0.88, 0, 0.015)); if (it.t === 'sink') { add(cyl(0.015, 0.015, 0.2, M.steel, 0, 0.93, -0.15, 8)); } break;
          case 'cooler': add(rbox(0.4, 0.95, 0.4, M.white, 0, 0, 0, 0.04)); add(cyl(0.17, 0.17, 0.45, M.blue, 0, 0.95, 0, 20)); break;
          case 'coffee': add(rbox(0.4, 0.55, 0.38, M.black, 0, 0.9, 0, 0.03)); add(rbox(0.5, 0.9, 0.5, M.plasterDark, 0, 0, 0, 0.02)); break;
          case 'vending': add(rbox(0.9, 1.9, 0.75, M.red, 0, 0, 0, 0.04)); add(box(0.7, 1.1, 0.02, new THREE.MeshStandardMaterial({ color: '#dfe9f5', emissive: '#bcd3ee', emissiveIntensity: 0.6 }), 0, 0.5, 0.38)); break;
          case 'toilet': add(rbox(0.38, 0.4, 0.55, M.white, 0, 0, 0.05, 0.12)); add(rbox(0.4, 0.4, 0.16, M.white, 0, 0.4, -0.25, 0.04)); add(cyl(0.2, 0.2, 0.03, M.white, 0, 0.4, 0.07, 24)); break;
          case 'bin': add(cyl(0.16, 0.13, 0.32, M.steel, 0, 0, 0, 16)); break;
          case 'mirror': add(rbox(0.7, 1.1, 0.03, new THREE.MeshStandardMaterial({ color: '#dff0fb', roughness: 0.05, metalness: 0.9 }), 0, 1.0, 0, 0.01)); break;
          case 'fishtank': add(rbox(def.w * 0.9, 0.6, 0.4, new THREE.MeshPhysicalMaterial({ color: '#6db3e0', transparent: true, opacity: 0.55, roughness: 0.1 }), 0, 0.9, 0, 0.02)); add(rbox(def.w * 0.95, 0.9, 0.45, M.walnut, 0, 0, 0, 0.02)); break;
          case 'dog': case 'cat': add(mesh(new THREE.CapsuleGeometry(0.1, 0.28, 6, 10), it.t === 'dog' ? std('#d9c6a3') : std('#e0903f'), 0, 0.2, 0).rotateZ(Math.PI / 2)); add(mesh(new THREE.SphereGeometry(0.09, 12, 10), it.t === 'dog' ? std('#d9c6a3') : std('#e0903f'), 0.22, 0.28, 0)); break;
          case 'rug': { const r = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(def.w, def.h) * 0.55, Math.min(def.w, def.h) * 0.55, 0.015, 48), std('#6b6aa6', 0.95)); r.position.y = 0.008; r.receiveShadow = true; g.add(r); break; }
          default: add(rbox(Math.max(0.3, w - 0.2), 0.5, Math.max(0.3, d - 0.2), std('#8a94a3', 0.7), 0, 0, 0, 0.03));
        }
        // desk things sit on their desk: the item's own tile; rotation applies around its centre
        g.rotation.y = rotY;
        const cxm = it.x - X0 + w / 2, czm = it.y - Y0 + d / 2;
        g.position.set(cxm, 0, czm);
        furniture.add(g);
      }
      void place;

      // the boardroom: a long oval table with curved ends, lit from above
      const bt = new THREE.Group(); bt.position.set(55.5 - X0, 0, 27.5 - Y0);
      bt.add(box(7.5, 0.06, 1.7, M.walnut, 0, 0.72, 0)); for (const sgn of [-1, 1]) bt.add(cyl(0.85, 0.85, 0.06, M.walnut, sgn * 3.75, 0.72, 0, 36)); bt.add(box(5, 0.7, 0.3, M.black, 0, 0, 0));
      scene.add(bt);
      // a curved kitchen bar
      const bar = new THREE.Group(); bar.position.set(41.5 - X0, 0, 29.2 - Y0);
      const arc = mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.95, 40, 1, false, Math.PI, Math.PI), M.plasterDark, 0, 0.475, 0); bar.add(arc); bar.add(mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.05, 40, 1, false, Math.PI, Math.PI), M.white, 0, 0.97, 0)); scene.add(bar);

      // the roof: closes over the building when you zoom out
      const roof = new THREE.Group(); roof.position.y = WALL; scene.add(roof);
      const roofMat = new THREE.MeshStandardMaterial({ color: '#323a46', roughness: 0.6, metalness: 0.3, transparent: true, opacity: 1 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(GW + 0.6, 0.35, GH + 0.6), roofMat); slab.position.set(GW / 2, 0.17, GH / 2); slab.castShadow = true; roof.add(slab);
      for (let i = 0; i < 4; i++) { const sk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 3.2), new THREE.MeshStandardMaterial({ color: '#9ec7ee', emissive: '#6fa8dc', emissiveIntensity: 0.5, transparent: true, opacity: 0.8 })); sk.position.set(5 + i * 6.8, 0.37, 5); roof.add(sk); }

      // people
      const sims = new Map<string, AgentSim>();
      interface Person { group: THREE_NS.Group; torso: THREE_NS.Mesh; legL: THREE_NS.Group; legR: THREE_NS.Group; armL: THREE_NS.Group; armR: THREE_NS.Group; tag: THREE_NS.Sprite; tagKey: string; yaw: number }
      const people = new Map<string, Person>();
      const nameTag = (name: string, color: string) => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = 'rgba(20,23,27,0.92)'; g.beginPath(); g.roundRect(8, 8, 240, 48, 20); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(34, 32, 9, 0, Math.PI * 2); g.fill(); g.font = '600 26px system-ui, sans-serif'; g.fillStyle = '#e6e8eb'; g.textBaseline = 'middle'; g.fillText(name, 54, 33); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(1.7, 0.43, 1); s.renderOrder = 10; return s; };
      const limb = (len: number, r: number, m: THREE_NS.Material, y: number, x: number) => { const grp = new THREE.Group(); grp.position.set(x, y, 0); const l = mesh(new THREE.CapsuleGeometry(r, len, 4, 8), m, 0, -len / 2 - r, 0); grp.add(l); return grp; };
      const makePerson = (a: AgentInfo): Person => {
        const av = agentAvatar(a), grp = new THREE.Group();
        const skin = std(av.skin, 0.6), shirt = std(av.jacket ? av.jacketColor : av.shirt, 0.7), pants = std(av.pants, 0.75), hair = std(av.hair, 0.8);
        const torso = mesh(new THREE.CapsuleGeometry(0.19, 0.42, 6, 12), shirt, 0, 1.08, 0); grp.add(torso);
        const head = mesh(new THREE.SphereGeometry(0.135, 20, 16), skin, 0, 1.58, 0); grp.add(head);
        const cap = mesh(new THREE.SphereGeometry(0.142, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 1.6, -0.005); grp.add(cap);
        const legL = limb(0.4, 0.075, pants, 0.78, -0.09), legR = limb(0.4, 0.075, pants, 0.78, 0.09), armL = limb(0.34, 0.058, shirt, 1.34, -0.25), armR = limb(0.34, 0.058, shirt, 1.34, 0.25);
        grp.add(legL, legR, armL, armR);
        const tag = nameTag(a.name.split(' ')[0], statusDot(a.status)); tag.position.set(0, 2.1, 0); grp.add(tag);
        scene.add(grp);
        return { group: grp, torso, legL, legR, armL, armR, tag, tagKey: a.name + a.status, yaw: 0 };
      };

      const solid = buildSolid(map, items), walk = deskWalkable(solid);
      const resize = () => { const w = el.clientWidth || 800, h = el.clientHeight || 500; renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; camera.aspect = w / h; camera.updateProjectionMatrix(); };
      resize(); const ro = new ResizeObserver(resize); ro.observe(el);

      const yawFor = (dir: number) => (dir === 0 ? 0 : dir === 1 ? -Math.PI / 2 : dir === 2 ? Math.PI / 2 : Math.PI);
      let raf = 0, last = performance.now(), nowS = 0, roofA = 1;
      const wallTargets: Record<string, number> = { north: 1, south: 1, west: 1, east: 1 };
      const frame = (nowMs: number) => {
        const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs; nowS += dt;
        controls.update();
        // the walls nearest the camera drop to waist height, so you always see into the rooms; the far walls stay tall
        const cdx = camera.position.x - GW / 2, cdz = camera.position.z - GH / 2;
        const want = { north: cdz < -4 ? 0.13 : 1, south: cdz > 4 ? 0.13 : 1, west: cdx < -4 ? 0.13 : 1, east: cdx > 4 ? 0.13 : 1 };
        for (const k of ['north', 'south', 'west', 'east'] as const) { wallTargets[k] += (want[k] - wallTargets[k]) * Math.min(1, dt * 6); const g = wallGroups[k]; g.scale.y = wallTargets[k]; }
        wallGroups.inner.scale.y = 0.6;   // the walls between the rooms stand about head height, so every room can be seen into
        // the roof closes when you are far away
        const dist = camera.position.distanceTo(controls.target);
        roofA += ((dist > 68 ? 1 : 0) - roofA) * Math.min(1, dt * 4);
        roof.visible = roofA > 0.02; roofMat.opacity = roofA; slab.castShadow = roofA > 0.5;
        // the agents
        const ag = live.current.agents, ordered = sortAgents(ag), seats = assignSeats(ordered), spotsB = meetingSpots(solid, Math.max(1, ordered.length));
        const others = ordered.map((o) => { const s = sims.get(o.id); return { id: o.id, x: s?.x ?? 0, y: s?.y ?? 0, dest: s?.dest }; });
        const away = [...sims.values()].filter((s) => s.mode !== 'desk' && !s.seated).length;
        ordered.forEach((a, i) => {
          const home = deskStand(seats.get(a.id) ?? i);
          let s = sims.get(a.id); if (!s) { s = initAgentSim(a.id, home, nowS); sims.set(a.id, s); }
          s.home = home;
          stepAgent(s, dt, nowS, a.status, { solid: walk, owner: null, meetingSpot: spotsB[i], rand: Math.random, others, away, intents: live.current.intents });
          let p = people.get(a.id); if (!p) { p = makePerson(a); people.set(a.id, p); }
          const { lx, ly } = toLocal(s.x, s.y);
          const sitting = s.seated, walking = s.moving;
          p.group.position.set(tx(lx), sitting ? -0.42 : 0, tz(ly));
          const targetYaw = yawFor(s.dir); let dy = targetYaw - p.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; p.yaw += dy * Math.min(1, dt * 10); p.group.rotation.y = p.yaw;
          const sw = walking ? Math.sin(nowS * 8) * 0.7 : 0;
          p.legL.rotation.x = sitting ? -Math.PI / 2 : sw; p.legR.rotation.x = sitting ? -Math.PI / 2 : -sw;
          p.armL.rotation.x = sitting ? -1.0 + Math.sin(nowS * 14 + i) * 0.05 : -sw; p.armR.rotation.x = sitting ? -1.0 + Math.cos(nowS * 14 + i) * 0.05 : sw;
          p.torso.position.y = 1.08 + (walking ? Math.abs(Math.sin(nowS * 8)) * 0.02 : 0);
          const key = a.name + a.status; if (key !== p.tagKey) { p.group.remove(p.tag); p.tag = nameTag(a.name.split(' ')[0], statusDot(a.status)); p.tag.position.set(0, 2.1, 0); p.group.add(p.tag); p.tagKey = key; }
        });
        for (const [id, p] of people) if (!ordered.some((o) => o.id === id)) { scene.remove(p.group); people.delete(id); sims.delete(id); }
        renderer.render(scene, camera);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      cleanup = () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); scene.traverse((o) => { const m = o as THREE_NS.Mesh; if (m.geometry) m.geometry.dispose(); }); renderer.domElement.remove(); };
    })();
    return () => { disposed = true; cleanup(); };
  }, [map, items]);

  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const accent = wingState ? WING_COLOR[wingState] : '#7a828c';
  return (
    <div className="crew-hq fixed inset-0 z-[70] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="The agents' office in 3D">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <h2 className="hq-h2">The agents&rsquo; office</h2>
        <span className="hq-chip" style={{ background: `${accent}22`, color: accent }}>{wingState ? WING_LABEL[wingState] : 'Agents'}</span>
        <span className="hq-meta hidden sm:inline">Drag to turn, scroll to zoom. Zoom out and the roof closes, zoom in to see inside.</span>
        <button type="button" aria-label="Close" onClick={onClose} className="hq-btn-soft hq-focus ml-auto rounded-lg p-2"><X className="h-4 w-4" /></button>
      </div>
      <div ref={host} className="min-h-0 flex-1" style={{ touchAction: 'none' }} />
    </div>
  );
}
