// A hands-free conversation with one agent: you talk, it is sent, and when the agent answers the answer is spoken, then it listens again.
// Agents answer when they next run (not instantly), so between sending and the reply the call simply waits and says so.

import { useCallback, useEffect, useRef, useState } from 'react';
import { listen, micProblem, speak, stopSpeaking } from './voice';

export type CallState = 'idle' | 'listening' | 'sending' | 'waiting' | 'speaking';

export interface CallMessage { id: string; from_agent: string | null; to_owner?: boolean | null; body: string }

export const CALL_LABEL: Record<CallState, string> = {
  idle: 'Not in a call',
  listening: 'Listening, go ahead',
  sending: 'Sending',
  waiting: 'Waiting for their answer',
  speaking: 'Speaking, tap to skip',
};

/** The agent's newest messages to you that we have not spoken and did not exist when you sent yours. */
export function newReplies(messages: CallMessage[], agentId: string, known: Set<string>): CallMessage[] {
  return messages.filter((m) => m.from_agent === agentId && m.to_owner && !known.has(m.id));
}

/** Does this sentence start with "hey <name>" (or hi / ok)? Returns who and what followed. */
export function matchWake(text: string, names: { id: string; first: string }[]): { id: string; rest: string } | null {
  const t = text.trim();
  for (const n of names) {
    const m = new RegExp(`^(?:hey|hi|hello|ok|okay)[ ,]+${n.first.replace(/[^a-z]/gi, '')}\\b[ ,.:!]*(.*)$`, 'i').exec(t);
    if (m) return { id: n.id, rest: m[1].trim() };
  }
  return null;
}

export function useVoiceCall(opts: {
  agentId: string; slug: string; name: string; messages: CallMessage[];
  send: (text: string) => Promise<void>;
  onProblem: (text: string) => void;
}) {
  const { agentId, slug, name, messages, send, onProblem } = opts;
  const [state, setState] = useState<CallState>('idle');
  const [heard, setHeard] = useState('');
  const active = useRef(false);
  const stopMic = useRef<(() => void) | null>(null);
  const known = useRef<Set<string>>(new Set());
  const stateRef = useRef<CallState>('idle');
  const go = (s: CallState) => { stateRef.current = s; setState(s); };

  const listenAgain = useCallback((delay = 0) => {
    const begin = () => {
      if (!active.current) return;
      go('listening');
      let last = '';
      stopMic.current = listen(
        (t) => { last = t; setHeard(t); },
        (problem) => {
          if (!active.current) return;
          if (problem && problem !== 'no-speech') { onProblem(micProblem(problem)); active.current = false; go('idle'); return; }
          const said = last.trim();
          if (said) {
            go('sending');
            known.current = new Set(messages.filter((m) => m.from_agent === agentId).map((m) => m.id));
            send(said).then(() => { if (active.current) go('waiting'); }, () => { if (active.current) listenAgain(600); });
          } else listenAgain(300);
        },
      );
    };
    if (delay) window.setTimeout(begin, delay); else begin();
  }, [agentId, messages, send, onProblem]);

  const start = useCallback((firstText?: string) => {
    stopSpeaking();
    active.current = true;
    setHeard('');
    if (firstText) {
      go('sending');
      known.current = new Set(messages.filter((m) => m.from_agent === agentId).map((m) => m.id));
      send(firstText).then(() => { if (active.current) go('waiting'); }, () => { if (active.current) listenAgain(600); });
    } else listenAgain();
  }, [agentId, messages, send, listenAgain]);

  const stop = useCallback(() => {
    active.current = false;
    stopMic.current?.();
    stopSpeaking();
    go('idle');
  }, []);

  /** Skip what is being said and go back to listening. */
  const skip = useCallback(() => { if (stateRef.current === 'speaking') stopSpeaking(); }, []);

  // the answer arrives: say it, then listen again
  useEffect(() => {
    if (!active.current || stateRef.current !== 'waiting') return;
    const fresh = newReplies(messages, agentId, known.current);
    if (fresh.length === 0) return;
    fresh.forEach((m) => known.current.add(m.id));
    go('speaking');
    const text = [...fresh].reverse().map((m) => m.body).join('. ');
    void speak(text, slug).then(() => { if (active.current) listenAgain(250); });
  }, [messages, agentId, slug, name, listenAgain]);

  useEffect(() => () => { active.current = false; stopMic.current?.(); stopSpeaking(); }, []);

  return { state, heard, start, stop, skip, inCall: state !== 'idle' };
}

/** Listens in the background for "hey <name>". Pauses while `enabled` is false (for instance during a call). */
export function useWakeWord(enabled: boolean, names: { id: string; first: string }[], onWake: (id: string, rest: string) => void, onProblem: (text: string) => void) {
  const namesRef = useRef(names);
  namesRef.current = names;
  const wakeRef = useRef(onWake);
  wakeRef.current = onWake;
  const problemRef = useRef(onProblem);
  problemRef.current = onProblem;
  useEffect(() => {
    if (!enabled || names.length === 0) return undefined;
    let alive = true;
    let stopMic: (() => void) | null = null;
    const round = () => {
      if (!alive) return;
      let last = '';
      stopMic = listen(
        (t) => { last = t; },
        (problem) => {
          if (!alive) return;
          if (problem && problem !== 'no-speech') { problemRef.current(micProblem(problem)); return; }
          const hit = last ? matchWake(last, namesRef.current) : null;
          if (hit) { alive = false; wakeRef.current(hit.id, hit.rest); return; }
          window.setTimeout(round, 300);
        },
      );
    };
    round();
    return () => { alive = false; stopMic?.(); };
  }, [enabled, names.length]);
}
