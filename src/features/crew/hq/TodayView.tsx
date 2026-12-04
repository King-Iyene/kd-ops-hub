// TODAY: the briefing. Hale's latest brief, four live numbers, the team's pulse, and the three decisions that matter most.
import { useMemo, useState } from 'react';
import { Check, Keyboard, Send, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CrewAgent, CrewMessage } from '../crewDb';
import { ago } from '../helpers';
import { useCrewChannel } from '../useCrew';
import { useHqActions } from './actions';
import { AccessCards } from './AccessCards';
import { HandoffIn } from './HandoffIn';
import { AutoLogCard } from './AutoLogCard';
import { DecisionCard } from './DecisionCard';
import { FloorMap } from './FloorMap';
import { useLatestRuns } from './hooks';
import { computeHandoffs, isBusy, type Navigate } from './logic';
import { usePausedIds } from './pause';
import { StatusLights } from './StatusLights';
import { PickupChip } from './Receipts';
import { PdfButton } from './PdfButton';
import { briefReport } from './report';
import { Btn, Chip, EmptyState, ErrorState, Eyebrow, Face, HqCard, Kbd, LoadingRows, Prose, Section } from './ui';
import { Composer, AttachmentThumbs } from './Composer';
import { useDismissed, useShortcutHint } from './store';
import { UpdateCard } from './UpdateCard';
import { STATUS_WORD, statusTone } from './tones';
import type { HqData } from './useHq';

export function greeting(d = new Date()) { const h = d.getHours(); return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

function StripItem({ tone, value, label, onClick }: { tone: 'risk' | 'warn' | 'signal' | 'ok' | 'neutral'; value: number | string; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} data-tone={tone === 'neutral' ? undefined : tone} className="hq-strip-item hq-focus" aria-label={`${value} ${label}`}>
      <span className="hq-dot" data-tone={tone === 'neutral' ? undefined : tone} aria-hidden />
      <span className="hq-num font-semibold">{value}</span>
      <span className="text-muted-foreground">{label}</span>
    </button>
  );
}

