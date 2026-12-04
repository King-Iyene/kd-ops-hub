import { describe, expect, it } from 'vitest';
import { BROWSER_VOICE, DEFAULT_VOICE, NEURAL_VOICES, readSpeed, readVoiceMap, setSpeed, setVoiceChoice, splitForSpeech, voiceChoice } from '../voiceEngine';
import { matchWake, newReplies } from '../voiceCall';
import { rankedBrowserVoices } from '../voice';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('voice choice', () => {
  it('gives every default agent a different, real voice', () => {
    const ids = Object.values(DEFAULT_VOICE);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(NEURAL_VOICES.some((v) => v.id === id)).toBe(true));
  });
  it('uses the owner choice, and ignores a voice that does not exist', () => {
    expect(voiceChoice('cfo', { cfo: 'bf_emma' })).toBe('bf_emma');
    expect(voiceChoice('cfo', { cfo: BROWSER_VOICE })).toBe(BROWSER_VOICE);
    expect(voiceChoice('cfo', { cfo: 'nope' })).toBe(DEFAULT_VOICE.cfo);
  });
  it('picks the same voice every time for an unknown agent', () => {
    expect(voiceChoice('new_hire', {})).toBe(voiceChoice('new_hire', {}));
  });
  it('saves and reads back choices and speed', () => {
    const s = memory();
    setVoiceChoice('cfo', 'am_eric', s);
    expect(readVoiceMap(s).cfo).toBe('am_eric');
    setSpeed(1.2, s);
    expect(readSpeed(s)).toBe(1.2);
    setSpeed(5, s);
    expect(readSpeed(s)).toBe(1);
  });
});

describe('splitForSpeech', () => {
  it('splits into short pieces without losing words', () => {
    const text = 'First sentence here. Second one follows! And a third? Yes.';
    expect(splitForSpeech(text, 30).join(' ')).toBe(text);
  });
  it('breaks a very long sentence and drops pieces with nothing to say', () => {
    const parts = splitForSpeech('a'.repeat(450), 200);
    expect(parts.length).toBe(3);
    expect(splitForSpeech('... ;;')).toEqual([]);
  });
});

describe('call helpers', () => {
  const names = [{ id: 'a1', first: 'Hale' }, { id: 'a2', first: 'Margaret' }];
  it('hears "hey <name>" and keeps what follows', () => {
    expect(matchWake('Hey Hale, how is cash?', names)).toEqual({ id: 'a1', rest: 'how is cash?' });
    expect(matchWake('ok margaret', names)).toEqual({ id: 'a2', rest: '' });
  });
  it('ignores speech that is not a wake phrase', () => {
    expect(matchWake('Hale how is cash', names)).toBeNull();
    expect(matchWake('hey halen', names)).toBeNull();
  });
  it('finds only new answers from this agent to the owner', () => {
    const msgs = [
      { id: '1', from_agent: 'a1', to_owner: true, body: 'old' },
      { id: '2', from_agent: 'a1', to_owner: true, body: 'new' },
      { id: '3', from_agent: 'a2', to_owner: true, body: 'other' },
      { id: '4', from_agent: null, to_owner: false, body: 'mine' },
    ];
    expect(newReplies(msgs, 'a1', new Set(['1'])).map((m) => m.id)).toEqual(['2']);
  });
  it('puts natural browser voices first and drops other languages', () => {
    const r = rankedBrowserVoices([{ name: 'Basic', lang: 'en-US' }, { name: 'Microsoft Ryan Online (Natural)', lang: 'en-GB' }, { name: 'Hola', lang: 'es-ES' }]);
    expect(r.map((v) => v.name)).toEqual(['Microsoft Ryan Online (Natural)', 'Basic']);
  });
});
