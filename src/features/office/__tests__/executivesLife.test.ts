import { describe, expect, it } from 'vitest';
import { buildHQ } from '../world/templates';
import { buildSolid, reachable } from '../world/world';
import {
  ACCEL, DECEL, MAX_AWAY, deskStand, deskWalkable, initAgentSim, meetingSpots, placesToVisit, stepAgent, agentAvatar,
  type AgentCtx, type AgentSim, type AgentStatus, isRestless,
} from '../world/agents';
import { ACTIVITY_SPOTS } from '../world/wing';
import { breakWeights, dueMeal, isCoffeeRush, isNight, mealStart, mealWindow, MEALS, pickBreak, propFor, type OfficeClock } from '../world/routine';
import { drawExecutive, type ExecutiveFigure } from '../world/executive';

const map = buildHQ();
const solid = buildSolid(map, map.items);
const walk = deskWalkable(solid);
const seeded = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const restless = (p: string): string => { for (let i = 0; ; i++) if (isRestless(p + i)) return p + i; };
const clock = (h: number, m = 0, day = 100): OfficeClock => ({ h, m, day });
const ctx = (over: Partial<AgentCtx> = {}): AgentCtx => ({ solid: walk, owner: null, meetingSpot: meetingSpots(solid, 1)[0], rand: seeded(), ...over });
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function run(a: AgentSim, status: AgentStatus, seconds: number, c: AgentCtx, from = 0, each?: (a: AgentSim, t: number) => void): number {
  let t = from;
  for (let i = 0; i < seconds * 30; i++) { t += 1 / 30; stepAgent(a, 1 / 30, t, status, c); each?.(a, t); }
  return t;
}

describe('the daily rhythm', () => {
  it('has breakfast, lunch and an afternoon snack, each in its own window, and nothing at other times', () => {
    expect(MEALS.map((m) => m.id)).toEqual(['breakfast', 'lunch', 'snack']);
    expect(mealWindow(clock(8))?.id).toBe('breakfast');
    expect(mealWindow(clock(13))?.id).toBe('lunch');
    expect(mealWindow(clock(16))?.id).toBe('snack');
    for (const h of [3, 6, 11, 15, 18, 23]) expect(mealWindow(clock(h)), String(h)).toBeNull();
  });

  it('gives every person their own start inside the window, so the canteen is not one big queue, and the same one for everybody who looks', () => {
    const ids = Array.from({ length: 15 }, (_, i) => 'agent-' + i);
    for (const meal of MEALS) {
      const starts = ids.map((id) => mealStart(id, meal));
      for (const s of starts) { expect(s).toBeGreaterThanOrEqual(meal.from); expect(s).toBeLessThan(meal.to); }
      expect(new Set(starts.map((s) => s.toFixed(2))).size).toBeGreaterThan(8);
      expect(ids.map((id) => mealStart(id, meal))).toEqual(starts);   // deterministic
    }
  });

  it('a meal is due only after its start, and has a different key every day and every meal (so it is eaten once each)', () => {
    const id = 'agent-x';
    const start = mealStart(id, MEALS[1]);
    const before = clock(Math.floor(start), Math.floor((start % 1) * 60) - 2 < 0 ? 0 : Math.floor((start % 1) * 60) - 2);
    if (start > 12.05) expect(dueMeal(id, before)).toBeNull();
    expect(dueMeal(id, clock(13, 59))?.key).toBe('100:lunch');
    expect(dueMeal(id, clock(13, 59, 101))?.key).toBe('101:lunch');
    expect(dueMeal(id, clock(8, 59))?.key).toBe('100:breakfast');
    expect(dueMeal(id, clock(11))).toBeNull();
  });

  it('knows night, and the coffee rushes of the morning and the afternoon', () => {
    for (const h of [22, 23, 0, 3, 4]) expect(isNight(clock(h)), String(h)).toBe(true);
    for (const h of [5, 8, 12, 17, 21]) expect(isNight(clock(h)), String(h)).toBe(false);
    expect(isCoffeeRush(clock(10, 30))).toBe(true);
    expect(isCoffeeRush(clock(15))).toBe(true);
    expect(isCoffeeRush(clock(12))).toBe(false);
  });

  it('wants coffee and water at the rush, and the window in the rain; every roll picks a kind', () => {
    const rush = breakWeights(clock(10, 30), false), rain = breakWeights(clock(11, 40), true), calm = breakWeights(clock(11, 40), false);
    expect(rush.coffee + rush.cooler).toBeGreaterThan(calm.coffee + calm.cooler);
    expect(rain.window).toBeGreaterThan(calm.window);
    const seen = new Set<string>();
    for (let r = 0; r < 1; r += 0.01) seen.add(pickBreak(r, calm));
    expect([...seen].sort()).toEqual(['coffee', 'cooler', 'lounge', 'toilet', 'window']);
  });

  it('what they hold: a cup at the coffee machine, a plate when eating, a paper cup at the cooler', () => {
    expect(propFor('coffee')).toBe('cup');
    expect(propFor('eat')).toBe('food');
    expect(propFor('cooler')).toBe('water');
    expect(propFor('toilet')).toBeUndefined();
  });

  it('every place they use is open floor they can walk to', () => {
    const open = ACTIVITY_SPOTS.filter((s) => s.kind === 'eat' || s.kind === 'cooler' || s.kind === 'window');
    expect(open.length).toBeGreaterThanOrEqual(7);
    for (const s of open) expect(walk[Math.floor(s.y)][Math.floor(s.x)], `${s.kind} ${s.x},${s.y}`).toBe(false);
    const reach = reachable(walk, deskStand(0).x, deskStand(0).y);
    for (const s of open) expect(reach.has(Math.floor(s.x) + ',' + Math.floor(s.y)), `${s.kind} ${s.x},${s.y}`).toBe(true);
  });
});

