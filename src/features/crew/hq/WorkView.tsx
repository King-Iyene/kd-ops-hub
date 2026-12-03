// WORK: what the team is doing, as four lanes built from orders, proposals, meetings, hand-offs and ideas; plus the full Orders, Ideas and Hand-offs screens.
import { useMemo, useState } from 'react';
import { ArrowRightLeft, ClipboardList, FileCheck2, Lightbulb, Users, type LucideIcon } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { HandoffsTab } from '../components/HandoffsTab';
import { IdeasTab } from '../components/IdeasTab';
import { OrdersTab } from '../components/OrdersTab';
import type { CrewAgent, CrewIdea, CrewMeeting, CrewOrder, CrewProposal } from '../crewDb';
import { ago } from '../helpers';
import { useCrewChannel, useCrewIdeas, useCrewMeetings, useCrewOrders, useCrewProposals } from '../useCrew';
import { useHqActions } from './actions';
import { DecisionCard } from './DecisionCard';
import { IdeaReply } from './IdeaReply';
import { FlowView } from './FlowTrail';
import { PdfButton } from './PdfButton';
import { ReplayView } from './ReplayView';
import { SchedulesView } from './SchedulesView';
import { ClaudeCodeQueue } from './ClaudeCodeQueue';
import { meetingReport, orderReport, proposalReport } from './report';
import { buildLanes, computeHandoffs, LANES, type LaneKey, type Navigate, type WorkCard } from './logic';
import { usePausedIds } from './pause';
import { Btn, Chip, EmptyState, ErrorState, Face, Eyebrow, LoadingRows, Prose } from './ui';
import type { HqData } from './useHq';

export type WorkSub = 'board' | 'orders' | 'ideas' | 'handoffs' | 'flow' | 'replay' | 'claudecode' | 'schedules';
const SUBS: { key: WorkSub; label: string }[] = [{ key: 'board', label: 'Board' }, { key: 'orders', label: 'Orders' }, { key: 'ideas', label: 'Ideas' }, { key: 'handoffs', label: 'Hand-offs' }, { key: 'flow', label: 'Flow' }, { key: 'replay', label: 'Replay' }, { key: 'claudecode', label: 'Claude Code' }, { key: 'schedules', label: 'Schedules' }];
const LANE_TONE: Record<LaneKey, 'neutral' | 'signal' | 'warn' | 'ok'> = { planned: 'neutral', progress: 'signal', waiting: 'warn', done: 'ok' };
const KIND_LABEL: Record<WorkCard['kind'], string> = { order: 'Order', proposal: 'Proposal', meeting: 'Meeting', handoff: 'Hand-off', idea: 'Idea' };
const PER_LANE = 25;

const KIND_HUE: Record<WorkCard['kind'], string> = { order: '152 58% 42%', proposal: '217 84% 58%', meeting: '350 72% 58%', handoff: '24 92% 54%', idea: '262 70% 62%' };
const KIND_ICON: Record<WorkCard['kind'], LucideIcon> = { order: ClipboardList, proposal: FileCheck2, meeting: Users, handoff: ArrowRightLeft, idea: Lightbulb };
const LANE_HUE: Record<LaneKey, string> = { planned: '215 14% 58%', progress: '217 84% 58%', waiting: '36 92% 52%', done: '152 58% 42%' };

function Card({ c, agent, paused, onOpen }: { c: WorkCard; agent?: CrewAgent; paused: boolean; onOpen: () => void }) {
  const Icon = KIND_ICON[c.kind];
  // something that has waited for you more than a day is flagged: it is the thing most likely to be forgotten
  const old = c.lane === 'waiting' && Date.now() - new Date(c.at).getTime() > 24 * 3600_000;
  return (
    <li>
      <button type="button" onClick={onOpen} style={{ ['--k' as string]: KIND_HUE[c.kind], boxShadow: 'inset 3px 0 0 hsl(var(--k))' }}
        className={cn('hq-focus hq-interactive w-full rounded-2xl border bg-card p-3 pl-4 text-left', c.alert ? 'border-[hsl(var(--hq-risk)/0.5)]' : 'border-border')}>
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[hsl(var(--k))]"><Icon className="h-3.5 w-3.5" aria-hidden />{KIND_LABEL[c.kind]}
          <span className={cn('ml-auto font-medium normal-case tracking-normal', old ? 'text-[hsl(var(--hq-warn))]' : 'text-muted-foreground')}>{ago(c.at)}</span></span>
        <span className="mt-1 line-clamp-3 block text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{c.title}</span>
        <span className="mt-2 flex items-center gap-2">
          {agent ? <Face agent={agent} size={24} paused={paused} /> : null}
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{agent?.name.split(' ')[0]}</span>
          {c.badge ? <Chip tone={c.alert ? 'risk' : LANE_TONE[c.lane]} className="shrink-0">{c.badge}</Chip> : null}
        </span>
      </button>
    </li>
  );
}

