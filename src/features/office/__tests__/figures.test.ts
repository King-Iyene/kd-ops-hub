import { describe, expect, it, vi } from 'vitest';
import { drawExecutive, type ExecutiveFigure } from '../world/executive';
import { figureIdFor, sheetFor } from '../world/figures';
import { agentAvatar } from '../world/agents';
import type { FigureSheet } from '../world/figures';

// a canvas that remembers every drawImage call
function recorder() {
  const images: unknown[][] = [];
  const target: Record<string, unknown> = {};
  const grad = { addColorStop() { /* nothing */ } };
  const proxy = new Proxy(target, {
    get(_t, k: string) {
      if (k in target) return target[k];
      if (k === 'drawImage') return (...a: unknown[]) => { images.push(a); };
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 30 });
      return () => { /* nothing */ };
    },
    set(_t, k: string, v) { target[k] = v; return true; },
  });
  return { ctx: proxy as unknown as CanvasRenderingContext2D, images };
}

const sheet: FigureSheet = { img: {} as HTMLImageElement, fw: 128, fh: 192, cols: 10, walk: 8, top: 20, bottom: 180 };
const fig = (over: Partial<ExecutiveFigure> = {}): ExecutiveFigure => ({
  x: 40, y: 20, dir: 0, moving: false, name: 'Ada', id: 'agent:ada', avatar: agentAvatar({ slug: 'cfo', color: '#7aa2ff' }), dot: '#3dffa6', sheet, ...over,
});

describe('the 3D character pictures', () => {
  it('draws the picture instead of the built-in body: standing, facing the way the person faces', () => {
    for (const dir of [0, 1, 2, 3] as const) {
      const { ctx, images } = recorder();
      drawExecutive(ctx, fig({ dir }), 1000, true);
      expect(images).toHaveLength(1);
      const [, sx, sy, sw, sh] = images[0] as number[];
      expect([sx, sy, sw, sh]).toEqual([0, dir * 192, 128, 192]);   // the standing column, the row of that direction
    }
  });

  it('shows the sitting column for someone seated', () => {
    const { ctx, images } = recorder();
    drawExecutive(ctx, fig({ seated: true, dir: 3 }), 1000, true);
    const [, sx, sy] = images[0] as number[];
    expect([sx, sy]).toEqual([128, 3 * 192]);
  });

  it('steps through the eight walking frames as the walk goes on, and starts the cycle again after a full turn', () => {
    const cols = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const { ctx, images } = recorder();
      drawExecutive(ctx, fig({ moving: true, speed: 2.2, gait: (i / 40) * Math.PI * 2, dir: 2 }), 1000, true);
      const [, sx] = images[0] as number[];
      cols.add(sx / 128);
    }
    expect([...cols].sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);

    const a = recorder(); drawExecutive(a.ctx, fig({ moving: true, speed: 2.2, gait: 0.3 }), 1000, true);
    const b = recorder(); drawExecutive(b.ctx, fig({ moving: true, speed: 2.2, gait: 0.3 + Math.PI * 2 * 3 }), 1000, true);
    expect((a.images[0] as number[])[1]).toBe((b.images[0] as number[])[1]);
  });

  it('puts the feet on the ground whatever the size of the picture, and the same height for every character', () => {
    const tall: FigureSheet = { ...sheet, top: 0, bottom: 190 };
    const short: FigureSheet = { ...sheet, top: 60, bottom: 150 };
    const heights: number[] = [];
    for (const s of [tall, short]) {
      const { ctx, images } = recorder();
      drawExecutive(ctx, fig({ sheet: s }), 1000, true);
      const [, , , , , dx, dy, dw, dh] = images[0] as number[];
      heights.push((s.bottom - s.top) * (dh / s.fh));
      expect(dx + dw / 2).toBeCloseTo(40 * 36, 5);                          // centred on the person
      expect(dy + s.bottom * (dh / s.fh)).toBeCloseTo(20 * 36 + 11 + 1, 5); // the soles of the feet are where the feet go
    }
    expect(heights[0]).toBeCloseTo(heights[1], 5);
  });

  it('still draws the built-in body when there is no picture', () => {
    const { ctx, images } = recorder();
    drawExecutive(ctx, fig({ sheet: null }), 1000, true);
    expect(images).toHaveLength(0);
  });
});

describe('who wears which character', () => {
  it('knows nothing (and draws nothing) until the list of characters has loaded, and never throws without a network', () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    expect(figureIdFor('hale')).toBeNull();
    expect(sheetFor('hale')).toBeNull();
    vi.unstubAllGlobals();
  });
});