export function Brief({ data, onSend }: { data: HqData; onSend: ReturnType<typeof useHqActions> }) {
  const cfo = data.agents.find((a) => a.slug === 'cfo');
  const briefs = data.messages.filter((m) => m.kind === 'brief' && m.to_owner && m.from_agent);
  const mine = briefs.filter((m) => m.from_agent === cfo?.id);
  const { dismissed, dismiss } = useDismissed();
  // the newest brief is THE brief: once it is marked done, nothing takes its place (an older one must never come back); the next morning's brief does
  const latest: CrewMessage | undefined = [...(mine.length ? mine : briefs)].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const brief: CrewMessage | undefined = latest && !dismissed.has(latest.id) ? latest : undefined;
  const author = (brief ?? latest)?.from_agent ? data.byId.get((brief ?? latest)!.from_agent!) : cfo;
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
  const first = author?.name.split(' ')[0] ?? 'them';
  const hasThread = thread.length > 0 || !!(author && sentAt && !answered);
  const closed = !brief && !!latest;   // marked done: a compact line, not a big empty card
  return (
    <HqCard glow className="hq-pad-xl">
      <div className={cn('grid gap-x-8 gap-y-4', hasThread && 'lg:grid-cols-2')}>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {author ? <Face agent={author} size={closed ? 40 : 52} paused={paused.has(author.id)} /> : null}
            <div className="min-w-0 flex-1 basis-40">
              <Eyebrow>{greeting()}<span className="hidden sm:inline"> · {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span></Eyebrow>
              <h2 className="hq-h2 md:text-xl">{author ? `${first}'s daily brief` : 'Daily brief'}</h2>
              {brief ? <p className="text-xs text-muted-foreground">{author?.title} · written {ago(brief.created_at)}</p> : null}
            </div>
            {brief && !brief.read_at ? <Btn tone="soft" onClick={() => onSend.markUpdateRead([brief.id])}><Check className="h-4 w-4" />Got it</Btn> : brief ? <Chip tone="ok">Read</Chip> : null}
            {brief ? <PdfButton tone="ghost" build={() => briefReport(author, brief.body, brief.created_at)} /> : null}
            {brief && answered ? <Btn tone="soft" onClick={() => dismiss(brief.id)}><Check className="h-4 w-4" />Done with this brief</Btn> : null}
          </div>
          {brief && stale && !showOld ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">No brief yet today. Your last one is {ago(brief.created_at)} old; a fresh one is written each morning, after the morning check of the mail, KDOps and the team.</p>
              <div className="flex flex-wrap gap-2">
                {author ? <Btn tone="go" disabled={onSend.sending} onClick={() => onSend.send(author.id, 'Please write today\'s daily brief now: check the mail, KDOps and tracking, confirm with the heads, and give me one brief.', 'brief', () => setSentAt(new Date().toISOString()))}><Send className="h-4 w-4" />Ask {first} for today&rsquo;s brief now</Btn> : null}
                <Btn tone="soft" onClick={() => setShowOld(true)}>Show the old brief</Btn>
              </div>
            </div>
          ) : brief ? <Prose text={brief.body} lines={hasThread ? 8 : 6} className="[&_p]:text-[15px]" /> : (
            <p className="text-sm text-muted-foreground">{closed ? `You marked this brief done. ${first} writes the next one in the morning, or ask for a fresh one now.` : 'No brief yet. Your Chief of Staff writes one each morning after the stand-up; ask for one now and it will be here when they have it.'}</p>
          )}
          {author ? (
            <Composer ariaLabel={`Message ${first}`} value={text} onChange={setText} sending={onSend.sending} placeholder={brief ? `Reply to ${first}, or ask a follow-up…` : `Ask ${first} for today's brief…`}
              onSubmit={(files, done) => onSend.send(author.id, text.trim(), 'brief', () => { setSentAt(new Date().toISOString()); setText(''); done(); }, files)} />
          ) : null}
        </div>
        {hasThread ? (
          <div className="min-w-0 space-y-2 lg:border-l lg:border-border lg:pl-8">
            {thread.length > 0 ? (
              <ul className="space-y-2" aria-label={`Your conversation with ${first} about this brief`}>
                {thread.map((m) => (
                  <li key={m.id} className={cn('rounded-xl p-3 text-sm', m.from_agent ? 'mr-6 bg-muted/60' : 'ml-6 border border-[hsl(var(--hq-signal)/0.35)] bg-[hsl(var(--hq-signal)/0.08)]')}>
                    <p className="text-xs font-bold">{m.from_agent ? first : 'You'} <span className="font-normal text-muted-foreground">· {ago(m.created_at)}</span></p>
                    {m.attachments?.length && m.body === '(a picture)' ? null : <Prose text={m.body} lines={8} className="mt-1 [&_p]:text-[14px]" />}
                    <AttachmentThumbs items={m.attachments} />
                  </li>
                ))}
              </ul>
            ) : null}
            {author && sentAt && !answered ? (
              <div className="space-y-2" role="status">
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">Sent. {first} is on it <PickupChip agent={author} sentAt={sentAt} paused={paused.has(author.id)} /></p>
                {answer ? <div className="mr-6 rounded-xl bg-muted/60 p-3"><p className="text-xs font-bold">{first} answered {ago(answer.created_at)}</p><Prose text={answer.body} lines={8} className="mt-1 [&_p]:text-[14px]" /></div> : <p className="text-xs text-muted-foreground">The answer will appear here as soon as {first} has written it.</p>}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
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

const ROSTER_ORDER: Record<string, number> = { waiting_approval: 0, working: 1, thinking: 1, meeting: 2, walking: 2, idle: 3, offline: 4 };

/** The team as a roster: one row each, ordered by who needs you, then who is working. Status is a dot and a word; what they are doing is named in the row. */
function Roster({ agents, onOpen }: { agents: CrewAgent[]; onOpen: (a: CrewAgent) => void }) {
  const runs = useLatestRuns();
  const paused = usePausedIds();
  const rows = [...agents].sort((x, y) => (ROSTER_ORDER[x.status] ?? 5) - (ROSTER_ORDER[y.status] ?? 5) || x.name.localeCompare(y.name));
  return (
    <ul className="hq-roster" aria-label="The team">
      {rows.map((a) => {
        const isPaused = paused.has(a.id);
        const last = runs.byAgent.get(a.id) ?? a.last_seen_at;
        return (
          <li key={a.id}>
            <button type="button" onClick={() => onOpen(a)} aria-label={`${a.name}, ${isPaused ? 'paused' : a.status}. Open profile`} data-status={isPaused ? 'paused' : a.status} className="hq-roster-row hq-focus">
              <Face agent={a} size={32} paused={isPaused} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{a.name}<span className="ml-2 text-xs font-normal text-muted-foreground">{a.title}</span></span>
                <span className="block truncate text-xs text-muted-foreground">{!isPaused && a.activity ? a.activity : last ? `Last run ${ago(last)}` : 'No runs yet'}</span>
              </span>
              {isPaused ? <Chip>Paused</Chip> : <Chip tone={statusTone(a.status)}>{STATUS_WORD[a.status] ?? a.status}</Chip>}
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
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem] xl:items-start">
    <div className="min-w-0 space-y-6">
      {data.error ? <ErrorState message={data.error} /> : null}
      <StatusLights onNavigate={onNavigate} />

      <div className="hq-strip" aria-live="polite">
        <StripItem tone={decisions ? 'risk' : 'ok'} value={decisions} label={decisions === 1 ? 'decision waiting' : 'decisions waiting'} onClick={() => onNavigate('decisions')} />
        <StripItem tone={data.questionsOpen ? 'warn' : 'ok'} value={data.questionsOpen} label={data.questionsOpen === 1 ? 'question for you' : 'questions for you'} onClick={() => onNavigate('decisions')} />
        <StripItem tone={busy.length ? 'signal' : 'neutral'} value={`${busy.length}/${data.agents.length}`} label="working now" onClick={() => onNavigate('agents')} />
        <StripItem tone={stuck.length ? 'risk' : 'ok'} value={stuck.length} label={stuck.length === 1 ? 'hand-off stuck' : 'hand-offs stuck'} onClick={() => onNavigate('work', { sub: 'handoffs' })} />
      </div>

      <ShortcutHint onShow={() => onNavigate('decisions')} />

      <Section title="Needs you" hint={top.length ? 'The first three of your stack, most urgent first.' : undefined}
        action={data.items.length > 3 ? <Btn tone="soft" onClick={() => onNavigate('decisions')}>See all {data.items.length}</Btn> : undefined}>
        {top.length === 0 ? <EmptyState compact title="All clear" action={<Btn tone="soft" className="min-h-8 px-3 py-1" onClick={() => onNavigate('work')}>See what the team is doing</Btn>}>Nothing needs you right now.</EmptyState> : (
          <div className="grid gap-4 xl:grid-cols-1">
            {top.map((i) => <DecisionCard key={i.id} item={i} byId={data.byId} actions={actions} paused={paused} stateOf={data.stateOf} challengeOf={data.challengeOf} compact onOpen={() => onNavigate('decisions', { focus: i.id })} />)}
          </div>
        )}
      </Section>

      <Brief data={data} onSend={actions} />

      <HandoffIn data={data} />

      <AutoLogCard byId={data.byId} />

      <Section title="The team" hint="Who needs you first, then who is working. Open one for their profile.">
        {data.agents.length === 0 ? <EmptyState title="No agents yet" /> : <Roster agents={data.agents} onOpen={onOpenAgent} />}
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
    <aside className="min-w-0 space-y-4 xl:sticky xl:top-[4.5rem]" aria-label="The floor and access">
      <FloorMap agents={data.agents} onOpen={onOpenAgent} />
      <AccessCards byId={data.byId} />
    </aside>
    </div>
  );
}