interface Detail { card: WorkCard; proposal?: CrewProposal; order?: CrewOrder; meeting?: CrewMeeting; idea?: CrewIdea; handoff?: ReturnType<typeof computeHandoffs>[number] }

function DetailSheet({ d, data, onClose, onNavigate }: { d: Detail | null; data: HqData; onClose: () => void; onNavigate: Navigate }) {
  const actions = useHqActions(data.agents);
  const paused = usePausedIds();
  const agent = d?.card.agentId ? data.byId.get(d.card.agentId) : undefined;
  const p = d?.proposal;
  const pendingItem = p && p.status === 'pending' ? data.items.find((i) => i.id === p.id) ?? { kind: 'proposal' as const, id: p.id, at: p.created_at, rank: 0, proposal: p } : null;
  return (
    <Sheet open={!!d} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl">
        {d ? (
          <>
            <SheetHeader className="space-y-1 border-b border-border p-5 text-left">
              <Eyebrow>{KIND_LABEL[d.card.kind]} · {d.card.badge}</Eyebrow>
              <SheetTitle className="pr-8 text-lg leading-snug [overflow-wrap:anywhere]">{d.card.title.length > 160 ? d.card.title.slice(0, 160) + '…' : d.card.title}</SheetTitle>
              <SheetDescription className="flex items-center gap-2">{agent ? <><Face agent={agent} size={24} paused={paused.has(agent.id)} />{agent.name} · {agent.title}</> : 'Details'}</SheetDescription>
            </SheetHeader>
            <div className="min-w-0 space-y-4 p-5">
              {pendingItem ? <DecisionCard item={pendingItem} byId={data.byId} actions={actions} paused={paused} stateOf={data.stateOf} challengeOf={data.challengeOf} compact /> : null}
              {pendingItem && p ? <div className="flex justify-end"><PdfButton build={() => proposalReport(p, agent)} /></div> : null}
              {p && !pendingItem ? (
                <div className="space-y-2 text-sm">
                  <p className="flex flex-wrap gap-2"><Chip>{p.status}</Chip><Chip tone={p.risk === 'high' ? 'risk' : p.risk === 'medium' ? 'warn' : 'ok'}>{p.risk} risk</Chip>{p.decided_at ? <span className="text-xs text-muted-foreground">decided {ago(p.decided_at)}</span> : null}</p>
                  {p.rationale ? <Prose text={p.rationale} lines={8} /> : null}
                  {p.decision_note ? <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Your note: {p.decision_note}</p> : null}
                  {p.error ? <p className="text-xs text-[hsl(var(--hq-risk))] [overflow-wrap:anywhere]">Could not be applied: {p.error}</p> : null}
                  <div className="flex flex-wrap gap-2"><Btn tone="soft" onClick={() => onNavigate('decisions', { sub: 'history' })}>Open in decision history</Btn><PdfButton build={() => proposalReport(p, agent)} /></div>
                </div>
              ) : null}
              {d.order ? (
                <div className="space-y-2 text-sm">
                  <p className="flex flex-wrap gap-2"><Chip>{d.order.status}</Chip><span className="text-xs text-muted-foreground">given {ago(d.order.created_at)}</span></p>
                  <Prose text={d.order.text} lines={8} />
                  {d.order.challenge ? <div className="rounded-xl bg-[hsl(var(--hq-risk)/0.08)] p-3"><Eyebrow>Their challenge</Eyebrow><Prose text={d.order.challenge} lines={8} className="mt-1" /></div> : null}
                  {d.order.owner_response ? <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Your answer: {d.order.owner_response}</p> : null}
                  <div className="flex flex-wrap gap-2"><Btn tone="soft" onClick={() => onNavigate('work', { sub: 'orders' })}>Open in Orders</Btn><PdfButton build={() => orderReport(d.order!, agent)} /></div>
                </div>
              ) : null}
              {d.meeting ? (
                <div className="space-y-2 text-sm">
                  <p className="flex flex-wrap gap-2"><Chip tone={d.meeting.status === 'open' ? 'ok' : 'neutral'}>{d.meeting.status}</Chip><span className="text-xs text-muted-foreground">round {d.meeting.round} of {d.meeting.max_rounds}</span></p>
                  {d.meeting.brief ? <Prose text={d.meeting.brief} lines={5} /> : null}
                  {d.meeting.minutes ? <div className="rounded-xl bg-muted/60 p-3"><Eyebrow>Minutes</Eyebrow><Prose text={d.meeting.minutes.summary} lines={8} className="mt-1" />{d.meeting.minutes.needs_owner.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{d.meeting.minutes.needs_owner.map((n, i) => <li key={i} className="[overflow-wrap:anywhere]">{n}</li>)}</ul> : null}</div> : null}
                  <div className="flex flex-wrap gap-2"><Btn tone="soft" onClick={() => onNavigate('meetings')}>Open in Meetings</Btn><PdfButton build={() => meetingReport(d.meeting!, data.byId)} /></div>
                </div>
              ) : null}
              {d.handoff ? (
                <div className="space-y-2 text-sm">
                  <p className="flex flex-wrap gap-2"><Chip tone={d.handoff.stuck ? 'risk' : 'neutral'}>{d.handoff.answeredAt ? `Answered ${ago(d.handoff.answeredAt)}` : d.handoff.stuck ? 'Stuck' : 'Waiting for an answer'}</Chip><span className="text-xs text-muted-foreground">{data.byId.get(d.handoff.m.from_agent ?? '')?.name.split(' ')[0]} to {data.byId.get(d.handoff.m.to_agent ?? '')?.name.split(' ')[0]} · {ago(d.handoff.m.created_at)}</span></p>
                  <Prose text={d.handoff.m.body} lines={12} />
                  <Btn tone="soft" onClick={() => onNavigate('work', { sub: 'handoffs' })}>Open in Hand-offs</Btn>
                </div>
              ) : null}
              {d.idea ? (
                <div className="space-y-2 text-sm">
                  <p className="flex flex-wrap gap-2"><Chip>{d.idea.status}</Chip><Chip>{d.idea.priority} priority</Chip><span className="text-xs text-muted-foreground">{d.idea.support_count} need it</span></p>
                  <Prose text={d.idea.problem} lines={8} />
                  {d.idea.proposal ? <Prose text={'Build: ' + d.idea.proposal} lines={6} /> : null}
                  <IdeaReply idea={d.idea} />
                  <Btn tone="soft" onClick={() => onNavigate('work', { sub: 'ideas' })}>Open in Ideas</Btn>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Board({ data, onNavigate }: { data: HqData; onNavigate: Navigate }) {
  const orders = useCrewOrders();
  const waiting = useCrewProposals('waiting');
  const carry = useCrewProposals('carry_out');
  const history = useCrewProposals('history');
  const meetings = useCrewMeetings(true);
  const channel = useCrewChannel();
  const ideas = useCrewIdeas();
  const paused = usePausedIds();
  const [open, setOpen] = useState<Detail | null>(null);
  const [only, setOnly] = useState<LaneKey | 'all'>('all');
  const [who, setWho] = useState<string | null>(null);
  const [kindOnly, setKindOnly] = useState<WorkCard['kind'] | null>(null);

  const loading = [orders, waiting, carry, history, meetings, channel, ideas].some((q) => q.isLoading);
  const error = [orders, waiting, carry, history, meetings, channel, ideas].find((q) => q.error)?.error?.message ?? null;
  const proposals = useMemo(() => [...(waiting.data ?? []), ...(carry.data ?? []), ...(history.data ?? [])], [waiting.data, carry.data, history.data]);
  const handoffs = useMemo(() => computeHandoffs(channel.data ?? [], Date.now()), [channel.data]);
  const withAgentIds = useMemo(() => new Set(data.withAgent.map((w) => w.proposal.id)), [data.withAgent]);
  const lanes = useMemo(() => buildLanes({ orders: orders.data ?? [], proposals, meetings: meetings.data ?? [], handoffs, ideas: ideas.data ?? [], now: Date.now(), withAgent: withAgentIds }), [orders.data, proposals, meetings.data, handoffs, ideas.data, withAgentIds]);

  const find = (c: WorkCard): Detail => ({
    card: c,
    proposal: c.kind === 'proposal' ? proposals.find((p) => p.id === c.ref) : undefined,
    order: c.kind === 'order' ? (orders.data ?? []).find((o) => o.id === c.ref) : undefined,
    meeting: c.kind === 'meeting' ? (meetings.data ?? []).find((m) => m.id === c.ref) : undefined,
    handoff: c.kind === 'handoff' ? handoffs.find((h) => h.m.id === c.ref) : undefined,
    idea: c.kind === 'idea' ? (ideas.data ?? []).find((i) => i.id === c.ref) : undefined,
  });

  if (loading) return <LoadingRows rows={3} label="Loading the board" />;
  const empty = LANES.every((l) => lanes[l.key].length === 0);
  const every = LANES.flatMap((l) => lanes[l.key]);
  const people = [...new Set(every.map((c) => c.agentId).filter((x): x is string => !!x))].map((id) => data.byId.get(id)).filter((a): a is CrewAgent => !!a);
  const kindCounts = (Object.keys(KIND_LABEL) as WorkCard['kind'][]).map((k) => [k, every.filter((c) => c.kind === k).length] as const).filter(([, n]) => n > 0);
  const keep = (c: WorkCard) => (!who || c.agentId === who) && (!kindOnly || c.kind === kindOnly);
  const shownLanes = Object.fromEntries(LANES.map((l) => [l.key, lanes[l.key].filter(keep)])) as typeof lanes;
  const waitingOld = lanes.waiting.filter((c) => Date.now() - new Date(c.at).getTime() > 24 * 3600_000).length;
  return (
    <div className="space-y-4">
      {error ? <ErrorState message={error} /> : null}
      <div className="flex flex-wrap gap-1.5 lg:hidden" role="group" aria-label="Show lane">
        {(['all', ...LANES.map((l) => l.key)] as const).map((k) => (
          <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(k)} className={cn('hq-focus rounded-full border px-3 py-1 text-xs font-bold', only === k ? 'border-[hsl(var(--hq-signal))] bg-[hsl(var(--hq-signal)/0.12)] text-[hsl(var(--hq-signal-ink))]' : 'border-border text-muted-foreground')}>
            {k === 'all' ? 'All lanes' : `${LANES.find((l) => l.key === k)!.label} ${lanes[k].length}`}
          </button>
        ))}
      </div>
      {!empty ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Show only this kind">
            {kindCounts.map(([k, n]) => {
              const Icon = KIND_ICON[k];
              return (
                <button key={k} type="button" aria-pressed={kindOnly === k} onClick={() => setKindOnly(kindOnly === k ? null : k)} style={{ ['--k' as string]: KIND_HUE[k] }}
                  className={cn('hq-focus inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition', kindOnly === k ? 'border-[hsl(var(--k))] bg-[hsl(var(--k)/0.16)]' : 'border-border text-muted-foreground hover:bg-muted')}>
                  <Icon className="h-3.5 w-3.5 text-[hsl(var(--k))]" aria-hidden />{KIND_LABEL[k]}<span className="hq-num">{n}</span>
                </button>
              );
            })}
          </div>
          {people.length > 1 ? (
            <div className="flex items-center gap-1" role="group" aria-label="Show only one person">
              {people.map((a) => (
                <button key={a.id} type="button" aria-pressed={who === a.id} aria-label={`Only ${a.name}`} title={a.name} onClick={() => setWho(who === a.id ? null : a.id)}
                  className={cn('hq-focus rounded-full p-0.5 transition', who === a.id ? 'ring-2 ring-[hsl(var(--hq-signal))]' : who ? 'opacity-40 hover:opacity-100' : 'hover:opacity-80')}><Face agent={a} size={26} paused={paused.has(a.id)} /></button>
              ))}
            </div>
          ) : null}
          {waitingOld > 0 ? <span className="ml-auto text-xs font-semibold text-[hsl(var(--hq-warn))]">{waitingOld} waiting for you more than a day</span> : null}
        </div>
      ) : null}
      {empty ? <EmptyState title="Nothing on the board yet" action={<Btn tone="soft" onClick={() => onNavigate('work', { sub: 'orders' })}>Give an order</Btn>}>Orders, proposals and meetings show up here.</EmptyState> : (
        <div className="grid items-start gap-4 lg:grid-cols-4">
          {LANES.map((l) => (
            <section key={l.key} aria-label={l.label} style={{ ['--lane' as string]: LANE_HUE[l.key], boxShadow: 'inset 0 2px 0 hsl(var(--lane))' }}
              className={cn('hq-lane min-w-0 rounded-2xl p-3', only !== 'all' && only !== l.key && 'hidden lg:block')}>
              <header className="mb-3 flex items-center justify-between gap-2 px-1">
                <div><h3 className="flex items-center gap-2 text-sm font-bold"><span className="h-2 w-2 rounded-full bg-[hsl(var(--lane))]" aria-hidden />{l.label}</h3><p className="text-[11px] text-muted-foreground">{l.hint}</p></div>
                <span className="hq-num rounded-full bg-[hsl(var(--lane)/0.16)] px-2 py-0.5 text-xs font-bold text-[hsl(var(--lane))]">{shownLanes[l.key].length}{shownLanes[l.key].length !== lanes[l.key].length ? <span className="font-medium text-muted-foreground"> / {lanes[l.key].length}</span> : null}</span>
              </header>
              {shownLanes[l.key].length === 0 ? <p className="rounded-lg px-2 py-1.5 text-center text-xs text-muted-foreground">{lanes[l.key].length ? 'Nothing matches the filter' : 'Nothing here'}</p> : (
                <ul className="space-y-2">{shownLanes[l.key].slice(0, PER_LANE).map((c) => <Card key={c.id} c={c} agent={c.agentId ? data.byId.get(c.agentId) : undefined} paused={!!c.agentId && paused.has(c.agentId)} onOpen={() => setOpen(find(c))} />)}</ul>
              )}
              {shownLanes[l.key].length > PER_LANE ? <p className="mt-2 text-center text-[11px] text-muted-foreground">+{shownLanes[l.key].length - PER_LANE} more</p> : null}
            </section>
          ))}
        </div>
      )}
      <DetailSheet d={open} data={data} onClose={() => setOpen(null)} onNavigate={(v, o) => { setOpen(null); onNavigate(v, o); }} />
    </div>
  );
}

export function WorkView({ data, sub, onSub, onNavigate }: { data: HqData; sub: WorkSub; onSub: (s: WorkSub) => void; onNavigate: Navigate }) {
  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap rounded-xl bg-muted p-1" role="tablist" aria-label="Work">
        {SUBS.map((s) => <button key={s.key} type="button" role="tab" aria-selected={sub === s.key} onClick={() => onSub(s.key)} className={cn('hq-focus rounded-lg px-3 py-1.5 text-sm font-bold transition', sub === s.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>{s.label}</button>)}
      </div>
      {sub === 'board' ? <Board data={data} onNavigate={onNavigate} /> : null}
      {sub === 'orders' ? <OrdersTab /> : null}
      {sub === 'ideas' ? <IdeasTab /> : null}
      {sub === 'flow' ? <FlowView data={data} /> : null}
      {sub === 'replay' ? <ReplayView data={data} /> : null}
      {sub === 'schedules' ? <SchedulesView /> : null}
      {sub === 'claudecode' ? <ClaudeCodeQueue data={data} /> : null}
      {sub === 'handoffs' ? <div className="rounded-2xl border border-border bg-card p-4"><HandoffsTab /></div> : null}
    </div>
  );
}
