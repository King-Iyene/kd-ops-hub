// A player for an agent's spoken message: play, pause, step back or forward a sentence, and drag to any sentence. Free: it uses the same browser (or chosen
// natural) voices as speak(), one sentence at a time, so "pause" and "drag back" work even though a speech engine cannot seek inside one long utterance.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canSpeak, speak, speakable, stopSpeaking } from './voice';
import { isQuiet } from './quiet';

/** The message as sentences to speak. Very short bits are joined to the sentence before, so the voice does not stutter on "No." or "Dr.". */
export function splitSentences(text: string): string[] {
  const t = speakable(text, 4000);
  const parts = t.match(/[^.!?]+[.!?]*\s*/g) ?? [];
  const out: string[] = [];
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length && s.length < 24) out[out.length - 1] += ' ' + s; else out.push(s);
  }
  return out;
}

/** Roughly how long the message takes to hear, in seconds (about 2.6 words a second). */
export function estimateSeconds(sentences: string[]): number {
  const words = sentences.join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 2.6));
}

const OWNER_EVENT = 'kd-voice-owner';

export function useVoicePlayer(id: string, text: string, slug: string) {
  const sentences = useMemo(() => splitSentences(text), [text]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  const at = useRef(0);
  const list = useRef(sentences);
  list.current = sentences;

  const start = useCallback(async (from: number) => {
    const mine = ++run.current;
    stopSpeaking();
    window.dispatchEvent(new CustomEvent(OWNER_EVENT, { detail: id }));
    setFailed(false);
    setPlaying(true);
    // Chrome drops a voice that starts in the same moment as a cancel, so give the cancel a beat
    await new Promise((r) => setTimeout(r, 90));
    if (run.current !== mine) return;
    for (let i = from; i < list.current.length; i++) {
      if (run.current !== mine) return;
      at.current = i; setIndex(i);
      const began = Date.now();
      await speak(list.current[i], slug, { force: true });
      if (run.current !== mine) return;
      // a voice that cannot start answers at once: try this sentence once more, then say so instead of racing through the whole message
      if (Date.now() - began < 150 && list.current[i].length >= 20) {
        const again = Date.now();
        await speak(list.current[i], slug, { force: true });
        if (run.current !== mine) return;
        if (Date.now() - again < 150) { setPlaying(false); setFailed(true); return; }
      }
    }
    if (run.current === mine) { at.current = 0; setIndex(0); setPlaying(false); }
  }, [id, slug]);

  const pause = useCallback(() => { run.current++; stopSpeaking(); setPlaying(false); }, []);
  const play = useCallback(() => { void start(at.current); }, [start]);
  const stop = useCallback(() => { run.current++; stopSpeaking(); at.current = 0; setIndex(0); setPlaying(false); }, []);
  const toggle = useCallback(() => { if (playing) pause(); else play(); }, [playing, pause, play]);
  const seek = useCallback((i: number) => {
    const n = Math.max(0, Math.min(list.current.length - 1, i));
    at.current = n; setIndex(n);
    if (playing) void start(n);
  }, [playing, start]);

  // another player started: this one lets go (the other has already stopped the voice)
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent<string>).detail !== id) { run.current++; setPlaying(false); } };
    window.addEventListener(OWNER_EVENT, on);
    return () => window.removeEventListener(OWNER_EVENT, on);
  }, [id]);
  const live = useRef(false);
  live.current = playing;
  useEffect(() => () => { run.current++; if (live.current) stopSpeaking(); }, []);

  return { supported: canSpeak(), count: sentences.length, index, playing, failed, play, pause, stop, toggle, seek, back: () => seek(at.current - 1), forward: () => seek(at.current + 1), seconds: estimateSeconds(sentences), quiet: isQuiet() };
}
