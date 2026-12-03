// WORK → Replay: one day of crew work played back in about a minute, from the records the database already keeps.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCrewChannel, useCrewMeetings, useCrewOrders, useCrewProposals } from '../useCrew';
import { useRunsOnDay } from './hooks';
import { useFlowWakes } from './queries';
import { buildReplay, dayBounds, localDay, perEventMs, revealed, shiftDay, type ReplayEvent } from './replay';
import { Btn, Chip, EmptyState, Face, HqCard, LoadingRows } from './ui';
import type { HqData } from './useHq';

const KIND_WORD: Record<ReplayEvent['kind'], string> = { message: 'Message', wake: 'Woken', run: 'Run', proposal: 'Proposal', decision: 'Decision', order: 'Order', meeting: 'Meeting' };
const time = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

export function ReplayView({ data }: { data: HqData }) {
  const today = localDay(Date.now());
  const [day, setDay] = useState(today);
  const [from, to] = dayBounds(day);
  const channel = useCrewChannel();
  const wakes = useFlowWakes(true);
  const runs = useRunsOnDay(from, to, true);
  const waiting = useCrewProposals('waiting');
  const carry = useCrewProposals('carry_out');
  const history = useCrewProposals('history');
  const orders = useCrewOrders();
  const meetings = useCrewMeetings(true);
  const loading = [channel, wakes, runs, waiting, carry, history, orders, meetings].some((q) => q.isLoading);

  const events = useMemo(() => buildReplay({
    day, messages: channel.data ?? [], wakes: wakes.data ?? [], runs: runs.data ?? [],
    proposals: [...(waiting.data ?? []), ...(carry.data ?? []), ...(history.data ?? [])], orders: orders.data ?? [], meetings: meetings.data ?? [],
    nameOf: (id) => (id ? data.byId.get(id)?.name.split(' ')[0] ?? 'Someone' : 'Someone'),
  }), [day, channel.data, wakes.data, runs.data, waiting.data, carry.data, history.data, orders.data, meetings.data, data.byId]);

  const per = perEventMs(events.length);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [all, setAll] = useState(true);   // until Play is pressed the whole day is shown
  const timer = useRef<number | null>(null);
  useEffect(() => { setPlaying(false); setElapsed(0); setAll(true); }, [day]);
  useEffect(() => {
    if (!playing) return;
    timer.current = window.setInterval(() => setElapsed((e) => e + 100), 100);
    return () => { if (timer.current) window.clearInterval(timer.current); };
  }, [playing]);
  const shown = all ? events.length : revealed(events.length, elapsed, per);
  useEffect(() => { if (playing && !all && shown >= events.length) setPlaying(false); }, [playing, all, shown, events.length]);
  const end = useRef<HTMLLIElement | null>(null);
  useEffect(() => { if (playing) end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [shown, playing]);

  const play = () => { if (all || shown >= events.length) { setElapsed(0); } setAll(false); setPlaying(true); };
  const list = events.slice(0, shown);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Btn tone="soft" aria-label="Previous day" onClick={() => setDay(shiftDay(day, -1))}><ChevronLeft className="h-4 w-4" /></Btn>
        <p className="min-w-40 text-center text-sm font-bold">{new Date(from).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}{day === today ? ' (today)' : ''}</p>
        <Btn tone="soft" aria-label="Next day" disabled={day >= today} onClick={() => setDay(shiftDay(day, 1))}><ChevronRight className="h-4 w-4" /></Btn>
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        {playing ? <Btn tone="go" onClick={() => setPlaying(false)}><Pause className="h-4 w-4" />Pause</Btn> : <Btn tone="go" disabled={events.length === 0} onClick={play}><Play className="h-4 w-4" />Play the day</Btn>}
        <Btn tone="soft" disabled={events.length === 0} onClick={() => { setPlaying(false); setElapsed(0); setAll(true); }}><RotateCcw className="h-4 w-4" />Show all</Btn>
        <span className="ml-auto text-xs text-muted-foreground">{events.length} things happened · about {Math.max(1, Math.round((events.length * per) / 1000))}s to play</span>
      </div>
      {loading ? <LoadingRows rows={3} label="Loading the day" /> : events.length === 0 ? (
        <EmptyState title="Nothing was recorded this day">Messages, wake-ups, runs, proposals, orders and meetings of the day show here. Older days may be partly missing: the screen only holds the most recent records.</EmptyState>
      ) : (
        <HqCard flat className="hq-pad">
          <ol className="max-h-[60vh] space-y-1 overflow-y-auto pr-1" aria-label="The day, in order">
            {list.map((e, i) => {
              const a = e.agentId ? data.byId.get(e.agentId) : undefined;
              return (
                <li key={e.id} ref={i === list.length - 1 ? end : undefined} className={cn('hq-rise flex items-start gap-3 rounded-xl px-2 py-1.5', playing && i === list.length - 1 && 'bg-[hsl(var(--hq-signal)/0.08)]')}>
                  <span className="hq-num mt-0.5 w-11 shrink-0 text-xs text-muted-foreground">{time(e.at)}</span>
                  {a ? <Face agent={a} size={24} /> : <span className="h-6 w-6 shrink-0" aria-hidden />}
                  <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{e.text}</span>
                  <Chip tone={e.tone === 'neutral' ? 'neutral' : e.tone} className="shrink-0">{KIND_WORD[e.kind]}</Chip>
                </li>
              );
            })}
          </ol>
        </HqCard>
      )}
    </div>
  );
}