describe('meals', () => {
  it('an idle executive eats lunch at a seat in the kitchen with food in hand, once, then goes back to its chair', () => {
    const a = initAgentSim(restless('lunch'), deskStand(2), 0);
    a.thinkAt = 0;
    let ateAt: { x: number; y: number } | null = null, held = 0, eatSeats = 0;
    const c = ctx({ clock: clock(13, 40) });
    let t = 0;
    for (let i = 0; i < 6 * 60 * 30; i++) {
      t += 1 / 30; stepAgent(a, 1 / 30, t, 'idle', c);
      if (a.act?.kind === 'eat' && !a.moving) {
        if (a.prop === 'food') held++;
        if (a.seated && dist(a, { x: 40.5, y: 27.5 }) < 0.4 || dist(a, { x: 43.5, y: 27.5 }) < 0.4) { eatSeats++; ateAt = { x: a.x, y: a.y }; }
      }
    }
    expect(a.ate).toBe('100:lunch');
    expect(ateAt).not.toBeNull();
    expect(eatSeats).toBeGreaterThan(30);
    expect(held).toBeGreaterThan(30);
    expect(dist(a, a.home)).toBeLessThan(0.5);
    // it does not eat the same lunch twice: after being home again it never sets off for the table
    let again = 0;
    a.thinkAt = t;
    run(a, 'idle', 300, ctx({ clock: clock(13, 45), rand: seeded(3) }), t, (s) => { if (s.act?.kind === 'eat') again++; });
    expect(again).toBe(0);
  });

  it('a new day, a new lunch', () => {
    const a = initAgentSim(restless('days'), deskStand(2), 0);
    a.thinkAt = 0; a.ate = '100:lunch';
    let ate = false;
    run(a, 'idle', 240, ctx({ clock: clock(13, 40, 101) }), 0, (s) => { if (s.act?.kind === 'eat') ate = true; });
    expect(ate).toBe(true);
    expect(a.ate).toBe('101:lunch');
  });

  it('when both stools are taken it has a bite at its own desk instead', () => {
    const a = initAgentSim(restless('desk'), deskStand(2), 0);
    a.thinkAt = 0;
    const stools = ACTIVITY_SPOTS.filter((s) => s.kind === 'eat').map((s, i) => ({ id: 'other' + i, x: s.x, y: s.y, dest: { x: s.x, y: s.y }, still: true }));
    let atDesk = false;
    run(a, 'idle', 40, ctx({ clock: clock(13, 40), others: stools }), 0, (s) => { if (s.act?.kind === 'eat' && s.seated && s.prop === 'food' && dist(s, s.home) < 0.35) atDesk = true; });
    expect(atDesk).toBe(true);
  });

  it('an executive who is working or thinking stays in its chair at lunch time (workload comes first)', () => {
    for (const status of ['working', 'thinking'] as const) {
      const a = initAgentSim(restless('busy' + status), deskStand(3), 0);
      a.thinkAt = 0;
      let moved = false;
      run(a, status, 200, ctx({ clock: clock(13, 40) }), 0, (s) => { if (s.moving || s.act) moved = true; });
      expect(moved, status).toBe(false);
      expect(a.seated).toBe(true);
    }
  });

  it('no more than the limit are away at once: with the limit reached, nobody sets off for lunch', () => {
    const a = initAgentSim(restless('limit'), deskStand(4), 0);
    a.thinkAt = 0;
    let moved = false;
    run(a, 'idle', 120, ctx({ clock: clock(13, 40), away: MAX_AWAY }), 0, (s) => { if (s.moving) moved = true; });
    expect(moved).toBe(false);
  });
});

