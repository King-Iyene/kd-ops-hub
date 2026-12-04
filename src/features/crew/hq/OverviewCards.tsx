// Three read-only cards built by plain rules from rows already loaded (see overview.ts): "Since you were away" on Today, the agent health board in Agents,
// and cost per outcome in Usage. Nothing here writes to the database; the only thing stored is the last-visit time, in this browser.
import { useEffect, useMemo, useState } from 'react';
import { ago } from '../helpers';
import { useCrewOrders, useCrewProposals } from '../useCrew';
import type { CrewAgent } from '../crewDb';
import { useLatestRuns, useSchedules } from './hooks';
import { scheduleHealth } from './dataSheets';
import { agentHealth, costPerOutcome, markVisit, readLastVisit, sinceAway } from './overview';
import { addDays, type UsageRow } from './usage';
import type { DecisionItem } from './logic';
import { Btn, Chip, Eyebrow, Face, HqCard } from './ui';
import type { HqData } from './useHq';

const textOf = (i: DecisionItem) => (i.kind === 'proposal' ? i.proposal.summary : i.kind === 'question' ? i.message.body : i.order.text);
const agentOf = (i: DecisionItem) => (i.kind === 'proposal' ? i.proposal.agent_id : i.kind === 'question' ? i.message.from_agent : i.order.agent_id);
const first = (data: HqData, id: string | null) => (id ? data.byId.get(id)?.name.split(' ')[0] : null) ?? 'Someone';

export function AwayCard({ data }: { data: HqData }) {
  // read once, when the screen opens; the time is saved when the owner leaves it (never on render)
  const [last] = useState(() => readLastVisit());
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const save = () => markVisit();
    window.addEventListener('pagehide', save);
    return () => { window.removeEventListener('pagehide', save); save(); };
  }, []);
  const runs = useLatestRuns();
  const sched = useSchedules();
  const away = useMemo(() => sinceAway({
    lastVisit: last, now: Date.now(),
    runs: (runs.data ?? []).map((r) => ({ ...r, finished_at: r.started_at })),
    needs: data.items.map((i) => ({ id: i.id, at: i.at, text: textOf(i), agentId: agentOf(i) })),
    failedSchedules: (sched.data ?? []).filter((s) => scheduleHealth(s) === 'failed').map((s) => ({ name: s.jobname, at: s.last_run ?? null })),
  }), [last, runs.data, sched.data, data.items]);
  if (!away.show || gone || (away.finished === 0 && away.failed.length === 0 && away.needsYou.length === 0 && away.failedSchedules.length === 0)) return null;
  return (
    <HqCard className="hq-pad" data-testid="away-card">
      <div className="flex flex-wrap items-center gap-2">
        <Eyebrow>Since you were away</Eyebrow><span className="text-xs text-muted-foreground">about {away.hoursAway} hours</span>
        <Btn className="ml-auto min-h-8 px-3 py-1" onClick={() => setGone(true)}>Got it</Btn>
      </div>
      <ul className="mt-2 space-y-1.5 text-sm">
        {away.finished ? <li><span className="hq-num font-bold">{away.finished}</span> run{away.finished === 1 ? '' : 's'} finished without you.</li> : null}
        {away.needsYou.length ? <li><span className="hq-num font-bold">{away.needsYou.length}</span> now need{away.needsYou.length === 1 ? 's' : ''} you; the oldest has waited {ago(away.needsYou[0].at)}: <span className="text-muted-foreground">{textOf(data.items.find((i) => i.id === away.needsYou[0].id)!).slice(0, 90)}</span></li> : null}
        {away.money.length ? <li><Chip tone="warn">money</Chip> {away.money.length} of those involve money.</li> : null}
        {away.failed.length ? <li><span className="font-bold">{away.failed.length} run{away.failed.length === 1 ? '' : 's'} failed:</span> {away.failed.map((f) => first(data, f.agentId)).filter((v, i, a) => a.indexOf(v) === i).join(', ')}.</li> : null}
        {away.failedSchedules.length ? <li><span className="font-bold">Schedules that failed:</span> {away.failedSchedules.map((s) => s.name).join(', ')}.</li> : null}
      </ul>
    </HqCard>
  );
}

