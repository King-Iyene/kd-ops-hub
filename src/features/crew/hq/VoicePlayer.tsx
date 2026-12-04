// The player on an agent's message, in the style of the guided tour card: Back, Pause or Play, Next, a progress bar you can drag, and the keys it answers to.
// `full` shows the labelled buttons and the hint line (messages and the Command Center); `compact` is a single row (the docks and the brief).
import type { KeyboardEvent } from 'react';
import { useVoicePlayer } from '../voicePlayer';

const I = {
  play: <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden><path d="M3 1l10 6-10 6z" fill="currentColor" /></svg>,
  pause: <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden><path d="M3 1h3v12H3zM8 1h3v12H8z" fill="currentColor" /></svg>,
  back: <svg width="12" height="10" viewBox="0 0 16 12" aria-hidden><path d="M1 1v10M15 1L5 6l10 5z" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>,
  clear: <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden><path d="M1 1l10 10M11 1L1 11" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>,
  next: <svg width="12" height="10" viewBox="0 0 16 12" aria-hidden><path d="M15 1v10M1 1l10 5-10 5z" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>,
};

export function VoicePlayer({ id, text, slug, name, variant = 'full', className }: { id: string; text: string; slug: string; name: string; variant?: 'full' | 'compact'; className?: string }) {
  const p = useVoicePlayer(id, text, slug);
  if (!p.supported || p.count === 0) return null;
  const first = name.split(' ')[0];
  const pct = p.count > 1 ? Math.round(((p.index + 1) / p.count) * 100) : p.playing ? 50 : 0;
  // keys work while the player has focus: Space pauses or plays, the arrows move a sentence
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;   // the bar handles its own arrows
    if (e.key === ' ' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); p.toggle(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); p.back(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); p.forward(); }
    else if (e.key === 'Escape' && p.playing) { e.stopPropagation(); p.pause(); }
  };
  return (
    <div className={`vp vp-${variant} ${className ?? ''}`} role="group" aria-label={`Hear ${first}'s message`} data-playing={p.playing || undefined} onKeyDown={onKey} onClick={(e) => e.stopPropagation()}>
      <div className="vp-row">
        {variant === 'full' ? (
          <>
            <button type="button" className="vp-b vp-txt" onClick={p.back} disabled={p.index === 0} aria-label="Back one sentence">{I.back}Back</button>
            <button type="button" className="vp-b vp-txt vp-main" onClick={p.toggle} aria-label={p.playing ? 'Pause' : `Play ${first}'s voice`}>{p.playing ? I.pause : I.play}{p.playing ? 'Pause' : 'Play'}</button>
            <button type="button" className="vp-b vp-txt" onClick={p.forward} disabled={p.index >= p.count - 1} aria-label="Forward one sentence">Next{I.next}</button>
            <button type="button" className="vp-b vp-txt" onClick={p.stop} disabled={!p.playing && p.index === 0} aria-label="Stop and go back to the start">Stop</button>
            <span className="vp-t" aria-live="polite">{p.failed ? "Voice did not start. Check the sound isn't muted." : p.count > 1 ? `${p.index + 1} of ${p.count}` : `${p.seconds}s`}</span>
          </>
        ) : (
          <>
            <button type="button" className="vp-b vp-main" onClick={p.toggle} aria-label={p.playing ? 'Pause' : `Play ${first}'s voice`} title={p.playing ? 'Pause' : 'Play'}>{p.playing ? I.pause : I.play}</button>
            <button type="button" className="vp-b" onClick={p.back} disabled={p.index === 0} aria-label="Back one sentence" title="Back">{I.back}</button>
            <button type="button" className="vp-b" onClick={p.forward} disabled={p.index >= p.count - 1} aria-label="Forward one sentence" title="Next">{I.next}</button>
            {p.playing || p.index > 0 ? <button type="button" className="vp-b" onClick={p.stop} aria-label="Stop and clear" title="Stop and clear">{I.clear}</button> : null}
          </>
        )}
      </div>
      <div className="vp-track" style={{ ['--pct' as string]: `${pct}%` }}>
        <input type="range" className="vp-bar" min={0} max={Math.max(0, p.count - 1)} step={1} value={p.index} onChange={(e) => p.seek(Number(e.target.value))} aria-label="Position in the message" disabled={p.count < 2} />
      </div>
      {variant === 'full' ? <p className="vp-hint">Space pauses · arrows move · drag the bar to go back</p> : null}
    </div>
  );
}