describe('night and weather', () => {
  it('at night an idle executive dozes off (on the sofa or in its chair, seated, eyes shut) and wakes up and goes back to work in the morning', () => {
    const a = initAgentSim(restless('night'), deskStand(5), 0);
    a.thinkAt = 0;
    const t = run(a, 'idle', 120, ctx({ clock: clock(23) }));
    expect(a.act?.kind).toBe('sleep');
    expect(a.seated).toBe(true);
    expect(a.moving).toBe(false);
    const lounge = ACTIVITY_SPOTS.filter((s) => s.kind === 'lounge');
    expect(dist(a, a.home) < 0.35 || lounge.some((s) => dist(a, s) < 0.4)).toBe(true);
    run(a, 'idle', 120, ctx({ clock: clock(5, 30), rand: seeded(5) }), t);
    expect(a.act?.kind).not.toBe('sleep');
  });

  it('it does not go out into the gardens in the rain, and whoever is out when it starts turns back in at once', () => {
    const places = placesToVisit(walk, deskStand(0));
    expect(places.length).toBeGreaterThan(5);
    for (let s = 1; s <= 4; s++) {
      const a = initAgentSim(restless('rain' + s), deskStand(s), 0);
      a.thinkAt = 0;
      let out = false;
      run(a, 'idle', 600, ctx({ places, raining: true, clock: clock(11), rand: seeded(s) }), 0, (x) => { if (x.outing) out = true; });
      expect(out, 'seed ' + s).toBe(false);
    }
    const b = initAgentSim(restless('out'), deskStand(1), 0);
    b.mode = 'wander'; b.outing = true; b.x = 44.5; b.y = 14.5; b.route = [{ x: 40.5, y: 3.5 }]; b.thinkAt = 1e9;
    stepAgent(b, 1 / 30, 1, 'idle', ctx({ raining: true }));
    expect(b.outing).toBe(false);
    expect(dist(b.route[b.route.length - 1] ?? b, b.home)).toBeLessThan(0.6);
  });

  it('in the rain they spend their breaks at the window more than on a dry day', () => {
    const windows = (raining: boolean) => {
      let n = 0;
      for (let s = 1; s <= 6; s++) {
        const a = initAgentSim(restless('w' + s), deskStand(s), 0);
        a.thinkAt = 0;
        let was = false;
        run(a, 'idle', 1500, ctx({ raining, clock: clock(11, 30), rand: seeded(s * 11) }), 0, (x) => { const w = x.act?.kind === 'window'; if (w && !was) n++; was = w; });
      }
      return n;
    };
    expect(windows(true)).toBeGreaterThan(windows(false));
  });
});

