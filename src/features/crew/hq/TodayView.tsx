// TODAY: the briefing. Hale's latest brief, four live numbers, the team's pulse, and the three decisions that matter most.
import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Keyboard, Send, X } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { CrewAgent, CrewMessage } from '../crewDb';
import { ago } from '../helpers';
import { useCrewChannel } from '../useCrew';
import { useHqActions } from './actions';
import { DecisionCard } from './DecisionCard';
import { useLatestRuns } from './hooks';
import { computeHandoffs, isBusy, type Navigate } from './logic';
import { usePausedIds } from './pause';
import { PickupChip } from './Receipts';
import { Btn, Chip, EmptyState, ErrorState, Eyebrow, Face, HqCard, Kbd, LoadingRows, Prose, Section } from './ui';
import { useDismissed, useShortcutHint } from './store';
import { UpdateCard } from './UpdateCard';
import { STATUS_WORD, statusTone } from './tones';
import type { HqData } from './useHq';

function greeting(d = new Date()) { const h = d.getHours(); return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

function Tile({ label, value, sub, tone, onClick }: { label: string; value: number | string; sub: string; tone?: 'risk' | 'warn' | 'signal' | 'ok'; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`${label}: ${value}. ${sub}`} data-tone={tone} className="hq-focus hq-card hq-card-flat hq-interactive hq-tile group p-4 text-left">
      <span className="flex items-start justify-between"><Eyebrow>{label}</Eyebrow><ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden /></span>
      <span className="mt-2 flex items-baseline gap-2">
        <span className={cn('hq-num text-4xl font-bold leading-none', tone === 'risk' && 'text-[hsl(var(--hq-risk))]', tone === 'warn' && 'text-[hsl(var(--hq-warn))]', tone === 'signal' && 'text-[hsl(var(--hq-signal-ink))]', tone === 'ok' && 'text-[hsl(var(--hq-ok))]')}>{value}</span>
      </span>
      <span className="mt-2 block text-xs text-muted-foreground">{sub}</span>
    </button>
  );
}

