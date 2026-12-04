import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Volume2, VolumeX, Reply } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useCrewAgents, useCrewMessages, useMarkRead, useSay } from '../useCrew';
import { canListen, canSpeak, listen, micProblem, speak, stopSpeaking } from '../voice';
import { VoicePlayer } from '../hq/VoicePlayer';
import { CALL_LABEL, useVoiceCall, useWakeWord } from '../voiceCall';
import { ClampedText } from './ClampedText';
import { Empty } from './shared';
import { agentName, ago } from '../helpers';
import { AttachmentThumbs, Composer } from '../hq/Composer';
import type { Tone } from '../hq/tones';
import { Btn, Chip, Eyebrow, Face } from '../hq/ui';

const KIND_TONE: Record<string, Tone> = { challenge: 'risk', alert: 'warn', reminder: 'warn', report: 'signal', brief: 'ok', question: 'signal', reply: 'neutral', message: 'neutral' };

const VOICE_KEY = 'crew.voice';
const readVoicePref = (): boolean => { try { return localStorage.getItem(VOICE_KEY) === '1'; } catch { return false; } };

const WAKE_KEY = 'crew.voice.wake';
const readWakePref = (): boolean => { try { return localStorage.getItem(WAKE_KEY) === '1'; } catch { return false; } };

type Show = 'all' | 'unread';

