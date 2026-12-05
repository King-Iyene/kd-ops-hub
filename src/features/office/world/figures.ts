// The executives' bodies: pictures of real 3D characters (public/crew/figures/<id>.png), made by tools/figures from free Mixamo characters.
// One sheet per character: four rows (front, left, right, back) and ten columns (standing, sitting, then eight walking frames).
// Nothing here draws: it only finds the right sheet for a person and says where the feet and the head are in the picture.
// A missing manifest or picture is fine: the caller keeps drawing the built-in body.
import { idHash } from './routine';

export interface FigureSheet {
  img: HTMLImageElement;
  fw: number; fh: number; cols: number; walk: number;
  /** rows of the standing picture where the head top and the soles of the feet are (so any character is drawn at the same size, feet on the ground) */
  top: number; bottom: number;
}

interface Manifest { frame: [number, number]; cols: number; walk: number; ids: string[] }

let manifest: Manifest | null = null;
let manifestState: 'idle' | 'loading' | 'failed' | 'ready' = 'idle';
const sheets = new Map<string, { sheet: FigureSheet | null; failed: boolean }>();

/** Who wears which character. Anyone not listed gets one from the pool, always the same one for the same person (the pool is every character in the manifest). */
export const FIGURE_FOR: Record<string, string> = {};

function loadManifest() {
  if (manifestState !== 'idle' || typeof fetch === 'undefined') return;
  manifestState = 'loading';
  fetch('/crew/figures/figures.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no manifest'))))
    .then((m: Manifest) => { manifest = m; manifestState = 'ready'; })
    .catch(() => { manifestState = 'failed'; });
}

/** The character a person wears (its id), or null while the list is not known. */
export function figureIdFor(slug: string): string | null {
  loadManifest();
  if (!manifest || manifest.ids.length === 0) return null;
  const want = FIGURE_FOR[slug];
  if (want && manifest.ids.includes(want)) return want;
  return manifest.ids[idHash('figure:' + slug) % manifest.ids.length] ?? null;
}

/** The rows where something is drawn in the standing picture. */
function measure(img: HTMLImageElement, fw: number, fh: number): { top: number; bottom: number } {
  const c = document.createElement('canvas');
  c.width = fw; c.height = fh;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return { top: 0, bottom: fh - 1 };
  x.drawImage(img, 0, 0, fw, fh, 0, 0, fw, fh);
  const d = x.getImageData(0, 0, fw, fh).data;
  let top = fh, bottom = 0;
  for (let y = 0; y < fh; y++) for (let xx = 0; xx < fw; xx++) if (d[(y * fw + xx) * 4 + 3] > 40) { if (y < top) top = y; if (y > bottom) bottom = y; }
  return top < bottom ? { top, bottom } : { top: 0, bottom: fh - 1 };
}

/** The sheet for this person once it has loaded, otherwise null (also for good if it is missing). Cheap to call every frame. */
export function sheetFor(slug: string): FigureSheet | null {
  const id = figureIdFor(slug);
  if (!id || !manifest || typeof Image === 'undefined') return null;
  let e = sheets.get(id);
  if (!e) {
    const m = manifest;
    const entry: { sheet: FigureSheet | null; failed: boolean } = { sheet: null, failed: false };
    const img = new Image();
    img.onload = () => {
      const { top, bottom } = measure(img, m.frame[0], m.frame[1]);
      entry.sheet = { img, fw: m.frame[0], fh: m.frame[1], cols: m.cols, walk: m.walk, top, bottom };
    };
    img.onerror = () => { entry.failed = true; };
    img.src = `/crew/figures/${id}.png`;
    sheets.set(id, entry);
    e = entry;
  }
  return e.failed ? null : e.sheet;
}
