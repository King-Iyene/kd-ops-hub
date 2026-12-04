// Natural voices for the agents, running inside the browser: no service, no key, no cost per word.
// The model (Kokoro, open source, about 90 MB) is downloaded once, only when the owner switches it on, then kept by the browser.
// Until it is ready (or if it cannot run on this computer) the plain browser voices in voice.ts are used, so nothing breaks.

import { useSyncExternalStore } from 'react';

export interface NeuralVoice { id: string; label: string; accent: 'US' | 'UK'; gender: 'F' | 'M' }

export const NEURAL_VOICES: NeuralVoice[] = [
  { id: 'am_michael', label: 'Michael, US man, warm', accent: 'US', gender: 'M' },
  { id: 'am_adam', label: 'Adam, US man, deep', accent: 'US', gender: 'M' },
  { id: 'am_eric', label: 'Eric, US man, clear', accent: 'US', gender: 'M' },
  { id: 'am_fenrir', label: 'Fenrir, US man, strong', accent: 'US', gender: 'M' },
  { id: 'am_onyx', label: 'Onyx, US man, low', accent: 'US', gender: 'M' },
  { id: 'am_puck', label: 'Puck, US man, light', accent: 'US', gender: 'M' },
  { id: 'bm_george', label: 'George, UK man, calm', accent: 'UK', gender: 'M' },
  { id: 'bm_lewis', label: 'Lewis, UK man, smooth', accent: 'UK', gender: 'M' },
  { id: 'bm_fable', label: 'Fable, UK man, storyteller', accent: 'UK', gender: 'M' },
  { id: 'bm_daniel', label: 'Daniel, UK man, crisp', accent: 'UK', gender: 'M' },
  { id: 'af_heart', label: 'Heart, US woman, warm', accent: 'US', gender: 'F' },
  { id: 'af_bella', label: 'Bella, US woman, bright', accent: 'US', gender: 'F' },
  { id: 'af_nicole', label: 'Nicole, US woman, soft', accent: 'US', gender: 'F' },
  { id: 'af_nova', label: 'Nova, US woman, sharp', accent: 'US', gender: 'F' },
  { id: 'af_sky', label: 'Sky, US woman, airy', accent: 'US', gender: 'F' },
  { id: 'af_kore', label: 'Kore, US woman, firm', accent: 'US', gender: 'F' },
  { id: 'bf_emma', label: 'Emma, UK woman, polished', accent: 'UK', gender: 'F' },
  { id: 'bf_isabella', label: 'Isabella, UK woman, gentle', accent: 'UK', gender: 'F' },
  { id: 'bf_alice', label: 'Alice, UK woman, brisk', accent: 'UK', gender: 'F' },
  { id: 'bf_lily', label: 'Lily, UK woman, young', accent: 'UK', gender: 'F' },
];

/** A different, fitting voice for each executive until the owner picks another. */
export const DEFAULT_VOICE: Record<string, string> = {
  cfo: 'am_michael', finance_head: 'bm_george', controller: 'am_adam', engineering_head: 'bm_lewis',
  ndi_head: 'bf_emma', marketing_head: 'af_bella', ops_head: 'am_eric', people_head: 'bf_isabella',
};

export const BROWSER_VOICE = 'browser';

const MAP_KEY = 'crew.voice.map';
const ON_KEY = 'crew.voice.neural';
const SPEED_KEY = 'crew.voice.speed';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const safeStore = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function readVoiceMap(store: Store | null = safeStore()): Record<string, string> {
  try { const v = JSON.parse(store?.getItem(MAP_KEY) ?? '{}'); return v && typeof v === 'object' ? v as Record<string, string> : {}; } catch { return {}; }
}

/** The voice id to use for an agent: the owner's choice, else the default for that job, else a stable pick from the whole list. */
export function voiceChoice(slug: string, map: Record<string, string> = readVoiceMap()): string {
  const chosen = map[slug];
  if (chosen === BROWSER_VOICE || NEURAL_VOICES.some((v) => v.id === chosen)) return chosen;
  if (DEFAULT_VOICE[slug]) return DEFAULT_VOICE[slug];
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return NEURAL_VOICES[h % NEURAL_VOICES.length].id;
}

export function setVoiceChoice(slug: string, id: string, store: Store | null = safeStore()): void {
  try { store?.setItem(MAP_KEY, JSON.stringify({ ...readVoiceMap(store), [slug]: id })); } catch { /* private window */ }
}