export function HealthBoard({ data }: { data: HqData }) {
  const runs = useLatestRuns();
  const proposals = useCrewProposals('history');
  const lines = useMemo(() => {
    const now = Date.now();
    return data.agents.map((a: CrewAgent) => agentHealth({
      agentId: a.id,
      runs: (runs.data ?? []).filter((r) => r.agent_id === a.id).map((r) => ({ ...r, finished_at: r.started_at })),
      waiting: data.items.filter((i) => agentOf(i) === a.id).map((i) => ({ at: i.at })),
      verdicts: (proposals.data ?? []).reduce((v, p) => (p.agent_id !== a.id ? v : p.status === 'rejected' ? { ...v, rejected: v.rejected + 1 } : p.status === 'approved' || p.status === 'executed' ? { ...v, approved: v.approved + 1 } : v), { approved: 0, rejected: 0 }),
    }, now));
  }, [data.agents, data.items, runs.data, proposals.data]);
  const worry = lines.filter((l) => l.health !== 'ok').sort((a, b) => (a.health === 'bad' ? 0 : 1) - (b.health === 'bad' ? 0 : 1));
  if (worry.length === 0) return null;
  return (
    <HqCard flat className="hq-pad" data-testid="health-board">
      <Eyebrow>Agent health</Eyebrow>
      <ul className="mt-2 space-y-1.5">
        {worry.map((l) => {
          const a = data.byId.get(l.agentId);
          return <li key={l.agentId} className="flex items-start gap-2 text-sm">{a ? <Face agent={a} size={24} /> : null}<span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><span className="font-bold">{a?.name.split(' ')[0]}</span> <Chip tone={l.health === 'bad' ? 'risk' : 'warn'}>{l.health === 'bad' ? 'needs a look' : 'watch'}</Chip> <span className="text-muted-foreground">{l.reason}</span></span></li>;
        })}
      </ul>
    </HqCard>
  );
}

const kfmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const VERDICT = { cheap: 'good value', fair: 'fair', costly: 'costly for the result', nothing: 'tokens used, nothing finished' } as const;

export function CostCard({ rows, data, day }: { rows: UsageRow[]; data: HqData; day: string }) {
  const proposals = useCrewProposals('history');
  const orders = useCrewOrders();
  const list = useMemo(() => {
    const from = addDays(day, -6);
    const inWeek = (iso: string | null) => !!iso && iso.slice(0, 10) >= from;
    const usage = rows.filter((r) => r.day >= from && r.day <= day).map((r) => ({ agent_id: r.agent_id, runs: r.runs, tokens: r.input_tokens + r.output_tokens }));
    const outcomes = [
      ...(proposals.data ?? []).filter((p) => p.status === 'executed' && inWeek(p.executed_at ?? p.decided_at ?? p.created_at)).map((p) => ({ agentId: p.agent_id })),
      ...(orders.data ?? []).filter((o) => o.status === 'done' && inWeek(o.created_at)).map((o) => ({ agentId: o.agent_id })),
    ];
    return costPerOutcome(usage, outcomes);
  }, [rows, day, proposals.data, orders.data]);
  if (list.length === 0) return null;
  return (
    <HqCard flat className="hq-pad" data-testid="cost-card">
      <Eyebrow>Cost per outcome</Eyebrow>
      <p className="mt-0.5 text-sm text-muted-foreground">Tokens this week against what got finished (decisions carried out and orders done). Reading only.</p>
      <ul className="mt-3 space-y-1.5">
        {list.map((r) => {
          const a = data.byId.get(r.agentId);
          return (
            <li key={r.agentId} className="flex items-center gap-2 text-sm">{a ? <Face agent={a} size={24} /> : null}
              <span className="min-w-0 flex-1"><span className="font-bold">{a?.name.split(' ')[0] ?? 'Someone'}</span> <span className="text-muted-foreground">{kfmt(r.tokens)} tokens · {r.outcomes} finished{r.perOutcome !== null ? ` · ${kfmt(r.perOutcome)} each` : ''}</span></span>
              <Chip tone={r.verdict === 'costly' || r.verdict === 'nothing' ? 'warn' : r.verdict === 'cheap' ? 'ok' : 'neutral'}>{VERDICT[r.verdict]}</Chip>
            </li>
          );
        })}
      </ul>
    </HqCard>
  );
}
