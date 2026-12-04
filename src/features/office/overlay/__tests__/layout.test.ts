import { describe, expect, it } from 'vitest';
import { leaderEnd, placeCallouts, type Anchor } from '../layout';

const a = (id: string, x: number, y: number): Anchor => ({ id, x, y, w: 120, h: 24 });
const hit = (p: { x: number; y: number; w: number; h: number }, q: { x: number; y: number; w: number; h: number }) => p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y;

describe('placeCallouts', () => {
  it('keeps labels apart and inside the frame', () => {
    const anchors = [a('a', 300, 200), a('b', 330, 210), a('c', 360, 190), a('d', 320, 240), a('e', 80, 40), a('f', 560, 330)];
    const out = placeCallouts(anchors, { w: 640, h: 360 });
    for (let i = 0; i < out.length; i++) {
      expect(out[i].x).toBeGreaterThanOrEqual(0); expect(out[i].y).toBeGreaterThanOrEqual(0);
      expect(out[i].x + out[i].w).toBeLessThanOrEqual(640); expect(out[i].y + out[i].h).toBeLessThanOrEqual(360);
      for (let j = i + 1; j < out.length; j++) expect(hit(out[i], out[j])).toBe(false);
    }
  });
  it('gives the first label its nearest spot', () => {
    const [p] = placeCallouts([a('a', 300, 200)], { w: 640, h: 360 });
    expect(Math.hypot(p.x - 300, p.y - 200)).toBeLessThan(160);
  });
  it('returns nothing for nothing and survives a tiny frame', () => {
    expect(placeCallouts([], { w: 100, h: 100 })).toEqual([]);
    const [p] = placeCallouts([a('a', 50, 50)], { w: 100, h: 60 });
    expect(p.x).toBeGreaterThanOrEqual(4);
  });
  it('joins the leader to the side facing the desk', () => {
    expect(leaderEnd({ id: 'a', x: 100, y: 100, w: 100, h: 20, ax: 150, ay: 200 })).toEqual({ x: 150, y: 120 });
    expect(leaderEnd({ id: 'a', x: 100, y: 100, w: 100, h: 20, ax: 20, ay: 110 })).toEqual({ x: 100, y: 110 });
  });
});
