// USAGE: what the agents spend in tokens, always visible. Totals (today, this week, this month), a table per agent, a 14-day chart stacked by
// agent, and the weeks side by side. Plain SVG and CSS, no chart library. Also the small chip shown on an agent's card and profile.
import { useMemo, useState } from 'react';
import { Coins } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CrewAgent } from '../crewDb';
import { useUsage } from './queries';
import { CostCard } from './OverviewCards';
import { agentChip, addDays, dailySeries, dayKey, fmtChange, fmtCost, fmtTokens, hasCost, LONG_DAY, perAgent, periodTotals, SHORT_DAY, weekStart, weeklySeries, type Totals, type UsageRow } from './usage';
import { Chip, EmptyState, ErrorState, Eyebrow, Face, HqCard, LoadingRows } from './ui';
import { LimitsCard } from './LimitsCard';
import { wasteCheck } from './waste';
import { ClaudeAccountsCard } from './ClaudeAccounts';
import type { HqData } from './useHq';

const today = () => dayKey(new Date());
const first = (a?: Pick<CrewAgent, 'name'>) => a?.name.split(' ')[0] ?? 'Someone';
const FALLBACK = ['#6366f1', '#14b8a6', '#f59e0b', '#ec4899', '#22c55e', '#0ea5e9', '#a855f7', '#ef4444'];
const colorOf = (a: CrewAgent | undefined, i: number) => (a?.color && /^#[0-9a-f]{3,8}$/i.test(a.color) ? a.color : FALLBACK[i % FALLBACK.length]);
const costWords = (t: Totals) => (t.cost === null ? 'cost unknown' : `~${fmtCost(t.cost)}`);

/** The small chip on an agent's card and in the profile header: tokens today and over 7 days. Shows nothing when usage cannot be read. */
export function UsageChip({ agentId, className }: { agentId: string; className?: string }) {
  const { rows, isLoading, error } = useUsage();
  if (isLoading || error) return null;
  const c = agentChip(rows, agentId, today());
  return (
    <Chip tone={c.today.tokens > 0 ? 'signal' : 'neutral'} className={className} title={`Tokens in and out. Today: ${c.today.tokens.toLocaleString()} over ${c.today.runs} runs. Last 7 days: ${c.week.tokens.toLocaleString()} over ${c.week.runs} runs.`}>
      <Coins className="h-3 w-3" aria-hidden />
      <span className="hq-num">{fmtTokens(c.today.tokens)} tokens today · {fmtTokens(c.week.tokens)} 7d</span>
    </Chip>
  );
}

/** One line for the top of the Agents section: the day and the week, so the owner always sees the spend. */
export function UsageStrip({ onOpen }: { onOpen?: () => void }) {
  const { rows, isLoading, error } = useUsage();
  if (isLoading || error) return null;
  const p = periodTotals(rows, today());
  const body = <><Coins className="h-4 w-4" aria-hidden /><span><span className="hq-num font-bold">{fmtTokens(p.today.tokens)}</span> tokens today · <span className="hq-num font-bold">{fmtTokens(p.week.tokens)}</span> this week</span></>;
  const cls = 'inline-flex items-center gap-2 rounded-xl bg-muted px-3 py-1.5 text-sm text-muted-foreground';
  return onOpen ? <button type="button" onClick={onOpen} className={cn(cls, 'hq-focus hover:text-foreground')} aria-label={`Token usage: ${p.today.tokens} today, ${p.week.tokens} this week. Open the usage view`}>{body}</button> : <p className={cls}>{body}</p>;
}

function Stat({ label, t, hint }: { label: string; t: Totals; hint?: string }) {
  return (
    <HqCard flat className="min-w-0 hq-pad">
      <Eyebrow>{label}</Eyebrow>
      <p className="hq-num mt-1 text-3xl font-bold tracking-tight">{fmtTokens(t.tokens)}<span className="ml-1.5 text-sm font-medium text-muted-foreground">tokens</span></p>
      <p className="mt-1 text-xs text-muted-foreground">{fmtTokens(t.input)} in · {fmtTokens(t.output)} out · {t.runs} {t.runs === 1 ? 'run' : 'runs'}</p>
      <p className="text-xs text-muted-foreground">{costWords(t)}{t.cacheRead + t.cacheWrite > 0 ? ` · ${fmtTokens(t.cacheRead + t.cacheWrite)} cached` : ''}{hint ? ` · ${hint}` : ''}</p>
    </HqCard>
  );
}

type Span = 'today' | '7d' | '30d';
const SPANS: { key: Span; label: string }[] = [{ key: 'today', label: 'Today' }, { key: '7d', label: '7 days' }, { key: '30d', label: '30 days' }];

function AgentTable({ rows, byId, showCost }: { rows: UsageRow[]; byId: Map<string, CrewAgent>; showCost: boolean }) {
  const [span, setSpan] = useState<Span>('7d');
  const t = today();
  const from = span === 'today' ? t : span === '7d' ? addDays(t, -6) : addDays(t, -29);
  const list = useMemo(() => perAgent(rows, from, t), [rows, from, t]);
  const max = Math.max(1, ...list.map((x) => x.totals.tokens));
  return (
    <HqCard flat className="hq-pad">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Eyebrow>By agent</Eyebrow>
        <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="Period">
          {SPANS.map((s) => <button key={s.key} type="button" role="tab" aria-selected={span === s.key} onClick={() => setSpan(s.key)} className={cn('hq-focus rounded-lg px-3 py-1 text-xs font-bold transition', span === s.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>{s.label}</button>)}
        </div>
      </div>
      {list.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No runs in this period.</p> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <caption className="sr-only">Tokens used by each agent, most first</caption>
            <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th scope="col" className="py-1 pr-3 font-semibold">Agent</th><th scope="col" className="px-2 py-1 text-right font-semibold">Runs</th><th scope="col" className="px-2 py-1 text-right font-semibold">In</th><th scope="col" className="px-2 py-1 text-right font-semibold">Out</th>{showCost ? <th scope="col" className="px-2 py-1 text-right font-semibold">Cost</th> : null}<th scope="col" className="w-1/4 py-1 pl-3 font-semibold"><span className="sr-only">Share</span></th></tr></thead>
            <tbody>
              {list.map((x, i) => {
                const a = byId.get(x.agentId);
                return (
                  <tr key={x.agentId} className="border-t border-border">
                    <th scope="row" className="py-2 pr-3 text-left font-semibold"><span className="flex min-w-0 items-center gap-2">{a ? <Face agent={a} size={22} /> : null}<span className="truncate">{first(a)}</span></span></th>
                    <td className="hq-num px-2 py-2 text-right">{x.totals.runs}</td>
                    <td className="hq-num px-2 py-2 text-right">{fmtTokens(x.totals.input)}</td>
                    <td className="hq-num px-2 py-2 text-right">{fmtTokens(x.totals.output)}</td>
                    {showCost ? <td className="hq-num px-2 py-2 text-right">{fmtCost(x.totals.cost)}</td> : null}
                    <td className="py-2 pl-3"><div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${first(a)}: ${Math.round((x.totals.tokens / max) * 100)}% of the biggest`}><div className="h-full rounded-full" style={{ width: `${Math.max(2, (x.totals.tokens / max) * 100)}%`, background: colorOf(a, i) }} /></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </HqCard>
  );
}

function DailyChart({ rows, agents }: { rows: UsageRow[]; agents: CrewAgent[] }) {
  const bars = useMemo(() => dailySeries(rows, today(), 14), [rows]);
  const idx = new Map(agents.map((a, i) => [a.id, i]));
  const byId = new Map(agents.map((a) => [a.id, a]));
  const max = Math.max(1, ...bars.map((b) => b.tokens));
  const used = [...new Set(bars.flatMap((b) => b.byAgent.map((x) => x.agentId)))];
  const W = 560, H = 170, padL = 4, padB = 22, gap = 6;
  const bw = (W - padL) / bars.length - gap;
  const plotH = H - padB - 6;
  const total = bars.reduce((s, b) => s + b.tokens, 0);
  return (
    <HqCard flat className="hq-pad">
      <Eyebrow>Last 14 days, by agent</Eyebrow>
      {total === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nothing used in the last 14 days.</p> : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full" role="img" aria-label={`Tokens per day for the last 14 days, stacked by agent. Busiest day: ${fmtTokens(max)} tokens.`}>
            <line x1={0} x2={W} y1={H - padB} y2={H - padB} stroke="hsl(var(--border))" />
            {bars.map((b, i) => {
              const x = padL + i * (bw + gap);
              let y = H - padB;
              return (
                <g key={b.day}>
                  <title>{`${LONG_DAY(b.day)}: ${b.tokens.toLocaleString()} tokens in ${b.runs} runs`}</title>
                  {b.byAgent.map((s) => {
                    const h = Math.max(1, (s.tokens / max) * plotH);
                    y -= h;
                    return <rect key={s.agentId} x={x} y={y} width={bw} height={h} rx={2} fill={colorOf(byId.get(s.agentId), idx.get(s.agentId) ?? 0)} />;
                  })}
                  <text x={x + bw / 2} y={H - 7} textAnchor="middle" fontSize={9.5} fill="hsl(var(--muted-foreground))">{i % 2 === bars.length % 2 ? SHORT_DAY(b.day) : ''}</text>
                </g>
              );
            })}
          </svg>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
            {used.map((id) => <li key={id} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: colorOf(byId.get(id), idx.get(id) ?? 0) }} aria-hidden />{first(byId.get(id))}</li>)}
          </ul>
          <table className="sr-only">
            <caption>Tokens per day</caption>
            <thead><tr><th scope="col">Day</th><th scope="col">Tokens</th><th scope="col">Runs</th></tr></thead>
            <tbody>{bars.map((b) => <tr key={b.day}><th scope="row">{b.day}</th><td>{b.tokens}</td><td>{b.runs}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </HqCard>
  );
}

function Weeks({ rows }: { rows: UsageRow[] }) {
  const weeks = useMemo(() => weeklySeries(rows, today(), 4), [rows]);
  const max = Math.max(1, ...weeks.map((w) => w.totals.tokens));
  return (
    <HqCard flat className="hq-pad">
      <Eyebrow>Week by week</Eyebrow>
      <ul className="mt-3 space-y-3">
        {weeks.map((w) => (
          <li key={w.start}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">{w.partial ? 'This week' : `${LONG_DAY(w.start)} to ${LONG_DAY(w.end)}`}{w.partial ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(so far)</span> : null}</span>
              <span className="hq-num text-xs text-muted-foreground">{fmtTokens(w.totals.tokens)} tokens · {w.totals.runs} runs · {costWords(w.totals)}{w.change !== null ? ` · ${fmtChange(w.change)} vs the week before${w.partial ? ' (full)' : ''}` : ''}</span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${fmtTokens(w.totals.tokens)} tokens`}><div className="h-full rounded-full bg-[hsl(var(--hq-signal))]" style={{ width: `${(w.totals.tokens / max) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </HqCard>
  );
}

function WasteCard({ rows, data, day }: { rows: UsageRow[]; data: HqData; day: string }) {
  const found = useMemo(() => wasteCheck(rows, day, data.agents.map((a) => a.id)), [rows, day, data.agents]);
  return (
    <HqCard flat className="hq-pad">
      <Eyebrow>Waste check</Eyebrow>
      <p className="mt-0.5 text-sm text-muted-foreground">Reads the last 7 days of usage and points at where tokens may be going to waste. It only suggests; nothing is changed.</p>
      {found.length === 0 ? <p className="mt-3 text-sm font-semibold text-[hsl(var(--hq-ok))]">Nothing stands out this week.</p> : (
        <ul className="mt-3 space-y-2">
          {found.map((f) => {
            const a = data.byId.get(f.agentId);
            return (
              <li key={f.kind + f.agentId} className="flex items-start gap-3 rounded-xl bg-muted/50 p-3">
                {a ? <Face agent={a} size={28} /> : null}
                <p className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]"><span className="font-bold">{a?.name.split(' ')[0] ?? 'Someone'}.</span> {f.text}</p>
                <Chip tone={f.severity === 'high' ? 'risk' : f.severity === 'medium' ? 'warn' : 'neutral'}>{f.severity}</Chip>
              </li>
            );
          })}
        </ul>
      )}
    </HqCard>
  );
}

function UsageBody({ data }: { data: HqData }) {
  const { rows, isLoading, error, refetch } = useUsage();
  const t = today();
  const p = useMemo(() => periodTotals(rows, t), [rows, t]);
  if (isLoading || data.loading) return <LoadingRows rows={3} label="Loading token usage" />;
  if (error) return <ErrorState message={`${error.message}. If this is new, the usage database update may not be applied yet.`} onRetry={() => void refetch()} />;
  if (rows.length === 0) return <EmptyState title="No usage recorded yet" icon={Coins}>The numbers appear after the next agent run, once the daemon is restarted on the new version. Each finished run reports the tokens it used.</EmptyState>;
  const known = hasCost(rows);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Today" t={p.today} />
        <Stat label="This week" t={p.week} hint={`since ${LONG_DAY(weekStart(t))}`} />
        <Stat label="This month" t={p.month} />
      </div>
      <WasteCard rows={rows} data={data} day={t} />
      <CostCard rows={rows} data={data} day={t} />
      <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        Tokens are what each run read fresh (in) and wrote (out); cached tokens are counted apart because they are large and cheap.{' '}
        {known ? 'Cost shown is the API-equivalent estimate: you pay through your Claude plan, not per token.' : 'No cost was reported for these runs, so none is shown. On a Claude plan login you pay through the plan, not per token.'}
      </p>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="min-w-0 space-y-5"><AgentTable rows={rows} byId={data.byId} showCost={known} /><Weeks rows={rows} /></div>
        <div className="min-w-0"><DailyChart rows={rows} agents={data.agents} /></div>
      </div>
    </div>
  );
}

/** The Usage screen: the daily limit first (it is what the owner acts on), then what was used. */
export function UsageView({ data }: { data: HqData }) {
  return <div className="space-y-5"><ClaudeAccountsCard /><LimitsCard data={data} /><UsageBody data={data} /></div>;
}