export const neuralWanted = (store: Store | null = safeStore()): boolean => store?.getItem(ON_KEY) === '1';
export const setNeuralWanted = (on: boolean, store: Store | null = safeStore()): void => { try { store?.setItem(ON_KEY, on ? '1' : '0'); } catch { /* private window */ } };

export const readSpeed = (store: Store | null = safeStore()): number => {
  const n = Number(store?.getItem(SPEED_KEY) ?? '1');
  return Number.isFinite(n) && n >= 0.7 && n <= 1.4 ? n : 1;
};
export const setSpeed = (n: number, store: Store | null = safeStore()): void => { try { store?.setItem(SPEED_KEY, String(n)); } catch { /* private window */ } };

/** Short pieces, so the first words play while the rest is still being made. */
export function splitForSpeech(text: string, max = 200): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?;:]+[.!?;:]*\s*/g) ?? [];
  const out: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + s).length > max && cur) { out.push(cur.trim()); cur = ''; }
    if (s.length > max) {
      for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max).trim());
    } else cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter((p) => /[a-z0-9]/i.test(p));
}

// ---- engine state, shared by every screen ----
export type NeuralState = { status: 'off' | 'loading' | 'ready' | 'error'; progress: number; error?: string };
let state: NeuralState = { status: 'off', progress: 0 };
const listeners = new Set<() => void>();
const setState = (s: NeuralState) => { state = s; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useNeuralState = (): NeuralState => useSyncExternalStore(subscribe, () => state, () => state);
export const neuralReady = (): boolean => state.status === 'ready';

interface KokoroLike { generate(text: string, opts: { voice: string; speed?: number }): Promise<{ audio: Float32Array; sampling_rate: number }> }
let engine: KokoroLike | null = null;
let loading: Promise<void> | null = null;

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';

/** Downloads and starts the voice model (once). Safe to call again. */
export function loadNeural(): Promise<void> {
  if (engine) return Promise.resolve();
  if (loading) return loading;
  setState({ status: 'loading', progress: 0 });
  loading = (async () => {
    try {
      const { KokoroTTS } = await import('kokoro-js');
      const files = new Map<string, { loaded: number; total: number }>();
      const tts = await KokoroTTS.from_pretrained(MODEL, {
        dtype: 'q8', device: 'wasm',
        progress_callback: (p: { status?: string; file?: string; loaded?: number; total?: number }) => {
          if (p.status === 'progress' && p.file && p.total) {
            files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
            let l = 0; let t = 0;
            files.forEach((f) => { l += f.loaded; t += f.total; });
            if (t > 0) setState({ status: 'loading', progress: Math.min(0.99, l / t) });
          }
        },
      });
      engine = tts as unknown as KokoroLike;
      setNeuralWanted(true);
      setState({ status: 'ready', progress: 1 });
    } catch (e) {
      loading = null;
      setState({ status: 'error', progress: 0, error: e instanceof Error ? e.message : 'The voice model could not start' });
    }
  })();
  return loading;
}

// ---- playback ----
let ctx: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let token = 0;

/** Stops any neural speech right now. */
export function stopNeural(): void {
  token++;
  try { currentSource?.stop(); } catch { /* already finished */ }
  currentSource = null;
}

/** Speaks with a neural voice. Resolves when it has finished or was stopped. */
export async function speakNeural(text: string, voiceId: string): Promise<void> {
  if (!engine) return;
  const mine = ++token;
  try { currentSource?.stop(); } catch { /* already finished */ }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  ctx = ctx ?? new AC();
  if (ctx.state === 'suspended') await ctx.resume();
  const pieces = splitForSpeech(text);
  const speed = readSpeed();
  // make the next piece while the current one plays
  let next = pieces.length ? engine.generate(pieces[0], { voice: voiceId, speed }) : null;
  for (let i = 0; i < pieces.length; i++) {
    const audio = await next!;
    if (mine !== token) return;
    next = i + 1 < pieces.length ? engine.generate(pieces[i + 1], { voice: voiceId, speed }) : null;
    const buf = ctx.createBuffer(1, audio.audio.length, audio.sampling_rate);
    buf.copyToChannel(audio.audio as Float32Array<ArrayBuffer>, 0);
    await new Promise<void>((resolve) => {
      const src = ctx!.createBufferSource();
      src.buffer = buf;
      src.connect(ctx!.destination);
      src.onended = () => resolve();
      currentSource = src;
      src.start();
    });
    if (mine !== token) return;
  }
}
