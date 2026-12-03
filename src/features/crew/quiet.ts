// Quiet mode: for a call or a meeting, switch the village's sounds and voices off for a while. It is a choice you make on this browser (a button),
// it ends by itself, and it only silences SOUND: banners and the bell still show everything.
const KEY = 'crew-quiet-until';

/** Pure: is it quiet at `now` given the saved end time. */
export const isQuietAt = (until: number | null | undefined, now: number): boolean => typeof until === 'number' && Number.isFinite(until) && until > now;

export function quietUntil(): number | null {
  try { const raw = localStorage.getItem(KEY); const n = raw ? Number(raw) : NaN; return Number.isFinite(n) ? n : null; } catch { return null; }
}
export const isQuiet = (now = Date.now()): boolean => isQuietAt(quietUntil(), now);

/** Quiet for `minutes` from now, or back on when null. Called only from a button. */
export function setQuiet(minutes: number | null, now = Date.now()): void {
  try {
    if (minutes === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(now + Math.max(1, Math.min(24 * 60, Math.round(minutes))) * 60_000));
    window.dispatchEvent(new Event('crew-quiet-changed'));
  } catch { /* private window: nothing is remembered */ }
}

/** Minutes left, rounded up, or 0. */
export const quietMinutesLeft = (now = Date.now()): number => { const u = quietUntil(); return isQuietAt(u, now) ? Math.ceil(((u as number) - now) / 60_000) : 0; };
