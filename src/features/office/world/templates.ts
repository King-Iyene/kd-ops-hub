// The two office layouts: the company team office (open floor, lounge, three meeting rooms) and a personal office.
// Geometry (walls, rooms, doors) lives here; furniture is a list that a saved layout may replace.
import type { AvatarStyle, Item, ItemType, MapDef, Zone } from './types';
import { DESK_SLOTS, WING } from './wing';

function grid(w: number, h: number): boolean[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => false));
}

function wallRect(walls: boolean[][], x1: number, y1: number, x2: number, y2: number) {
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) walls[y][x] = true;
}

function gap(walls: boolean[][], x1: number, y1: number, x2: number, y2: number) {
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) walls[y][x] = false;
}

let seq = 0;
function it(t: ItemType, x: number, y: number, r: 0 | 1 | 2 | 3 = 0): Item {
  seq += 1;
  return { id: `t${seq}`, t, x, y, r };
}

/** Company office: open floor with desks, a lounge, three meeting rooms on the right, and a door to your own office. */
export function buildTeamOffice(): MapDef {
  seq = 0;
  const w = 40;
  const h = 26;
  const walls = grid(w, h);
  // outer walls
  wallRect(walls, 0, 0, w - 1, 0);
  wallRect(walls, 0, h - 1, w - 1, h - 1);
  wallRect(walls, 0, 0, 0, h - 1);
  wallRect(walls, w - 1, 0, w - 1, h - 1);
  // wall between the open floor and the meeting rooms (x = 28), with a two tile door for each room
  wallRect(walls, 28, 1, 28, h - 2);
  gap(walls, 28, 3, 28, 4);
  gap(walls, 28, 11, 28, 12);
  gap(walls, 28, 19, 28, 20);
  // walls between the meeting rooms
  wallRect(walls, 29, 8, w - 2, 8);
  wallRect(walls, 29, 16, w - 2, 16);

  const zones: Zone[] = [
    { id: 'meeting-1', name: 'Meeting Room 1', kind: 'meeting', x: 29, y: 1, w: 10, h: 7 },
    { id: 'meeting-2', name: 'Meeting Room 2', kind: 'meeting', x: 29, y: 9, w: 10, h: 7 },
    { id: 'meeting-3', name: 'Meeting Room 3', kind: 'meeting', x: 29, y: 17, w: 10, h: 8 },
    { id: 'lounge', name: 'Lounge', kind: 'lounge', x: 2, y: 16, w: 11, h: 8 },
    { id: 'open', name: 'Open office', kind: 'area', x: 1, y: 1, w: 27, h: 24 },
  ];

  const items: Item[] = [];
  // desk clusters on the open floor
  // each cluster is two desks facing each other with their chairs between them
  for (const y of [3, 9]) {
    for (const x of [3, 8, 17, 22]) {
      items.push(it('desk', x, y), it('computer', x, y), it('papers', x + 1, y), it('chair', x, y + 1));
      items.push(it('chair', x, y + 2), it('desk', x, y + 3), it('computer', x, y + 3), it('mug', x + 1, y + 3));
    }
  }
  // plants in the corners and by the door
  items.push(it('tree', 1, 1), it('tree', 26, 1), it('plant', 1, 14), it('plant', 26, 14), it('plant', 12, 1), it('plant', 15, 1));
  // a little garden in the middle of the floor, and a corner for printing and water
  items.push(it('grass', 11, 5), it('flowers', 11, 5), it('flowers', 13, 6), it('lamp', 12, 7));
  items.push(it('cooler', 26, 12), it('printer', 26, 13), it('flowers', 14, 1));
  // lounge: rug, sofas, coffee machine
  items.push(it('rug', 4, 19), it('sofa', 3, 17), it('sofa', 3, 22), it('table', 4, 19), it('coffee', 11, 16), it('plant', 11, 22), it('bin', 10, 16));
  items.push(it('grass', 8, 19), it('beanbag', 8, 19), it('beanbag', 10, 20), it('lamp', 2, 17), it('flowers', 12, 23), it('papers', 5, 19), it('mug', 6, 20));
  // meeting rooms: a table, chairs, a whiteboard
  for (const [x, y] of [[31, 2], [31, 10], [31, 18]] as const) {
    items.push(it('whiteboard', x + 2, y - 1), it('tv', x + 5, y - 1), it('table', x + 2, y + 1));
    items.push(it('papers', x + 3, y + 1), it('mug', x + 2, y + 2), it('mug', x + 4, y + 1), it('flowers', x + 7, y - 1), it('plant', x + 7, y + 4));
    for (let dx = 0; dx < 3; dx++) items.push(it('chair', x + 2 + dx, y), it('chair', x + 2 + dx, y + 3));
  }

  return { w, h, walls, zones, spawn: { x: 14.5, y: 13.5 }, items, buildArea: { x: 1, y: 1, w: w - 2, h: h - 2 } };
}

/** A personal office: a small room with a desk, computer and a door back to the team office. */
export function buildPersonalOffice(): MapDef {
  seq = 100;
  const w = 16;
  const h = 12;
  const walls = grid(w, h);
  wallRect(walls, 0, 0, w - 1, 0);
  wallRect(walls, 0, h - 1, w - 1, h - 1);
  wallRect(walls, 0, 0, 0, h - 1);
  wallRect(walls, w - 1, 0, w - 1, h - 1);
  gap(walls, 7, h - 1, 8, h - 1); // the door

  const zones: Zone[] = [
    { id: 'portal-team', name: 'Back to the team office', kind: 'portal', x: 7, y: h - 1, w: 2, h: 1, target: 'team' },
    { id: 'office', name: 'Office', kind: 'area', x: 1, y: 1, w: w - 2, h: h - 2 },
  ];

  const items: Item[] = [
    it('desk', 6, 2), it('computer', 6, 2), it('papers', 7, 2), it('chair', 6, 3),
    it('shelf', 2, 1), it('shelf', 12, 1), it('tv', 4, 1),
    it('plant', 1, 9), it('flowers', 14, 1), it('tree', 14, 9),
    it('rug', 6, 5), it('sofa', 10, 8), it('lamp', 13, 8),
    it('grass', 2, 5), it('beanbag', 3, 5), it('coffeetable', 10, 6), it('mug', 11, 6), it('printer', 1, 7),
  ];

  return { w, h, walls, zones, spawn: { x: 7.5, y: 8.5 }, items, buildArea: { x: 1, y: 1, w: w - 2, h: h - 2 } };
}