describe('physics feel', () => {
  const aisle = (a: AgentSim, x: number, to: number, y = 14.5) => { a.mode = 'wander'; a.x = x; a.y = y; a.route = [{ x: to, y }]; a.thinkAt = 1e9; a.seated = false; };

  it('speeds up from a standstill and brakes before it stops: never a jump in speed, and it stops on its mark', () => {
    const a = initAgentSim('phys', deskStand(0), 0);
    aisle(a, 36.5, 46.5);
    const speeds: number[] = [];
    let t = 0;
    for (let i = 0; i < 12 * 30 && (a.route.length > 0 || i < 2); i++) { t += 1 / 30; stepAgent(a, 1 / 30, t, 'idle', ctx()); if (a.moving) speeds.push(a.speed); }
    expect(speeds[0]).toBeLessThan(0.5);                       // it did not start at full speed
    expect(Math.max(...speeds)).toBeLessThanOrEqual(2.2 + 1e-9);
    expect(Math.max(...speeds)).toBeGreaterThan(2);            // it did get up to walking speed
    for (let i = 1; i < speeds.length; i++) {
      expect(speeds[i] - speeds[i - 1], 'frame ' + i).toBeLessThanOrEqual(ACCEL / 30 + 1e-6);
      expect(speeds[i - 1] - speeds[i], 'frame ' + i).toBeLessThanOrEqual(DECEL / 30 + 1e-6);
    }
    const tail = speeds.slice(-6);
    expect(tail[0]).toBeGreaterThan(tail[tail.length - 1]);    // it was slowing down at the end
    expect(dist(a, { x: 46.5, y: 14.5 })).toBeLessThan(0.3);
    expect(a.speed).toBe(0);
  });

  it('the walk cycle follows the ground: it only advances while it moves', () => {
    const a = initAgentSim('gait', deskStand(0), 0);
    aisle(a, 36.5, 44.5);
    run(a, 'idle', 1, ctx());
    const g = a.gait;
    expect(g).toBeGreaterThan(2);
    a.route = []; run(a, 'idle', 2, ctx(), 1);
    expect(a.gait).toBe(g);
  });

  it('two who meet head-on in an aisle step aside and pass without touching, and both get where they are going', () => {
    const A = initAgentSim('A', deskStand(0), 0), B = initAgentSim('B', deskStand(1), 0);
    aisle(A, 37.5, 52.5); aisle(B, 52.5, 37.5);
    let closest = Infinity, t = 0;
    for (let i = 0; i < 25 * 30; i++) {
      t += 1 / 30;
      const c = ctx({ others: [{ id: 'A', x: A.x, y: A.y }, { id: 'B', x: B.x, y: B.y }] });
      stepAgent(A, 1 / 30, t, 'idle', c); stepAgent(B, 1 / 30, t, 'idle', c);
      closest = Math.min(closest, dist(A, B));
    }
    expect(closest).toBeGreaterThan(0.45);
    expect(dist(A, { x: 52.5, y: 14.5 })).toBeLessThan(0.4);
    expect(dist(B, { x: 37.5, y: 14.5 })).toBeLessThan(0.4);
  });

  it('it never steps into furniture or a wall while stepping aside', () => {
    const A = initAgentSim('A', deskStand(0), 0), B = initAgentSim('B', deskStand(1), 0);
    aisle(A, 37.5, 52.5); aisle(B, 52.5, 37.5);
    let t = 0;
    for (let i = 0; i < 25 * 30; i++) {
      t += 1 / 30;
      const c = ctx({ others: [{ id: 'A', x: A.x, y: A.y }, { id: 'B', x: B.x, y: B.y }] });
      stepAgent(A, 1 / 30, t, 'idle', c); stepAgent(B, 1 / 30, t, 'idle', c);
      for (const s of [A, B]) expect(walk[Math.floor(s.y)][Math.floor(s.x)], `${s.id} ${s.x.toFixed(2)},${s.y.toFixed(2)}`).toBe(false);
    }
  });
});

describe('chats', () => {
  const at = (id: string, x: number, y: number, kind: 'coffee' | 'cooler'): AgentSim => {
    const a = initAgentSim(id, deskStand(0), 0);
    a.mode = 'wander'; a.x = x; a.y = y; a.route = []; a.thinkAt = 1e9; a.act = { kind, face: 3, sit: false };
    return a;
  };

  it('two standing at the coffee machine and the cooler turn to each other and talk, holding their cups', () => {
    const A = at('A', 41.5, 25.5, 'coffee'), B = at('B', 42.5, 25.5, 'cooler');
    const c = ctx({ others: [{ id: 'A', x: A.x, y: A.y, still: true }, { id: 'B', x: B.x, y: B.y, still: true }] });
    stepAgent(A, 1 / 30, 1, 'idle', c); stepAgent(B, 1 / 30, 1, 'idle', c);
    expect(A.talkWith).toBe('B'); expect(B.talkWith).toBe('A');
    expect(A.dir).toBe(2); expect(B.dir).toBe(1);
    expect(A.prop).toBe('cup'); expect(B.prop).toBe('water');
  });

  it('someone alone does not talk, and someone still walking over is not chatted with', () => {
    const A = at('A', 41.5, 25.5, 'coffee');
    stepAgent(A, 1 / 30, 1, 'idle', ctx({ others: [{ id: 'A', x: A.x, y: A.y, still: true }] }));
    expect(A.talkWith).toBeUndefined();
    stepAgent(A, 1 / 30, 2, 'idle', ctx({ others: [{ id: 'A', x: A.x, y: A.y }, { id: 'B', x: 42.5, y: 25.5, still: false }] }));
    expect(A.talkWith).toBeUndefined();
  });

  it('at the coffee rush the groups form: the second arrival picks the place nearest the first', () => {
    const near = new Set<number>();
    for (let s = 1; s <= 8; s++) {
      const a = initAgentSim(restless('rush' + s), deskStand(7), 0);
      a.thinkAt = 0;
      const first = { id: 'first', x: 43.5, y: 25.5, dest: { x: 43.5, y: 25.5 }, still: true };
      let spot: { x: number; y: number } | undefined;
      run(a, 'idle', 400, ctx({ clock: clock(10, 30), rand: seeded(s * 13), others: [first] }), 0, (x) => { if (!spot && x.act && x.dest && ['coffee', 'cooler'].includes(x.act.kind)) spot = x.dest; });
      if (spot) near.add(Math.round(dist(spot, first)));
    }
    expect(near.size).toBeGreaterThan(0);
    for (const d of near) expect(d).toBeLessThanOrEqual(2);   // always right beside the first one
  });
});