/** What the executives wrote to you, newest first, with a writing box beside it that stays in view: reply to someone with one press, attach a picture, speak or listen. */
export function MessagesTab() {
  const { toast } = useToast();
  const agents = useCrewAgents();
  const messages = useCrewMessages();
  const markRead = useMarkRead();
  const say = useSay();
  const [to, setTo] = useState('');
  const [body, setBody] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [from, setFrom] = useState<string | null>(null);
  const [voice, setVoice] = useState(readVoicePref);
  const [listening, setListening] = useState(false);
  const stopListening = useRef<(() => void) | null>(null);
  const spoken = useRef<Set<string> | null>(null);
  const inCallRef = useRef(false); // while a call is on, the call speaks the answers, so the auto-reader stays quiet

  const inbox = useMemo(() => (messages.data ?? []).filter((m) => m.to_owner), [messages.data]);
  const unread = inbox.filter((m) => !m.read_at);
  const senders = useMemo(() => [...new Set(inbox.map((m) => m.from_agent).filter((x): x is string => !!x))].map((id) => (agents.data ?? []).find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a), [inbox, agents.data]);
  const shown = inbox.filter((m) => (show === 'all' || !m.read_at) && (!from || m.from_agent === from));

  // Read new messages aloud (when voice is on). The first load only remembers what is already there, so opening the page never starts talking.
  useEffect(() => {
    if (!messages.data) return;
    if (spoken.current === null) { spoken.current = new Set(inbox.map((m) => m.id)); return; }
    if (!voice || inCallRef.current) { inbox.forEach((m) => spoken.current!.add(m.id)); return; }
    for (const m of [...inbox].reverse()) {
      if (spoken.current.has(m.id)) continue;
      spoken.current.add(m.id);
      const a = agents.data?.find((x) => x.id === m.from_agent);
      if (a && !m.read_at) speak(`${a.name} says: ${m.body}`, a.slug);
    }
  }, [messages.data, inbox, voice, agents.data]);

  useEffect(() => () => { stopListening.current?.(); stopSpeaking(); }, []);

  // hands-free: "Hey <name>" opens a call with that agent; the call listens, sends, waits for the answer, speaks it, and listens again
  const [wake, setWake] = useState(readWakePref);
  const [pendingWake, setPendingWake] = useState<{ id: string; rest: string } | null>(null);
  const sendSpoken = useCallback(async (text: string) => { await say.mutateAsync({ agentId: to, body: text }); }, [say, to]);
  const onCallProblem = useCallback((text: string) => toast({ title: 'Microphone', description: text, variant: 'destructive' }), [toast]);
  const toAgent = agents.data?.find((a) => a.id === to);
  const call = useVoiceCall({ agentId: to, slug: toAgent?.slug ?? '', name: toAgent?.name ?? '', messages: inbox, send: sendSpoken, onProblem: onCallProblem });
  inCallRef.current = call.inCall;
  const wakeNames = useMemo(() => (agents.data ?? []).map((a) => ({ id: a.id, first: a.name.split(' ')[0] })), [agents.data]);
  useWakeWord(wake && !call.inCall && !pendingWake && !listening, wakeNames, (id, rest) => { setTo(id); setPendingWake({ id, rest }); }, (text) => { setWake(false); toast({ title: 'Microphone', description: text, variant: 'destructive' }); });
  useEffect(() => {
    if (pendingWake && to === pendingWake.id) { call.start(pendingWake.rest || undefined); setPendingWake(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingWake, to]);
  const toggleWake = () => {
    const next = !wake;
    setWake(next);
    try { localStorage.setItem(WAKE_KEY, next ? '1' : '0'); } catch { /* private window */ }
  };

  const toggleVoice = () => {
    const next = !voice;
    setVoice(next);
    try { localStorage.setItem(VOICE_KEY, next ? '1' : '0'); } catch { /* private window */ }
    if (!next) stopSpeaking();
  };
  const toggleMic = () => {
    if (listening) { stopListening.current?.(); return; }
    setListening(true);
    stopListening.current = listen((t) => setBody(t), (problem) => { setListening(false); if (problem) toast({ title: 'Microphone', description: micProblem(problem), variant: 'destructive' }); });
  };
  const send = (files: File[], done: () => void) => {
    if (!to) return;
    say.mutate({ agentId: to, body: body.trim(), files }, {
      onSuccess: () => { setBody(''); done(); toast({ title: 'Sent', description: `${agentName(agents.data, to)} gets it the next time they run.` }); },
      onError: (e) => toast({ title: 'Not sent', description: e.message, variant: 'destructive' }),
    });
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section className="min-w-0 space-y-3" aria-label="Messages from the agents">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="Show">
            {([['all', 'All', inbox.length], ['unread', 'Unread', unread.length]] as const).map(([k, label, n]) => (
              <button key={k} type="button" role="tab" aria-selected={show === k} onClick={() => setShow(k)} className={cn('hq-focus rounded-lg px-3 py-1 text-xs font-bold transition', show === k ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                {label}<span className="hq-num ml-1.5 text-muted-foreground">{n}</span>
              </button>
            ))}
          </div>
          {senders.length > 1 ? (
            <div className="flex items-center gap-1" role="group" aria-label="Only from one person">
              {senders.map((a) => (
                <button key={a.id} type="button" aria-pressed={from === a.id} aria-label={`Only ${a.name}`} title={a.name} onClick={() => setFrom(from === a.id ? null : a.id)}
                  className={cn('hq-focus rounded-full p-0.5 transition', from === a.id ? 'ring-2 ring-[hsl(var(--hq-signal))]' : from ? 'opacity-40 hover:opacity-100' : 'hover:opacity-80')}><Face agent={a} size={26} /></button>
              ))}
            </div>
          ) : null}
          {unread.length > 0 ? <Btn tone="soft" className="ml-auto min-h-8 px-3 py-1" onClick={() => markRead.mutate(unread.map((m) => m.id))}>Mark {unread.length} read</Btn> : null}
        </div>

        {messages.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {!messages.isLoading && inbox.length === 0 ? <Empty>No messages from the agents yet.</Empty> : null}
        {!messages.isLoading && inbox.length > 0 && shown.length === 0 ? <Empty>{show === 'unread' ? 'Nothing unread. You are up to date.' : 'Nothing from this person.'}</Empty> : null}
        <ul className="space-y-2">
          {shown.map((m) => {
            const a = agents.data?.find((x) => x.id === m.from_agent);
            return (
              <li key={m.id} className={cn('flex gap-3 rounded-2xl border bg-card p-3 transition', m.read_at ? 'border-border' : 'border-[hsl(var(--hq-warn)/0.45)] bg-[hsl(var(--hq-warn)/0.06)]')}>
                {a ? <Face agent={a} size={38} className="shrink-0 self-start" /> : <span className="h-[38px] w-[38px] shrink-0 rounded-full bg-muted" aria-hidden />}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-bold">{agentName(agents.data, m.from_agent)}</span>
                    {a ? <span className="text-xs text-muted-foreground">{a.title}</span> : null}
                    <Chip tone={KIND_TONE[m.kind] ?? 'neutral'}>{m.kind}</Chip>
                    <span className="ml-auto text-[11px] text-muted-foreground">{ago(m.created_at)}</span>
                  </p>
                  {m.attachments?.length && m.body === '(a picture)' ? null : <ClampedText text={m.body} lines={6} className="mt-1" textClassName="text-sm" />}
                  <AttachmentThumbs items={m.attachments} />
                  {a && m.body !== '(a picture)' ? <VoicePlayer id={m.id} text={m.body} slug={a.slug} name={a.name} className="mt-2" /> : null}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {a ? <Btn tone="soft" className="min-h-8 px-2.5 py-1 text-xs" onClick={() => { setTo(a.id); document.getElementById('messages-box')?.scrollIntoView({ block: 'nearest' }); }}><Reply className="h-3.5 w-3.5" />Reply</Btn> : null}
                    
                    {!m.read_at ? <Btn className="min-h-8 px-2.5 py-1 text-xs" onClick={() => markRead.mutate([m.id])}>Got it</Btn> : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <aside id="messages-box" className="space-y-2 rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-[4.5rem]" aria-label="Write to an agent">
        <Eyebrow>Write to an agent</Eyebrow>
        <select value={to} onChange={(e) => setTo(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm" aria-label="Who to message">
          <option value="">Choose who to message…</option>
          {(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}: {a.title}</option>)}
        </select>
        <Composer ariaLabel="Your message" value={body} onChange={setBody} sending={say.isPending} blockSend={!to} onSubmit={send} hint={false}
          placeholder={listening ? 'Listening…' : 'Say it straight. They will push back if you are wrong.'}
          leading={(
            <>
              {canListen() ? <button type="button" onClick={toggleMic} aria-label={listening ? 'Stop listening' : 'Speak'} title={listening ? 'Stop listening' : 'Speak your message'} className={cn('hq-focus inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted', listening ? 'text-[hsl(var(--hq-risk))]' : 'text-muted-foreground')}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button> : null}
              {canSpeak() ? <button type="button" onClick={toggleVoice} aria-pressed={voice} aria-label={voice ? 'Voice on' : 'Voice off'} title="Read new messages aloud, free: uses your browser's own voices" className={cn('hq-focus inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted', voice ? 'text-[hsl(var(--hq-signal-ink))]' : 'text-muted-foreground')}>{voice ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button> : null}
              {canListen() ? <button type="button" onClick={() => (call.inCall ? call.stop() : to ? call.start() : toast({ title: 'Choose who to call', description: 'Pick an agent above first.' }))} aria-label={call.inCall ? 'End the call' : 'Call'} title={call.inCall ? 'End the call' : 'Talk hands-free with the chosen agent'} className={cn('hq-focus inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted', call.inCall ? 'text-[hsl(var(--hq-risk))]' : 'text-muted-foreground')}>{call.inCall ? <PhoneOff className="h-4 w-4" /> : <Phone className="h-4 w-4" />}</button> : null}
              {canListen() ? <button type="button" onClick={toggleWake} aria-pressed={wake} aria-label={wake ? 'Hey name: on' : 'Hey name: off'} title={'Say "Hey <name>" to start talking, for example "Hey Hale, how is cash?" (the microphone stays on while this is on)'} className={cn('hq-focus inline-flex h-8 items-center justify-center rounded-lg px-2 text-xs font-bold hover:bg-muted', wake ? 'text-[hsl(var(--hq-signal-ink))]' : 'text-muted-foreground')}>Hey…</button> : null}
              <span className="min-w-0 flex-1" />
            </>
          )} />
        {call.inCall || wake ? (
          <p className="text-xs" role="status" aria-live="polite">
            {call.inCall ? <><strong>{CALL_LABEL[call.state]}</strong>{call.state === 'listening' && call.heard ? `: ${call.heard}` : ''}{call.state === 'speaking' ? <button type="button" onClick={call.skip} className="ml-2 font-semibold underline">Skip</button> : null}</> : 'Listening for "Hey" and a name…'}
          </p>
        ) : null}
        <p className="text-[11px] text-muted-foreground">Only you (and people you allow later) can message them. They ignore everyone else.</p>
      </aside>
    </div>
  );
}