export interface HqPerson { name: string; avatar?: AvatarStyle }

/**
 * The shared headquarters (modelled on a Gather HQ): a wooden building in a garden. Private offices with name plates
 * along the top (one per leader, then free ones), open desk pods, a courtyard with a fountain, a lounge, three meeting
 * rooms, a boardroom, a music corner and a reception at the entrance.
 */
export function buildHQ(people: (HqPerson | undefined)[] = []): MapDef {
  seq = 200;
  const w = 144; // the main building, Campus East beside it, Campus North beyond that, and the park south
  const h = 66;
  const walls = grid(w, h);
  // the building shell, with the entrance in the middle of the bottom wall
  wallRect(walls, 2, 2, 61, 2);
  wallRect(walls, 2, 49, 61, 49);
  wallRect(walls, 2, 2, 2, 49);
  wallRect(walls, 61, 2, 61, 49);
  gap(walls, 30, 49, 31, 49);
  // nine private offices along the top
  const OFFICES = 9;
  wallRect(walls, 3, 9, 56, 9);
  for (let i = 0; i < OFFICES; i++) {
    const x0 = 3 + i * 6;
    wallRect(walls, x0 + 5, 3, x0 + 5, 9);
    gap(walls, x0 + 1, 9, x0 + 2, 9);
  }
  // three meeting rooms down the right side
  wallRect(walls, 46, 11, 61, 11);
  wallRect(walls, 46, 17, 61, 17);
  wallRect(walls, 46, 23, 61, 23);
  wallRect(walls, 46, 29, 61, 29);
  wallRect(walls, 46, 11, 46, 29);
  for (const y0 of [12, 18, 24]) gap(walls, 46, y0 + 1, 46, y0 + 2);
  // Meeting Rooms 1 and 2 become one open floor, the Executive Wing: take out the wall between them (its end pillars stay)
  for (let x = 47; x <= 60; x++) walls[17][x] = false;
  // ...and the wing takes over the courtyard garden beside it: the old west wall goes and a wall closes the top. It stays open to the west
  // and to the lounge below, so the executives can walk out for a coffee. The wall between the lounge and the agents' boardroom goes too.
  for (let y = WING.y0; y <= WING.y1; y++) walls[y][46] = false;
  wallRect(walls, WING.x0, 11, 46, 11);
  for (let y = 24; y <= 28; y++) walls[y][46] = false;
  // The Executive Suite's lower rooms, rebuilt as real rooms under one roof: a lounge, a kitchen, restrooms and the agents' boardroom, each with its own door off the open floor.
  for (let y = 23; y <= 31; y++) for (let x = 32; x <= 60; x++) walls[y][x] = false;
  wallRect(walls, 33, 23, 60, 23);     // between the open floor and the rooms
  wallRect(walls, 33, 31, 60, 31);     // the south wall
  wallRect(walls, 32, 24, 32, 30);     // the west wall, with a doorway to the courtyard
  gap(walls, 32, 27, 32, 28);
  for (const x of [39, 45, 49]) wallRect(walls, x, 24, x, 30);   // lounge | kitchen | restrooms | boardroom
  gap(walls, 35, 23, 36, 23);          // lounge door
  gap(walls, 41, 23, 42, 23);          // kitchen door
  gap(walls, 46, 23, 46, 23);          // restroom door
  gap(walls, 54, 23, 55, 23);          // boardroom door
  gap(walls, 39, 27, 39, 28);          // lounge to kitchen
  // the Chief of Staff's own office in the north-east corner of the open floor: walls on the west and south, a door in the south wall that colleagues walk through
  wallRect(walls, 54, 12, 54, 18);
  wallRect(walls, 54, 18, 60, 18);
  gap(walls, 56, 18, 57, 18);
  // the boardroom
  wallRect(walls, 16, 34, 28, 34);
  wallRect(walls, 16, 44, 28, 44);
  wallRect(walls, 16, 34, 16, 44);
  wallRect(walls, 28, 34, 28, 44);
  gap(walls, 21, 34, 22, 34);
  // (the auditorium is gone: its stage, speakers and podium moved into the boardroom, and the space is an open plaza)

  // Campus East: a second building joined by a covered walkway, a four-tile avenue down the middle, rooms on both sides
  wallRect(walls, 64, 2, 101, 2);
  wallRect(walls, 64, 49, 101, 49);
  wallRect(walls, 64, 2, 64, 49);
  wallRect(walls, 101, 2, 101, 49);
  gap(walls, 61, 4, 61, 5); // out of the main building
  gap(walls, 64, 4, 64, 5); // into Campus East
  gap(walls, 82, 49, 83, 49); // its own front door
  wallRect(walls, 65, 7, 79, 7); // under the walkway
  // Campus East is a village: four houses down each side of the avenue, a garden between them. Each house is nine tiles deep (seven of room), with its door in the south wall.
  for (const y0 of [7, 18, 29, 40]) {
    wallRect(walls, 64, y0, 80, y0); wallRect(walls, 64, y0 + 8, 80, y0 + 8); wallRect(walls, 64, y0, 64, y0 + 8); wallRect(walls, 80, y0, 80, y0 + 8);
    gap(walls, 71, y0 + 8, 72, y0 + 8);
  }
  for (const y0 of [3, 15, 27, 39]) {
    wallRect(walls, 85, y0, 101, y0); wallRect(walls, 85, y0 + 9, 101, y0 + 9); wallRect(walls, 85, y0, 85, y0 + 9); wallRect(walls, 101, y0, 101, y0 + 9);
    gap(walls, 92, y0 + 9, 93, y0 + 9);
  }

  // Campus North: a third building past Campus East, joined by a covered walkway. A four-tile avenue runs down its middle, a sales floor, a client suite
  // and a client lounge on the west side, a data lab, a training room and a finance operations room on the east side.
  wallRect(walls, 104, 2, 141, 2);
  wallRect(walls, 104, 49, 141, 49);
  wallRect(walls, 104, 2, 104, 49);
  wallRect(walls, 141, 2, 141, 49);
  gap(walls, 101, 4, 101, 5); // out of Campus East
  gap(walls, 104, 4, 104, 5); // into Campus North
  gap(walls, 122, 49, 123, 49); // its own front door
  wallRect(walls, 119, 3, 119, 48);   // the west side rooms
  wallRect(walls, 124, 3, 124, 48);   // the east side rooms
  wallRect(walls, 105, 18, 118, 18);  // sales floor | client suite
  wallRect(walls, 105, 33, 118, 33);  // client suite | client lounge
  wallRect(walls, 125, 14, 140, 14);  // data lab | training room
  wallRect(walls, 125, 30, 140, 30);  // training room | finance operations
  gap(walls, 119, 10, 119, 11);       // sales floor
  gap(walls, 119, 25, 119, 26);       // client suite
  gap(walls, 119, 40, 119, 41);       // client lounge
  gap(walls, 124, 7, 124, 8);         // data lab
  gap(walls, 124, 21, 124, 22);       // training room
  gap(walls, 124, 38, 124, 39);       // finance operations

  const zones: Zone[] = [
    { id: 'outdoor', name: 'Garden', kind: 'area', x: 0, y: 0, w, h, floor: 'grass' },
    { id: 'path', name: 'Path', kind: 'area', x: 30, y: 49, w: 2, h: 15, floor: 'stone' },
    { id: 'building', name: 'Headquarters', kind: 'area', x: 3, y: 3, w: 58, h: 46, floor: 'wood' },
    { id: 'reception', name: 'Reception', kind: 'area', x: 21, y: 43, w: 17, h: 6, floor: 'stone' },
    { id: 'annex', name: 'Campus East', kind: 'area', x: 65, y: 3, w: 36, h: 46, floor: 'grass' },
    { id: 'link', name: 'Walkway', kind: 'area', x: 62, y: 3, w: 3, h: 6, floor: 'stone' },
    { id: 'walkway', name: 'Walkway', kind: 'area', x: 65, y: 3, w: 15, h: 4, floor: 'stone' },
    { id: 'avenue', name: 'Main avenue', kind: 'area', x: 81, y: 3, w: 4, h: 46, floor: 'stone' },
    { id: 'eastpath', name: 'Path', kind: 'area', x: 32, y: 50, w: 53, h: 2, floor: 'stone' },
    { id: 'terrace', name: 'Terrace garden', kind: 'area', x: 64, y: 52, w: 37, h: 12, floor: 'grass' },
  ];
  const pods = [[4, 13], [14, 13], [4, 22], [14, 22]] as const;
  pods.forEach(([px, py], i) => zones.push({ id: `pod-${i + 1}`, name: 'Desks', kind: 'area', x: px, y: py, w: 8, h: 7, floor: 'gray' }));
  // every desk is its own private seat: claim it, lock it, and what you say there stays there
  pods.forEach(([px, py], pi) => {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const n = pi * 6 + r * 3 + c + 1;
        const p = people[8 + n];
        const dy = py + 1 + r * 3;
        zones.push({ id: `seat-${n}`, name: p ? `${p.name}'s seat` : 'Free seat', kind: 'office', seat: true, x: px + 1 + c * 2, y: r === 0 ? dy : dy - 1, w: 2, h: 2, sign: { name: p ? p.name : 'Free seat', avatar: p?.avatar } });
      }
    }
  });
  for (let i = 0; i < OFFICES; i++) {
    const p = people[i];
    zones.push({
      id: `office-${i + 1}`, name: p ? `${p.name}'s office` : 'Free office', kind: 'office', x: 3 + i * 6, y: 3, w: 5, h: 6, floor: 'gray',
      sign: { name: p ? p.name : 'Free office', avatar: p?.avatar },
    });
  }
  zones.push(
    { id: 'execwing', name: 'Executive Wing', kind: 'area', x: WING.x0, y: WING.y0, w: WING.x1 - WING.x0 + 1, h: WING.y1 - WING.y0 + 1, floor: 'scifi' },
    { id: 'meeting-3', name: "Agents' boardroom", kind: 'meeting', x: 50, y: 24, w: 11, h: 7, floor: 'carpet' },
    { id: 'kitchen', name: 'Kitchen', kind: 'lounge', x: 40, y: 24, w: 5, h: 7, floor: 'stone' },
    { id: 'restrooms', name: 'Restrooms', kind: 'area', x: 46, y: 24, w: 3, h: 7, floor: 'stone' },
  );
  zones.push(
    { id: 'boardroom', name: 'Boardroom', kind: 'meeting', x: 17, y: 35, w: 11, h: 9, floor: 'carpet' },
    { id: 'plaza', name: 'Plaza', kind: 'area', x: 38, y: 32, w: 23, h: 17, floor: 'stone' },
    { id: 'lounge', name: 'Lounge', kind: 'lounge', x: 33, y: 24, w: 6, h: 7, floor: 'wood' },
    { id: 'music', name: 'Music corner', kind: 'lounge', x: 3, y: 34, w: 11, h: 13, floor: 'carpet' },
    { id: 'dept-finance', name: 'Finance, Tax & Compliance', kind: 'area', x: 65, y: 8, w: 15, h: 7, floor: 'gray' },
    { id: 'dept-ops', name: 'Operations', kind: 'area', x: 65, y: 19, w: 15, h: 7, floor: 'gray' },
    { id: 'dept-people', name: 'People, Tasks & Product', kind: 'area', x: 65, y: 30, w: 15, h: 7, floor: 'gray' },
    { id: 'dept-support', name: 'Customer Support', kind: 'area', x: 65, y: 41, w: 15, h: 7, floor: 'gray' },
    { id: 'dept-marketing', name: 'Marketing & Growth', kind: 'area', x: 86, y: 4, w: 15, h: 8, floor: 'gray' },
    { id: 'dept-ndi', name: 'NDI', kind: 'area', x: 86, y: 16, w: 15, h: 8, floor: 'gray' },
    { id: 'dept-eng', name: 'Engineering', kind: 'area', x: 86, y: 28, w: 15, h: 8, floor: 'scifi' },
    { id: 'dept-revenue', name: 'Revenue', kind: 'area', x: 86, y: 40, w: 15, h: 8, floor: 'gray' },
  );
  zones.push(
    { id: 'north', name: 'Campus North', kind: 'area', x: 105, y: 3, w: 36, h: 46, floor: 'wood' },
    { id: 'northwalk', name: 'Walkway', kind: 'area', x: 102, y: 3, w: 3, h: 6, floor: 'stone' },
    { id: 'northavenue', name: 'North avenue', kind: 'area', x: 120, y: 3, w: 4, h: 46, floor: 'stone' },
    { id: 'northpath', name: 'Path', kind: 'area', x: 122, y: 50, w: 2, h: 14, floor: 'stone' },
    { id: 'sales', name: 'Sales floor', kind: 'area', x: 105, y: 3, w: 14, h: 15, floor: 'gray' },
    { id: 'clients', name: 'Client suite', kind: 'meeting', x: 105, y: 19, w: 14, h: 14, floor: 'carpet' },
    { id: 'clientlounge', name: 'Client lounge', kind: 'lounge', x: 105, y: 34, w: 14, h: 15, floor: 'carpet' },
    { id: 'datalab', name: 'Data lab', kind: 'meeting', x: 125, y: 3, w: 16, h: 11, floor: 'scifi' },
    { id: 'training', name: 'Training room', kind: 'meeting', x: 125, y: 15, w: 16, h: 15, floor: 'carpet' },
    { id: 'finops', name: 'Finance operations', kind: 'area', x: 125, y: 31, w: 16, h: 18, floor: 'gray' },
  );

  const items: Item[] = [];
  const screens = ['computer', 'dualmonitor', 'computer', 'ultrawide'] as const;
  let deskN = 0;
  const desk = (x: number, y: number, extra: 'papers' | 'mug' | 'globe' | 'laptop') => {
    items.push(it('desk', x, y), it(screens[deskN++ % screens.length], x, y), it(extra, x + 1, y));
  };

  // private offices
  for (let i = 0; i < OFFICES; i++) {
    const x0 = 3 + i * 6;
    desk(x0 + 1, 4, (['papers', 'globe', 'laptop', 'mug'] as const)[i % 4]);
    items.push(it('chair', x0 + 1, 5), it('shelf', x0 + 3, 3), it('plant', x0, 3), it('rug', x0 + 1, 6), it('lamp', x0 + 4, 6));
  }
  // the walls that tell people who we are: core values, notices, and the time in a few places
  items.push(it('valueswall', 12, 10), it('wallclock', 18, 10), it('noticeboard', 24, 10));
  // a dog and a cat in the lounge
  items.push(it('dog', 36, 27), it('cat', 41, 26));
  // power bikes by the front door: press F to ride, F again to get off
  items.push(it('bike', 28, 50), it('bike', 33, 50), it('bike', 43, 20), it('kart', 37, 50), it('kart', 38, 51));
  // more pets out in the courtyard and the garden
  items.push(it('dog', 38, 16), it('cat', 35, 20), it('dog', 24, 50), it('cat', 40, 50));
  // open desk pods: six desks facing each other, chairs between
  pods.forEach(([px, py]) => {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const dx = px + 1 + c * 2;
        const dy = py + 1 + r * 3;
        desk(dx, dy, (['papers', 'mug', 'laptop'] as const)[(c + r) % 3]);
        items.push(it('chair', dx, r === 0 ? dy + 1 : dy - 1));
      }
    }
    items.push(it('plant', px, py), it('plant', px + 7, py + 6));
  });
  // a corner of the workspace for printing, water and snacks
  items.push(it('printer', 26, 13), it('cooler', 27, 13), it('vending', 28, 13), it('plant', 26, 20), it('flowers', 28, 20), it('tree', 29, 22));
  items.push(it('lamp', 24, 21), it('bench', 25, 25), it('flowers', 24, 25));

  // courtyard: fountain, palms, hedges, benches and flowers
  items.push(it('fountain', 37, 15), it('palm', 34, 13), it('palm', 42, 13), it('palm', 34, 19), it('palm', 42, 19));
  items.push(it('hedge', 35, 12), it('hedge', 40, 12), it('bench', 36, 19), it('bench', 39, 19));
  items.push(it('flowers', 35, 17), it('flowers', 41, 17), it('flowers', 36, 21), it('flowers', 41, 21), it('mat', 37, 21));

  // the agents' boardroom (Meeting Room 3): a table, chairs, a whiteboard
  [24].forEach((y0) => {
    items.push(it('whiteboard', 48, y0), it('tv', 55, y0), it('table', 51, y0 + 2));
    for (let dx = 0; dx < 3; dx++) items.push(it('chair', 51 + dx, y0 + 1), it('chair', 51 + dx, y0 + 4));
    items.push(it('papers', 52, y0 + 2), it('mug', 51, y0 + 3), it('plant', 60, y0 + 4), it('flowers', 60, y0), it('plant', 47, y0 + 4), it('lamp', 58, y0 + 2));
  });
  // the Executive Wing (Meeting Rooms 1 and 2 joined, and grown over the courtyard garden): the garden's trees, fountain and benches go first
  // (the foosball and card tables on its south edge stay). The bike and the two pets move to the corridor and the wing's south aisle.
  for (let i = items.length - 1; i >= 0; i--) {
    const q = items[i];
    if (q.x >= WING.x0 && q.x <= 46 && q.y >= 11 && q.y <= 21) items.splice(i, 1);
  }
  items.push(it('bike', 31, 15), it('dog', 36, 22), it('cat', 40, 22));
  // a desk for each AI executive with its own chair and screen (21 desks: 15 are taken, six are ready for the next hires)
  DESK_SLOTS.forEach(({ x, y }, i) => {
    items.push(it('desk', x, y), it((['computer', 'dualmonitor', 'computer', 'ultrawide'] as const)[i % 4], x, y), it((['papers', 'mug', 'laptop', 'globe'] as const)[i % 4], x + 1, y), it('chair', x + 1, y + 1));
  });
  items.push(it('plant', 60, 15), it('plant', 60, 19), it('plant', 33, 14), it('plant', 33, 18), it('lamp', 37, 15), it('lamp', 45, 19), it('lamp', 53, 15), it('lamp', 57, 19));

  // boardroom: a long table, ten chairs, screens
  items.push(it('table', 20, 38), it('table', 23, 38));
  for (let dx = 0; dx < 6; dx++) items.push(it('chair', 20 + dx, 37), it('chair', 20 + dx, 40));
  items.push(it('chair', 19, 38), it('chair', 19, 39), it('chair', 26, 38), it('chair', 26, 39));
  items.push(it('whiteboard', 19, 35), it('tv', 23, 35), it('shelf', 26, 35), it('plant', 17, 43), it('plant', 27, 43), it('lamp', 17, 35));
  items.push(it('papers', 21, 38), it('globe', 22, 39), it('mug', 24, 38), it('plate', 25, 39), it('trophy', 20, 39));
  // what the auditorium had: speakers, a podium, a poll board and the events board
  items.push(it('speaker', 17, 37), it('speaker', 27, 37), it('podium', 17, 41), it('pollboard', 21, 35), it('sunflowers', 18, 43));

  // the plaza where the auditorium was: a fountain, palms, benches and flowers, open to the reception
  items.push(it('fountain', 48, 38), it('palm', 42, 34), it('palm', 58, 34), it('palm', 42, 44), it('palm', 58, 44), it('hedge', 44, 32), it('hedge', 52, 32));
  items.push(it('bench', 45, 41), it('bench', 52, 41), it('flowers', 44, 36), it('flowers', 54, 36), it('flowers', 46, 45), it('flowers', 51, 45), it('lamp', 40, 33), it('lamp', 60, 33), it('plant', 38, 48), it('plant', 60, 48));

  // lounge
  items.push(it('rug', 36, 26), it('sofa', 36, 25), it('sofa', 36, 28), it('coffeetable', 37, 26), it('mug', 37, 26), it('beanbag', 34, 27), it('beanbag', 41, 27), it('beanbag', 42, 25));
  items.push(it('lamp', 34, 25), it('coffee', 44, 24), it('cooler', 44, 25), it('vending', 44, 27), it('plant', 33, 29), it('balloons', 41, 29), it('mat', 39, 29));

  // music corner
  items.push(it('piano', 4, 36), it('speaker', 6, 36), it('beanbag', 8, 36), it('beanbag', 10, 37), it('beanbag', 8, 39), it('rug', 6, 41), it('sofa', 5, 44), it('frame', 11, 35));
  items.push(it('lamp', 12, 34), it('plant', 13, 34), it('balloons', 12, 40), it('stool', 10, 43), it('stool', 11, 44), it('flowers', 3, 46));

  // reception at the entrance
  items.push(it('table', 27, 45), it('table', 33, 45), it('globe', 28, 45), it('trophy', 34, 45), it('plant', 25, 47), it('plant', 36, 47), it('flowers', 29, 44), it('flowers', 36, 44), it('bench', 22, 46), it('palm', 24, 46));

  // outside: trees and palms along the edges, hedges and flowers by the path
  for (const y of [6, 14, 22, 30, 38]) items.push(it('tree', 0, y), it('tree', 62, y));
  for (const x of [6, 14, 22, 40, 48, 56]) items.push(it('palm', x, 0));
  for (const x of [4, 8, 12, 16, 20, 40, 44, 48, 52, 56]) items.push(it('hedge', x, 50));
  items.push(it('palm', 27, 50), it('palm', 34, 50), it('flowers', 28, 50), it('flowers', 33, 50), it('flowers', 26, 51), it('flowers', 35, 51), it('bench', 23, 50));

  // the nature park south of the building: a beach with a jetty and a boat, a pond with a waterfall, gardens
  items.push(it('sea', 2, 53), it('sand', 2, 58), it('sand', 16, 58), it('dock', 9, 55), it('boat', 4, 54));
  items.push(it('umbrella', 4, 59), it('umbrella', 11, 59), it('beachchair', 2, 61), it('beachchair', 6, 61), it('beachchair', 9, 61), it('beachchair', 13, 61));
  items.push(it('towel', 7, 59), it('sandcastle', 14, 60), it('dogball', 17, 59), it('rocks', 22, 59), it('palm', 19, 58), it('palm', 25, 58), it('palm', 28, 58));
  items.push(it('pond', 36, 54), it('waterfall', 47, 52), it('rocks', 35, 60), it('rocks', 46, 56), it('birdbath', 47, 58));
  items.push(it('flowerbed', 33, 52), it('flowerbed', 33, 61), it('flowerbed', 44, 61), it('flowerbed', 49, 58));
  items.push(it('coffeebar', 20, 54), it('stool', 20, 55), it('stool', 22, 55), it('roundtable', 24, 54), it('stool', 23, 56), it('stool', 26, 55), it('umbrella', 27, 53), it('lamp', 19, 56));
  items.push(it('bench', 38, 61), it('bench', 41, 61), it('lamp', 36, 61), it('lamp', 46, 61), it('lamp', 29, 56), it('lamp', 32, 56));
  items.push(it('palm', 33, 57), it('palm', 33, 59));
  // the woods: pines all round a clearing with a campfire, log seats, a tent and mushrooms
  items.push(it('pinetree', 53, 51), it('pinetree', 56, 51), it('pinetree', 58, 51), it('pinetree', 60, 53), it('pinetree', 52, 54), it('pinetree', 52, 61), it('pinetree', 55, 61), it('pinetree', 58, 61), it('pinetree', 60, 59));
  items.push(it('campfire', 55, 57), it('log', 53, 57), it('log', 57, 57), it('log', 55, 59), it('log', 55, 55), it('tent', 57, 54), it('stump', 53, 59), it('stump', 58, 59), it('firewood', 59, 57));
  items.push(it('mushrooms', 54, 54), it('mushrooms', 53, 56), it('lantern', 57, 56), it('lantern', 54, 58));
  for (const y of [46, 54, 62]) items.push(it('tree', 0, y), it('tree', 62, y));
  for (let x = 2; x < 60; x += 2) if (x !== 30) items.push(it('hedge', x, 64));
  items.push(it('cat', 40, 62), it('dog', 51, 61));

  // ---- the main building, remodelled ----
  // each private office gets a leafy plant and a filing cabinet
  for (let i = 0; i < OFFICES; i++) { const x0 = 3 + i * 6; items.push(it('monstera', x0 + 4, 4), it('filecabinet', x0, 4)); }
  // the desk pods: a cabinet and a bright flower pot at the corners
  pods.forEach(([px, py], i) => items.push(it('filecabinet', px + 7, py), it(['tulips', 'sunflowers', 'orchid', 'lavender'][i % 4] as 'tulips', px, py + 6)));
  // the lounge: an orchid by the sofas
  items.push(it('orchid', 33, 24));
  // reception: flowers
  items.push(it('lavender', 21, 45), it('tulips', 36, 46));

  // ---- Campus East ----
  // the walkway: the team map and chart, plants
  items.push(it('worldmap', 66, 3), it('orgchart', 72, 3), it('kanban', 76, 3), it('plant', 65, 6), it('plant', 79, 6), it('lamp', 70, 6), it('flowers', 75, 6));
  // command center: a wall of dashboards, desks of screens facing it, a table and a board
  items.push(it('tv', 66, 8), it('tv', 69, 8), it('tv', 72, 8), it('tv', 75, 8), it('barchart', 77, 8), it('kanban', 66, 16));
  for (const x of [66, 69, 72, 75]) items.push(it('desk', x, 11), it('dualmonitor', x, 11), it('chair', x + 1, 12), it('desk', x, 14), it('ultrawide', x, 14), it('chair', x + 1, 15));
  items.push(it('rug', 77, 12), it('table', 77, 13), it('papers', 78, 13), it('mug', 77, 14), it('coffee', 79, 9), it('plant', 79, 16), it('plant', 65, 16), it('lamp', 79, 12), it('whiteboard', 70, 16), it('flowers', 78, 16));
  // quiet library: shelves, two reading tables with lamps, a reading nook
  for (const x of [66, 68, 70, 72, 74, 76, 78]) items.push(it('shelf', x, 18));
  items.push(it('table', 67, 22), it('table', 72, 22), it('books', 68, 22), it('books', 73, 23), it('lamp', 69, 23), it('globe', 74, 22));
  for (const x of [67, 68, 69, 72, 73, 74]) items.push(it('chair', x, 21), it('chair', x, 24));
  items.push(it('rug', 66, 27), it('beanbag', 66, 29), it('beanbag', 68, 29), it('sofa', 73, 29), it('lamp', 65, 28), it('plant', 79, 19), it('plant', 65, 19), it('orchid', 70, 30), it('flowers', 79, 30));
  // wellness room: beanbags and yoga mats, lavender and orchids, a fish tank
  items.push(it('fishtank', 73, 33), it('sofa', 66, 44), it('sofa', 71, 44), it('rug', 66, 37), it('rug', 71, 36));
  for (const [x, y] of [[66, 35], [68, 35], [70, 35], [76, 35], [76, 38], [77, 44], [66, 40], [69, 40]] as const) items.push(it('beanbag', x, y));
  for (const [x, y] of [[67, 38], [72, 38], [67, 42], [72, 41]] as const) items.push(it('mat', x, y));
  items.push(it('lavender', 65, 34), it('lavender', 79, 34), it('orchid', 66, 47), it('orchid', 78, 47), it('monstera', 79, 46), it('monstera', 65, 46), it('lamp', 75, 42), it('lamp', 68, 33), it('flowers', 70, 47), it('tulips', 75, 47));
  // focus pods
  for (let i = 0; i < 5; i++) items.push(it('phonebooth', 87 + i * 3, 3), it('lamp', 86 + i * 3, 8), it('plant', 88 + i * 3, 9));
  // workshop: the boards on the wall, four tables with chairs
  items.push(it('kanban', 87, 12), it('whiteboard', 91, 12), it('barchart', 94, 12), it('orgchart', 97, 12));
  for (const [tx, ty] of [[89, 16], [94, 16], [89, 20], [94, 20]] as const) {
    items.push(it('table', tx, ty), it('papers', tx + 1, ty), it('mug', tx, ty + 1));
    for (let dx = 0; dx < 3; dx++) items.push(it('chair', tx + dx, ty - 1), it('chair', tx + dx, ty + 2));
  }
  items.push(it('tv', 99, 14), it('plant', 86, 24), it('plant', 100, 24), it('lamp', 100, 12));
  // event hall: a stage with screens and a podium, then rows of seats either side of an aisle
  items.push(it('tv', 88, 26), it('tv', 96, 26), it('desk', 92, 28), it('computer', 92, 28), it('speaker', 90, 27), it('speaker', 95, 27), it('plant', 86, 26), it('plant', 100, 26), it('flowers', 87, 29), it('flowers', 99, 29), it('sunflowers', 89, 29), it('sunflowers', 97, 29));
  for (const y of [32, 34, 39, 41, 43, 45, 47]) for (let x = 87; x <= 99; x++) if (x < 92 || x > 93) items.push(it('chair', x, y));
  // the main avenue: lamps, flowers and plants down both sides, a meeting gong at the middle
  for (const y of [4, 9, 15, 21, 28, 34, 44]) items.push(it('lamp', 81, y));
  for (const y of [4, 10, 14, 21, 28, 33, 44]) items.push(it('flowers', 84, y));
  for (const y of [6, 13, 20, 29, 38, 46]) items.push(it('plant', 81, y));
  for (const y of [8, 15, 22, 31, 40, 47]) items.push(it('sunflowers', 84, y));
  items.push(it('gong', 82, 26), it('gong', 33, 47));
  items.push(it('eventboard', 24, 45), it('eventboard', 70, 6));
  items.push(it('pollboard', 69, 3), it('pollboard', 30, 10), it('kanban', 96, 24));
  // ---- Campus North ----
  // sales floor: rows of desks facing each other, with the targets and pipeline on the wall
  items.push(it('kanban', 106, 3), it('barchart', 110, 3), it('worldmap', 114, 3), it('pollboard', 117, 3));
  for (const y of [6, 11]) for (const x of [106, 110, 114]) items.push(it('desk', x, y), it(x === 110 ? 'ultrawide' : 'computer', x, y), it('chair', x, y + 1), it('desk', x, y + 3), it('dualmonitor', x, y + 3), it('chair', x + 1, y + 2), it('papers', x + 1, y));
  items.push(it('plant', 105, 17), it('plant', 118, 17), it('lamp', 118, 5), it('cooler', 105, 4), it('gong', 118, 9));
  // client suite: a long meeting table, a screen, a coffee bar and a sofa corner
  items.push(it('tv', 111, 19), it('whiteboard', 107, 19), it('shelf', 115, 19), it('table', 108, 23), it('table', 111, 23), it('papers', 109, 23), it('globe', 112, 24), it('flowers', 115, 22));
  for (let dx = 0; dx < 6; dx++) items.push(it('chair', 108 + dx, 22), it('chair', 108 + dx, 25));
  items.push(it('coffeebar', 106, 29), it('stool', 106, 30), it('stool', 108, 30), it('rug', 113, 28), it('sofa', 112, 31), it('coffeetable', 114, 29), it('mug', 114, 29), it('plant', 105, 20), it('plant', 118, 32), it('lamp', 118, 29), it('frame', 106, 19));
  // client lounge: sofas round a low table, a fish tank, flowers and coffee
  items.push(it('rug', 108, 38), it('sofa', 107, 36), it('sofa', 107, 41), it('armchair', 113, 38), it('armchair', 113, 40), it('coffeetable', 109, 39), it('mug', 109, 39), it('fishtank', 115, 35), it('coffee', 106, 35));
  items.push(it('orchid', 105, 47), it('lavender', 118, 47), it('monstera', 118, 35), it('monstera', 105, 36), it('lamp', 117, 43), it('frame', 110, 34), it('vending', 117, 46), it('plant', 112, 47), it('tulips', 109, 47));
  // data lab: charts on the wall, desks with big screens, shelves
  items.push(it('barchart', 126, 3), it('kanban', 130, 3), it('orgchart', 134, 3), it('tv', 138, 3), it('shelf', 126, 12), it('shelf', 128, 12), it('lamp', 140, 5));
  for (const x of [127, 131, 135]) items.push(it('desk', x, 6), it('ultrawide', x, 6), it('chair', x + 1, 7), it('desk', x, 9), it('dualmonitor', x, 9), it('chair', x + 1, 10));
  items.push(it('plant', 140, 12), it('plant', 125, 5), it('coffee', 139, 6));
  // training room: a stage with screens and a podium, rows of chairs
  items.push(it('tv', 129, 15), it('tv', 136, 15), it('whiteboard', 132, 15), it('desk', 132, 17), it('computer', 132, 17), it('speaker', 127, 16), it('speaker', 138, 16), it('plant', 125, 16), it('plant', 140, 16), it('flowers', 128, 18), it('flowers', 137, 18), it('podium', 134, 18));
  for (const y of [21, 23, 25, 27]) for (let x = 126; x <= 139; x++) if (x < 132 || x > 133) items.push(it('chair', x, y));
  // finance operations: desk pods, a filing wall, printing and water
  items.push(it('filecabinet', 125, 31), it('filecabinet', 126, 31), it('filecabinet', 127, 31), it('barchart', 129, 31), it('valueswall', 132, 31), it('noticeboard', 137, 31));
  for (const y of [34, 40]) for (const x of [126, 130, 134, 138]) items.push(it('desk', x, y), it('dualmonitor', x, y), it('chair', x, y + 1), it('desk', x, y + 3), it('computer', x, y + 3), it('chair', x + 1, y + 2), it('papers', x + 1, y));
  items.push(it('printer', 125, 47), it('cooler', 126, 47), it('plant', 140, 47), it('plant', 140, 32), it('lamp', 132, 47));
  // the north avenue: lamps, flowers and plants down both sides
  for (const y of [4, 10, 16, 23, 31, 40, 46]) items.push(it('lamp', 120, y));
  for (const y of [5, 11, 20, 28, 37, 45]) items.push(it('flowers', 123, y));
  for (const y of [7, 14, 25, 34, 42]) items.push(it('plant', 120, y));
  for (const y of [9, 18, 30, 39]) items.push(it('sunflowers', 123, y));
  items.push(it('gong', 121, 26), it('eventboard', 121, 6), it('pollboard', 122, 34));
  // outside Campus North: a path to the front door, trees, hedges and a picnic terrace
  for (const y of [6, 14, 22, 30, 38, 46, 54, 62]) items.push(it('tree', 142, y));
  for (let x = 102; x < 141; x += 2) if (x !== 122) items.push(it('hedge', x, 64));
  items.push(it('palm', 121, 50), it('palm', 124, 50), it('flowers', 120, 51), it('flowers', 125, 51), it('lamp', 121, 52), it('lamp', 124, 52));
  for (const [tx, ty] of [[108, 55], [115, 55], [130, 55], [136, 58]] as const) items.push(it('roundtable', tx, ty), it('stool', tx - 1, ty), it('stool', tx + 2, ty), it('stool', tx, ty - 1), it('umbrella', tx + 1, ty - 2));
  items.push(it('bench', 110, 60), it('bench', 116, 60), it('bench', 133, 61), it('flowerbed', 106, 58), it('flowerbed', 126, 56), it('flowerbed', 138, 54), it('flowerbed', 120, 60), it('tree', 124, 58), it('palm', 112, 62), it('palm', 130, 58), it('lantern', 113, 58), it('lantern', 135, 56), it('coffeebar', 116, 57), it('stool', 116, 58), it('stool', 118, 58));
  // outside: Campus East's front door, a path to it, trees along the edge and a picnic terrace
  for (let x = 62; x < 101; x += 2) if (x !== 82) items.push(it('hedge', x, 64));
  items.push(it('palm', 81, 50), it('palm', 84, 50), it('flowers', 80, 51), it('flowers', 85, 51), it('lamp', 81, 52), it('lamp', 84, 52));
  for (const [tx, ty] of [[68, 55], [75, 55], [92, 55], [97, 58]] as const) items.push(it('roundtable', tx, ty), it('stool', tx - 1, ty), it('stool', tx + 2, ty), it('stool', tx, ty - 1), it('umbrella', tx + 1, ty - 2));
  items.push(it('bench', 70, 60), it('bench', 76, 60), it('bench', 93, 61), it('flowerbed', 66, 58), it('flowerbed', 86, 56), it('flowerbed', 98, 54), it('flowerbed', 80, 60));
  items.push(it('tree', 84, 58), it('tree', 88, 61), it('palm', 72, 62), it('palm', 90, 58), it('lantern', 73, 58), it('lantern', 95, 56), it('lamp', 79, 56), it('lamp', 88, 54), it('coffeebar', 76, 57), it('stool', 76, 58), it('stool', 78, 58));

  // Campus East's rooms, rebuilt as department offices: out with the game room, library, wellness room, workshop, event hall and focus pods
  for (let i = items.length - 1; i >= 0; i--) { const q = items[i]; if ((q.x >= 65 && q.x <= 79 && q.y >= 8 && q.y <= 48) || (q.x >= 86 && q.x <= 100 && q.y >= 3 && q.y <= 48)) items.splice(i, 1); }
  // Each department gets its own office: dashboards and a board on the north wall, desk pairs facing each other for the team (the head and the staff to come), plants and filing at the corners.
  // West rooms have their door on the east wall, east rooms on the west wall, so the desks start away from the door side.
  const dept = (x0: number, y0: number, x1: number, y1: number, door: 'e' | 'w', screen: 'barchart' | 'kanban' | 'orgchart' | 'worldmap') => {
    const xs = door === 'e' ? [x0 + 1, x0 + 5, x0 + 9] : [x0 + 1, x0 + 5, x0 + 9];
    items.push(it('tv', x0 + 2, y0), it(screen, x0 + 6, y0), it('whiteboard', x0 + 10, y0), it('plant', door === 'e' ? x0 : x1, y0), it('filecabinet', door === 'e' ? x1 : x0, y0));
    let n = 0;
    for (let y = y0 + 2; y + 3 <= y1; y += 5) {
      for (const x of xs) {
        items.push(it('desk', x, y), it(n % 2 ? 'dualmonitor' : 'computer', x, y), it('papers', x + 1, y), it('chair', x, y + 1));
        items.push(it('chair', x, y + 2), it('desk', x, y + 3), it(n % 2 ? 'computer' : 'dualmonitor', x, y + 3), it('mug', x + 1, y + 3));
        n++;
      }
    }
    items.push(it('plant', door === 'e' ? x0 : x1, y1), it('lamp', door === 'e' ? x1 : x0, y1), it('printer', door === 'e' ? x1 : x0, y1 - 1));
  };
  dept(65, 8, 79, 14, 'e', 'barchart');   // Finance, Tax & Compliance
  dept(65, 19, 79, 25, 'e', 'kanban');    // Operations
  dept(65, 30, 79, 36, 'e', 'orgchart');  // People, Tasks & Product
  dept(65, 41, 79, 47, 'e', 'worldmap');  // Customer Support
  dept(86, 4, 100, 11, 'w', 'worldmap');  // Marketing & Growth
  dept(86, 16, 100, 23, 'w', 'barchart'); // NDI
  dept(86, 28, 100, 35, 'w', 'kanban');   // Engineering
  dept(86, 40, 100, 47, 'w', 'orgchart'); // Revenue
  // the gardens between the houses: trees, flower beds and lamps beside the path to each door
  for (const gy of [16, 27, 38]) items.push(it('tree', 66, gy), it('tree', 78, gy), it('flowerbed', 68, gy), it('flowerbed', 75, gy), it('lamp', 70, gy), it('lamp', 73, gy + 1));
  for (const gy of [13, 25, 37]) items.push(it('tree', 87, gy), it('tree', 99, gy), it('flowerbed', 89, gy), it('flowerbed', 96, gy), it('lamp', 91, gy), it('lamp', 94, gy + 1));

  // the Executive Suite's lower rooms: out with the old lounge and boardroom furniture, in with the new
  for (let i = items.length - 1; i >= 0; i--) { const q = items[i]; if (q.x >= 33 && q.x <= 60 && q.y >= 22 && q.y <= 31) items.splice(i, 1); }
  // lounge (x 33-38, y 24-30): a vertical sofa on the west wall, a low table, armchairs and a reading corner. The door row (x 35-36, y 24-25) stays clear.
  items.push(it('rug', 35, 27), it('sofa', 33, 26, 1), it('coffeetable', 35, 28), it('armchair', 37, 27), it('armchair', 37, 29), it('mug', 35, 28));
  items.push(it('plant', 33, 24), it('plant', 38, 24), it('lamp', 38, 30), it('fishtank', 36, 30), it('frame', 34, 30), it('dog', 36, 26), it('cat', 38, 28));
  // kitchen (x 40-44, y 24-30): a counter run along the south wall with the sink and fridge, a coffee point at the door side, and a small table
  items.push(it('fridge', 44, 24), it('coffee', 43, 24), it('cooler', 40, 24), it('counter', 40, 30), it('sink', 42, 30), it('counter', 43, 30));
  items.push(it('roundtable', 41, 26), it('stool', 40, 27), it('stool', 43, 27), it('plate', 41, 26), it('mug', 42, 27), it('vending', 44, 28), it('bin', 40, 29));
  // restrooms (x 46-48, y 24-30): three cubicles down the east side, basins on the west side, the door at the top left
  items.push(it('toilet', 48, 25), it('toilet', 48, 27), it('toilet', 48, 29), it('sink', 46, 26), it('sink', 46, 28), it('mirror', 46, 30), it('plant', 47, 30), it('bin', 46, 29));
  // the Chief of Staff's office (x 55-60, y 12-17): his desk and chair come with the desk list; a board, shelves, a rug and a seating corner for colleagues. The doorway (x 56-57, y 17) stays clear.
  items.push(it('whiteboard', 55, 12), it('shelf', 58, 12), it('plant', 60, 13), it('rug', 56, 15), it('loveseat', 58, 16), it('armchair', 55, 16), it('lamp', 55, 17), it('plant', 60, 17), it('frame', 60, 14), it('coffeetable', 58, 15));
  // the agents' boardroom (x 50-60, y 24-30): a long table with chairs both sides, a board and a screen on the north wall, a standing place for the Chief of Staff
  items.push(it('whiteboard', 51, 24), it('tv', 57, 24), it('table', 54, 27), it('table', 57, 27));
  for (let dx = 0; dx < 6; dx++) items.push(it('chair', 54 + dx, 26), it('chair', 54 + dx, 29));
  items.push(it('papers', 55, 27), it('mug', 58, 28), it('plant', 60, 25), it('plant', 50, 30), it('lamp', 60, 24), it('flowers', 50, 24), it('shelf', 50, 28));
  items.push(it('dog', 36, 22), it('cat', 40, 22));
  return { w, h, walls, zones, spawn: { x: 31, y: 47.6 }, items, buildArea: { x: 0, y: 0, w, h }, style: 'hq' };
}

/** A new empty space: a wooden floor inside brick walls, ready to be built. */
export function buildBlank(): MapDef {
  seq = 300;
  const w = 40;
  const h = 30;
  const walls = grid(w, h);
  wallRect(walls, 0, 0, w - 1, 0);
  wallRect(walls, 0, h - 1, w - 1, h - 1);
  wallRect(walls, 0, 0, 0, h - 1);
  wallRect(walls, w - 1, 0, w - 1, h - 1);
  const zones: Zone[] = [{ id: 'room', name: 'Room', kind: 'area', x: 1, y: 1, w: w - 2, h: h - 2, floor: 'wood' }];
  return { w, h, walls, zones, spawn: { x: 20, y: 15 }, items: [], buildArea: { x: 1, y: 1, w: w - 2, h: h - 2 }, style: 'hq' };
}

export type TemplateName = 'team' | 'personal' | 'hq' | 'blank';

export function buildTemplate(name: TemplateName, people: (HqPerson | undefined)[] = []): MapDef {
  return name === 'personal' ? buildPersonalOffice() : name === 'hq' ? buildHQ(people) : name === 'blank' ? buildBlank() : buildTeamOffice();
}