export function Brief({ data, onSend }: { data: HqData; onSend: ReturnType<typeof useHqActions> }) {
  const cfo = data.agents.find((a) => a.slug === 'cfo');
  const briefs = data.messages.filter((m) => m.kind === 'brief' && m.to_owner && m.from_agent);
  const mine = briefs.filter((m) => m.from_agent === cfo?.id);
  const { dismissed, dismiss } = useDismissed();
  const brief: CrewMessage | undefined = [...(mine.length ? mine : briefs)].filter((m) => !dismissed.has(m.id)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const author = brief?.from_agent ? data.byId.get(brief.from_agent) : cfo;
  const [text, setText] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [sentAt, setSentAt] = useState<string | null>(null);   // when the owner last wrote from this card: the answer is shown right under it
  const paused = usePausedIds();
  // a brief older than about a day is history, not today's brief: its items may be long since settled or told to be dropped
  const stale = !!brief && Date.now() - new Date(brief.created_at).getTime() > 30 * 3600_000;
  const answer = useMemo(() => (sentAt && author
    ? data.messages.filter((m) => m.from_agent === author.id && m.to_owner && m.kind !== 'brief' && m.created_at >= sentAt).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
    : undefined), [data.messages, sentAt, author]);
  // the conversation since the brief: what the owner wrote to the author and what came back, from the saved messages, so it is still here after a reload
  const thread = useMemo(() => (brief && author
    ? data.messages.filter((m) => m.created_at > brief.created_at && m.kind !== 'brief' && ((m.from_agent === author.id && m.to_owner) || (!m.from_agent && m.to_agent === author.id))).sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-6)
    : []), [data.messages, brief, author]);
  const answered = thread.some((m) => m.from_agent === author?.id);
  const go = () => { if (author && text.trim()) onSend.send(author.id, text.trim(), 'brief', () => { setSentAt(new Date().toISOString()); setText(''); }); };
  return (
    <HqCard glow className="hq-pad-xl">
      <div className="flex flex-wrap items-center gap-3">
        {author ? <Face agent={author} size={52} paused={paused.has(author.id)} /> : null}
        <div className="min-w-0 flex-1 basis-40">
          <Eyebrow>{greeting()}<span className="hidden sm:inline"> · {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span></Eyebrow>
          <h2 className="hq-h2 md:text-xl">{author ? `${author.name.split(' ')[0]}'s daily brief` : 'Daily brief'}</h2>
          {brief ? <p className="text-xs text-muted-foreground">{author?.title} · written {ago(brief.created_at)}</p> : null}
        </div>
        {brief && !brief.read_at ? <Btn tone="soft" onClick={() => onSend.markUpdateRead([brief.id])}><Check className="h-4 w-4" />Got it</Btn> : brief ? <Chip tone="ok">Read</Chip> : null}
      </div>
      {brief && stale && !showOld ? (
        <div className="mt-4 max-w-3xl space-y-2">
          <p className="text-sm text-muted-foreground">No brief yet today. Your last one is {ago(brief.created_at)} old; a fresh one is written each morning, after the morning check of the mail, KDOps and the team.</p>
          <div className="flex flex-wrap gap-2">
            {author ? <Btn tone="go" disabled={onSend.sending} onClick={() => onSend.send(author.id, 'Please write today\'s daily brief now: check the mail, KDOps and tracking, confirm with the heads, and give me one brief.', 'brief', () => setSentAt(new Date().toISOString()))}><Send className="h-4 w-4" />Ask {author.name.split(' ')[0]} for today&rsquo;s brief now</Btn> : null}
            <Btn tone="soft" onClick={() => setShowOld(true)}>Show the old brief</Btn>
          </div>
        </div>
      ) : brief ? <Prose text={brief.body} lines={5} className="mt-4 max-w-3xl [&_p]:text-[15px]" /> : (
        <p className="mt-4 max-w-2xl text-sm text-muted-foreground">No brief yet. Your Chief of Staff writes one each morning after the stand-up; ask for one now and it will be here when they have it.</p>
      )}
      {author ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Textarea aria-label={`Message ${author.name.split(' ')[0]}`} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={brief ? `Reply to ${author.name.split(' ')[0]}, or ask a follow-up…` : `Ask ${author.name.split(' ')[0]} for today's brief…`} className="min-h-10 flex-1 resize-none bg-background"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } }} />
          <Btn tone="go" disabled={!text.trim() || onSend.sending} onClick={go}><Send className="h-4 w-4" />Send</Btn>
        </div>
      ) : null}
      {thread.length > 0 ? (
        <ul className="mt-4 max-w-3xl space-y-2" aria-label={`Your conversation with ${author?.name.split(' ')[0] ?? 'them'} about this brief`}>
          {thread.map((m) => (
            <li key={m.id} className={cn('rounded-xl p-3 text-sm', m.from_agent ? 'bg-muted/60' : 'border border-border')}>
              <p className="text-xs font-bold">{m.from_agent ? author?.name.split(' ')[0] : 'You'} <span className="font-normal text-muted-foreground">· {ago(m.created_at)}</span></p>
              <Prose text={m.body} lines={8} className="mt-1 [&_p]:text-[14px]" />
            </li>
          ))}
        </ul>
      ) : null}
      {brief && answered ? <div className="mt-3"><Btn tone="soft" onClick={() => dismiss(brief.id)}><Check className="h-4 w-4" />Done with this brief</Btn></div> : null}
      {author && sentAt && !answered ? (
        <div className="mt-3 max-w-3xl space-y-2" role="status">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">Sent. {author.name.split(' ')[0]} is on it <PickupChip agent={author} sentAt={sentAt} paused={paused.has(author.id)} /></p>
          {answer ? <div className="rounded-xl bg-muted/60 p-3"><p className="text-xs font-bold">{author.name.split(' ')[0]} answered {ago(answer.created_at)}</p><Prose text={answer.body} lines={8} className="mt-1 [&_p]:text-[14px]" /></div> : <p className="text-xs text-muted-foreground">The answer will appear here as soon as {author.name.split(' ')[0]} has written it.</p>}
        </div>
      ) : null}
    </HqCard>
  );
}

/** A friendly one-time hint about the keyboard, until the owner dismisses it (kept in this browser). */
export function ShortcutHint({ onShow }: { onShow: () => void }) {
  const { show, dismiss } = useShortcutHint();
  if (!show) return null;
  return (
    <aside aria-label="Keyboard tips" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-[hsl(var(--hq-signal)/0.3)] bg-[hsl(var(--hq-signal)/0.08)] px-4 py-3">
      <Keyboard className="h-5 w-5 shrink-0 text-[hsl(var(--hq-signal-ink))]" aria-hidden />
      <p className="min-w-0 flex-1 basis-60 text-sm"><span className="font-bold">Tip: you can run this from the keyboard.</span> <span className="text-muted-foreground"><Kbd>J</Kbd> <Kbd>K</Kbd> move, <Kbd>A</Kbd> approves, <Kbd>R</Kbd> rejects, <Kbd>?</Kbd> lists the rest.</span></p>
      <span className="flex items-center gap-2">
        <Btn tone="go" className="min-h-8 px-3 py-1" onClick={() => { dismiss(); onShow(); }}>Show me the decisions</Btn>
        <button type="button" onClick={dismiss} aria-label="Dismiss the tip" className="hq-focus rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
      </span>
    </aside>
  );
}