describe('the figure is drawn', () => {
  // a canvas that records nothing and counts the gradients it is asked for
  function fakeCtx() {
    const counts = { gradients: 0, calls: 0 };
    const grad = { addColorStop() { /* nothing */ } };
    const target: Record<string, unknown> = {};
    const proxy = new Proxy(target, {
      get(_t, k: string) {
        if (k in target) return target[k];
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => { counts.gradients++; return grad; };
        if (k === 'measureText') return () => ({ width: 30 });
        return () => { counts.calls++; };
      },
      set(_t, k: string, v) { target[k] = v; return true; },
    });
    return { ctx: proxy as unknown as CanvasRenderingContext2D, counts };
  }
  const fig = (over: Partial<ExecutiveFigure> = {}): ExecutiveFigure => ({ x: 40, y: 20, dir: 0, moving: false, name: 'Ada', id: 'agent:ada', avatar: agentAvatar({ slug: 'cfo', color: '#7aa2ff' }), dot: '#3dffa6', ...over });

  it('draws every direction and every state without trouble, for every look in the office', () => {
    const { ctx: c } = fakeCtx();
    const slugs = ['cfo', 'finance_head', 'controller', 'treasury', 'payroll', 'revenue', 'fpa', 'ops_head', 'tasks_head', 'people_head', 'compliance_head', 'product_head', 'marketing_head', 'engineering_head', 'ndi_head', 'someone_new'];
    let n = 0;
    for (const slug of slugs) {
      const avatar = agentAvatar({ slug, color: '#7aa2ff' });
      for (const dir of [0, 1, 2, 3] as const) {
        const states: Partial<ExecutiveFigure>[] = [
          { moving: true, gait: 3.1, speed: 2.2 }, { moving: true, gait: 0.4, speed: 0.5 }, {}, { seated: true, typing: true }, { seated: true, act: 'sleep' },
          { act: 'stretch' }, { talking: true }, { act: 'coffee', prop: 'cup' }, { act: 'cooler', prop: 'water' }, { seated: true, act: 'eat', prop: 'food' }, { act: 'window' }, { act: 'sleep' },
        ];
        for (const s of states) { drawExecutive(c, fig({ avatar, dir, id: 'agent:' + slug, ...s }), 12345, true); n++; }
      }
    }
    expect(n).toBe(slugs.length * 4 * 12);
  });

  it('colours and gradients are made once per look: drawing the same figure again builds nothing new', () => {
    const { ctx: c, counts } = fakeCtx();
    const f = fig({ moving: true, gait: 2, speed: 2.2, avatar: agentAvatar({ slug: 'brand_new_hire', color: '#123456' }) });   // a look nobody has drawn yet
    drawExecutive(c, f, 1000, true);
    const first = counts.gradients;
    expect(first).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) drawExecutive(c, { ...f, gait: 2 + i * 0.3 }, 1000 + i * 16, true);
    expect(counts.gradients).toBe(first);
  });

  it('is given the same avatar object every time, so the cache holds', () => {
    expect(agentAvatar({ slug: 'cfo', color: '#7aa2ff' })).toBe(agentAvatar({ slug: 'cfo', color: '#7aa2ff' }));
  });
});
