import { useMemo, useState } from 'react';
import { ClampedText } from './ClampedText';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Chip, Face as HqFace } from '../hq/ui';
import type { Tone } from '../hq/tones';
import type { CrewAgent, CrewMessage } from '../crewDb';
import { useCrewAgents, useCrewChannel } from '../useCrew';
import { ago } from '../helpers';

const KIND_TONE: Record<string, Tone> = { question: 'signal', alert: 'risk', report: 'ok', challenge: 'warn', brief: 'signal', reminder: 'warn' };
const WAITING_SLOW_MS = 30 * 60_000;

interface Handoff { m: CrewMessage; from?: CrewAgent; to?: CrewAgent; answeredAt: string | null }

function Face({ a }: { a?: CrewAgent }) {
  return a ? <HqFace agent={a} size={36} className="shrink-0" /> : <span className="h-9 w-9 shrink-0 rounded-full bg-muted" />;
}

/**
 * The hand-off feed: every time one agent hands work, a question, a report or a challenge to another, who to whom, what, and whether the other one
 * has answered yet. It shows you where work is stuck between agents before it costs you. Read-only; built from the messages between agents.
 */
export function HandoffsTab() {
  const channel = useCrewChannel();
  const agents = useCrewAgents();
  const [who, setWho] = useState('');
  const [onlyWaiting, setOnlyWaiting] = useState(false);

  const byId = useMemo(() => new Map((agents.data ?? []).map((a) => [a.id, a])), [agents.data]);
  const all = useMemo(() => {
    const msgs = (channel.data ?? []).filter((m) => m.from_agent && m.to_agent);
    return msgs.map<Handoff>((m) => {
      const answer = msgs.filter((x) => x.from_agent === m.to_agent && x.to_agent === m.from_agent && x.created_at > m.created_at).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
      return { m, from: byId.get(m.from_agent!), to: byId.get(m.to_agent!), answeredAt: answer?.created_at ?? null };
    }).sort((a, b) => b.m.created_at.localeCompare(a.m.created_at));
  }, [channel.data, byId]);

  // a reply or a plain report closes nothing: only the first reply back counts as an answer, and a "report" needs none
  const needsAnswer = (h: Handoff) => h.m.kind !== 'report' && h.m.kind !== 'reply';
  const waiting = all.filter((h) => needsAnswer(h) && !h.answeredAt);
  const slow = waiting.filter((h) => Date.now() - new Date(h.m.created_at).getTime() > WAITING_SLOW_MS);
  const dayAgo = Date.now() - 86400_000;
  const today = all.filter((h) => new Date(h.m.created_at).getTime() > dayAgo);
  const times = all.filter((h) => h.answeredAt).map((h) => new Date(h.answeredAt!).getTime() - new Date(h.m.created_at).getTime());
  const avgMin = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length / 60_000) : null;

  const shown = all.filter((h) => (!who || h.m.from_agent === who || h.m.to_agent === who) && (!onlyWaiting || (needsAnswer(h) && !h.answeredAt))).slice(0, 80);
  const active = (agents.data ?? []).filter((a) => a.active);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {([['Hand-offs in 24 h', today.length, 'signal'], ['Waiting for an answer', waiting.length, waiting.length ? 'warn' : 'ok'], ['Stuck over 30 min', slow.length, slow.length ? 'risk' : 'ok'], ['Average answer time', avgMin === null ? 'n/a' : avgMin + ' min', 'neutral']] as const).map(([label, value, tone]) => (
          <div key={label} className="hq-strip-item rounded-xl border border-border bg-card px-3 py-2.5" data-tone={tone}>
            <p className="hq-num text-2xl font-bold leading-none">{value}</p><p className="mt-1 text-[11px] font-semibold text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Show hand-offs of" className="h-9 rounded-lg border border-border bg-card px-2 text-sm text-foreground">
          <option value="">Everyone</option>
          {active.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <button type="button" aria-pressed={onlyWaiting} onClick={() => setOnlyWaiting(!onlyWaiting)} className={cn('hq-focus rounded-full border px-3 py-1 text-xs font-bold transition', onlyWaiting ? 'border-[hsl(var(--hq-warn))] bg-[hsl(var(--hq-warn)/0.14)]' : 'border-border text-muted-foreground hover:bg-muted')}>Only the ones still waiting{waiting.length ? ` (${waiting.length})` : ''}</button>
      </div>
      {shown.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No hand-offs yet. When one agent passes work, a question or a challenge to another, it shows up here with who answered and how fast.</p> : null}
      <div className="grid gap-3 lg:grid-cols-2">{shown.map((h) => {
        const open = needsAnswer(h) && !h.answeredAt;
        const age = Date.now() - new Date(h.m.created_at).getTime();
        return (
          <div key={h.m.id} className={cn('min-w-0 rounded-2xl border bg-card p-3', open && age > WAITING_SLOW_MS ? 'border-[hsl(var(--hq-risk)/0.6)]' : open ? 'border-[hsl(var(--hq-warn)/0.4)]' : 'border-border')}>
            <div className="flex items-center gap-3">
              <Face a={h.from} />
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              <Face a={h.to} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm"><span className="font-bold text-foreground">{h.from?.name.split(' ')[0] ?? 'Someone'}</span><span className="text-muted-foreground"> handed to </span><span className="font-bold text-foreground">{h.to?.name.split(' ')[0] ?? 'someone'}</span></p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  <Chip tone={KIND_TONE[h.m.kind] ?? 'neutral'}>{h.m.kind}</Chip>
                  <span>{ago(h.m.created_at)}</span>
                </p>
              </div>
              {needsAnswer(h) ? (
                h.answeredAt
                  ? <span className="shrink-0 rounded-full bg-[hsl(var(--hq-ok)/0.2)] px-2.5 py-1 text-xs font-semibold text-[hsl(var(--hq-ok))]">Answered {ago(h.answeredAt)}</span>
                  : <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', age > WAITING_SLOW_MS ? 'bg-[hsl(var(--hq-risk)/0.2)] text-[hsl(var(--hq-risk))]' : 'bg-[hsl(var(--hq-warn)/0.2)] text-[hsl(var(--hq-warn))]')}>Waiting for {h.to?.name.split(' ')[0] ?? 'them'}</span>
              ) : null}
            </div>
            <ClampedText text={h.m.body} lines={5} className="mt-2" textClassName="text-[14px] leading-relaxed text-foreground" />
          </div>
        );
      })}</div>
    </div>
  );
}