function Pulse({ agents, onOpen }: { agents: CrewAgent[]; onOpen: (a: CrewAgent) => void }) {
  const runs = useLatestRuns();
  const paused = usePausedIds();
  return (
    <ul className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2" aria-label="The team">
      {agents.map((a) => {
        const isPaused = paused.has(a.id);
        const last = runs.byAgent.get(a.id) ?? a.last_seen_at;
        return (
          <li key={a.id} className="shrink-0">
            <button type="button" onClick={() => onOpen(a)} aria-label={`${a.name}, ${isPaused ? 'paused' : a.status}. Open profile`} data-status={isPaused ? 'paused' : a.status} className="hq-focus hq-card hq-card-flat hq-interactive hq-presence flex w-[9.5rem] flex-col items-center gap-2 p-3 text-center">
              <Face agent={a} size={48} paused={isPaused} />
              <span className="min-w-0 max-w-full"><span className="block truncate text-sm font-bold">{a.name.split(' ')[0]}</span><span className="block truncate text-[11px] text-muted-foreground">{a.title}</span></span>
              {isPaused ? <Chip>Paused</Chip> : <Chip tone={statusTone(a.status)}>{STATUS_WORD[a.status] ?? a.status}</Chip>}
              <span className="text-[11px] text-muted-foreground">{last ? `Last run ${ago(last)}` : 'No runs yet'}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function TodayView({ data, onNavigate, onOpenAgent }: { data: HqData; onNavigate: Navigate; onOpenAgent: (a: CrewAgent) => void }) {
  const actions = useHqActions(data.agents);
  const paused = usePausedIds();
  const channel = useCrewChannel();
  const stuck = useMemo(() => computeHandoffs(channel.data ?? [], Date.now()).filter((h) => h.stuck), [channel.data]);
  const busy = data.agents.filter(isBusy);
  const decisions = data.proposalsWaiting + data.ordersChallenged;
  const top = data.items.slice(0, 3);

  if (data.loading) return <LoadingRows rows={4} label="Loading today" />;
  return (
    <div className="space-y-8">
      {data.error ? <ErrorState message={data.error} /> : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-live="polite">
        <Tile label="Decisions" value={decisions} sub={(decisions ? 'Proposals and challenged orders' : 'Nothing to approve') + (data.withAgent.length ? ` · ${data.withAgent.length} with the agents` : '')} tone={decisions ? 'risk' : 'ok'} onClick={() => onNavigate('decisions')} />
        <Tile label="Questions" value={data.questionsOpen} sub={data.questionsOpen ? 'Agents waiting for your answer' : 'No one is waiting on you'} tone={data.questionsOpen ? 'warn' : 'ok'} onClick={() => onNavigate('decisions')} />
        <Tile label="Working now" value={`${busy.length}/${data.agents.length}`} sub={busy.length ? busy.slice(0, 3).map((a) => a.name.split(' ')[0]).join(', ') + (busy.length > 3 ? '…' : '') : 'The team is idle'} tone={busy.length ? 'signal' : undefined} onClick={() => onNavigate('agents')} />
        <Tile label="Stuck hand-offs" value={stuck.length} sub={stuck.length ? 'Unanswered for over 30 minutes' : 'Nothing stuck between agents'} tone={stuck.length ? 'risk' : 'ok'} onClick={() => onNavigate('work', { sub: 'handoffs' })} />
      </div>

      <ShortcutHint onShow={() => onNavigate('decisions')} />
      <Brief data={data} onSend={actions} />

      <Section title="Team pulse" hint="Every agent, live. Click one for their profile.">
        {data.agents.length === 0 ? <EmptyState title="No agents yet" /> : <Pulse agents={data.agents} onOpen={onOpenAgent} />}
      </Section>

      <Section title="Most urgent" hint={top.length ? 'The first three of your stack, most urgent first.' : undefined}
        action={data.items.length > 3 ? <Btn tone="soft" onClick={() => onNavigate('decisions')}>See all {data.items.length}</Btn> : undefined}>
        {top.length === 0 ? <EmptyState title="All clear" action={<Btn tone="soft" onClick={() => onNavigate('work')}>See what the team is doing</Btn>}>Nothing needs you right now.</EmptyState> : (
          <div className="grid gap-4 xl:grid-cols-1">
            {top.map((i) => <DecisionCard key={i.id} item={i} byId={data.byId} actions={actions} paused={paused} stateOf={data.stateOf} challengeOf={data.challengeOf} compact onOpen={() => onNavigate('decisions', { focus: i.id })} />)}
          </div>
        )}
      </Section>

      {data.updates.length ? (
        <Section title="Updates" hint="Alerts, reports and reminders. Read, then say got it."
          action={data.updates.length > 1 ? <Btn tone="soft" onClick={() => actions.markUpdateRead(data.updates.map((m) => m.id))}>Got it on all {data.updates.length}</Btn> : undefined}>
          <ul className="space-y-2">
            {data.updates.slice(0, 5).map((m) => <UpdateCard key={m.id} m={m} data={data} actions={actions} paused={paused} />)}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}
