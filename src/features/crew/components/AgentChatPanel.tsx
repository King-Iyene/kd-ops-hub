import { useCallback, useEffect, useMemo, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useCrewAgents, useCrewMessages, useMarkRead, useSay } from '../useCrew';
import { canListen, listen, micProblem } from '../voice';
import { CALL_LABEL, useVoiceCall } from '../voiceCall';
import { Face, StatusLine } from '../hq/ui';
import { ChatThread } from '../hq/ChatThread';
import { useWakeQueue } from '../hq/hooks';
import { PICKUP_LABEL, pickup } from '../hq/logic';
import { usePausedIds } from '../hq/pause';

/**
 * A chat with one AI executive, opened from the office by clicking their character. Only the owner can open it (the page checks, and the database
 * refuses anyone else). You write; they answer the next time they run, so a reply is not instant: they are woken on their schedule.
 */
export function AgentChatPanel({ agentId, onClose, embedded = false, onBack, onProfile }: { agentId: string; /** opens the agent's profile card (inside the Office chat window) */ onProfile?: () => void; onClose?: () => void; /** inside the Office chat window (fills the conversation area) instead of a floating box */ embedded?: boolean; onBack?: () => void }) {
  const { toast } = useToast();
  const agents = useCrewAgents();
  const messages = useCrewMessages();
  const say = useSay();
  const markRead = useMarkRead();
  const wakes = useWakeQueue();
  const pausedIds = usePausedIds();
  const [listenText, setListenText] = useState('');
  const [listening, setListening] = useState(false);
  const [stop, setStop] = useState<(() => void) | null>(null);
  const agent = agents.data?.find((a) => a.id === agentId);

  const thread = useMemo(
    () => (messages.data ?? [])
      .filter((m) => (m.from_agent === agentId && m.to_owner) || (m.from_agent === null && m.to_agent === agentId))
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .slice(-200),
    [messages.data, agentId],
  );

  // reading the conversation clears its unread mark
  const unreadIds = thread.filter((m) => m.from_agent === agentId && !m.read_at).map((m) => m.id).join(",");
  useEffect(() => { if (unreadIds) markRead.mutate(unreadIds.split(",")); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadIds]);

  const sendSpoken = useCallback(async (text: string) => { await say.mutateAsync({ agentId, body: text }); }, [say, agentId]);
  const onCallProblem = useCallback((text: string) => toast({ title: 'Microphone', description: text, variant: 'destructive' }), [toast]);
  const call = useVoiceCall({ agentId, slug: agent?.slug ?? '', name: agent?.name ?? '', messages: thread, send: sendSpoken, onProblem: onCallProblem });

  if (!agent) return null;

  const paused = pausedIds.has(agentId);
  const lastMine = [...thread].reverse().find((m) => m.from_agent === null);
  const p = pickup(agent, wakes.data, lastMine?.created_at ?? new Date().toISOString(), paused);
  const send = (body: string, clear: () => void, files?: File[]) => {
    say.mutate({ agentId, body, files }, {
      onSuccess: () => { clear(); setListenText(''); toast({ title: 'Sent', description: `${agent.name} reads it the next time they run.` }); },
      onError: (e) => toast({ title: 'Not sent', description: e.message, variant: 'destructive' }),
    });
  };
  const toggleMic = () => {
    if (listening) { stop?.(); return; }
    setListening(true);
    setStop(() => listen((t) => setListenText(t), (problem) => { setListening(false); setStop(null); if (problem) toast({ title: 'Microphone', description: micProblem(problem), variant: 'destructive' }); }));
  };

  return (
    <div className={embedded ? 'flex min-h-0 min-w-0 flex-1 flex-col' : 'fixed bottom-4 right-4 z-40 flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border bg-card shadow-xl'} role={embedded ? undefined : 'dialog'} aria-label={`Chat with ${agent.name}`}>
      <div className="flex items-center gap-3 border-b p-3">
        {embedded && onBack ? <button type="button" onClick={onBack} aria-label="Back to conversations" className="rounded p-1 text-muted-foreground hover:bg-muted sm:hidden">←</button> : null}
        <Face agent={agent} size={40} paused={paused} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{agent.name.split(' ')[0]}</div>
          <div className="truncate text-xs text-muted-foreground">{agent.title}</div>
          <StatusLine agent={agent} paused={paused} />
        </div>
        {onProfile ? <button type="button" onClick={onProfile} className="rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">Profile</button> : null}
        {embedded || !onClose ? null : <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>}
      </div>
      <ChatThread agent={agent} key={agentId} firstName={agent.name.split(' ')[0]} thread={thread} pickup={p} sending={say.isPending} placeholder={listening ? 'Listening…' : `Message ${agent.name.split(' ')[0]}…`}
        className={embedded ? undefined : 'max-h-[26rem]'} threadClassName={embedded ? undefined : 'max-h-72 min-h-24'}
        notice={paused ? <p className="mb-1.5 text-xs font-semibold text-[hsl(var(--hq-warn))]" role="status">{PICKUP_LABEL.paused}</p> : null}
        onSend={send} dictation={listenText}
        extras={canListen() ? (
          <>
            <Button size="icon" variant={listening ? 'destructive' : 'outline'} onClick={toggleMic} disabled={call.inCall} aria-label={listening ? 'Stop listening' : 'Speak'}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</Button>
            <Button size="icon" variant={call.inCall ? 'destructive' : 'outline'} onClick={() => (call.inCall ? call.stop() : call.start())} aria-label={call.inCall ? 'End the call' : `Call ${agent.name.split(' ')[0]}`} title={call.inCall ? 'End the call' : 'Talk hands-free: they speak, then listen'}>{call.inCall ? <PhoneOff className="h-4 w-4" /> : <Phone className="h-4 w-4" />}</Button>
          </>
        ) : undefined} />
      {call.inCall ? (
        <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/40 px-3 py-2 text-xs" role="status" aria-live="polite">
          <span className="min-w-0 truncate"><strong>{CALL_LABEL[call.state]}</strong>{call.state === 'listening' && call.heard ? `: ${call.heard}` : ''}</span>
          {call.state === 'speaking' ? <button type="button" onClick={call.skip} className="shrink-0 rounded px-2 py-1 font-semibold underline">Skip</button> : null}
        </div>
      ) : null}
      <p className="shrink-0 border-t border-border px-3 py-1.5 text-right text-xs"><a href="/crew" className="text-muted-foreground underline">Open Crew HQ</a></p>
    </div>
  );
}
