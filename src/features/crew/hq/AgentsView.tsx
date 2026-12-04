// AGENTS: the team as cards, with who reports to whom drawn as a small tree, and a search. A card opens the profile drawer.
import { useMemo, useState } from 'react';
import { MessageSquare, Search } from 'lucide-react';
import type { CrewAgent } from '../crewDb';
import { ago } from '../helpers';
import { buildOrgTree, type OrgNode } from '../orgChart';
import { useLatestRuns, useWakeQueue } from './hooks';
import { agentLoads } from './agentLoad';
import { usePausedIds } from './pause';
import { HiringGaps } from './HiringGaps';
import { VoicesCard } from './VoicesCard';
import { AgentRunsLine } from './AgentLimits';
import { UsageChip, UsageStrip, UsageView } from './UsageView';
import { cn } from '@/lib/utils';
import { useDensity } from './store';
import { Btn, Chip, DensityToggle, EmptyState, Eyebrow, Face, HqCard, LoadingRows, StatusLine } from './ui';
import type { HqData } from './useHq';

/** One person in the reporting chart: a row that can never push its container wider (min-w-0 all the way down, text truncates). */
function OrgRow({ node, onOpen, paused, compact }: { node: OrgNode; onOpen: (a: CrewAgent) => void; paused: ReadonlySet<string>; compact?: boolean }) {
  return (
    <button type="button" onClick={() => onOpen(node.agent)} className="hq-focus hq-org-row" data-compact={compact ? 'true' : undefined} aria-label={`${node.agent.name}, ${node.agent.title}. Open profile`}>
      <Face agent={node.agent} size={compact ? 24 : 32} paused={paused.has(node.agent.id)} />
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{node.agent.name.split(' ')[0]}</span><span className="block truncate text-xs text-muted-foreground">{node.agent.title}</span></span>
    </button>
  );
}

/** A branch: the person, then whoever reports to them, as indented rows. Depth is shown by one thin rail, never by width. */
function OrgBranch({ node, onOpen, paused }: { node: OrgNode; onOpen: (a: CrewAgent) => void; paused: ReadonlySet<string> }) {
  return (
    <div className="hq-org-card min-w-0">
      <OrgRow node={node} onOpen={onOpen} paused={paused} />
      {node.reports.length ? (
        <ul className="hq-org-rail">
          {node.reports.map((r) => <li key={r.agent.id} className="min-w-0"><OrgRow node={r} onOpen={onOpen} paused={paused} compact /></li>)}
        </ul>
      ) : null}
    </div>
  );
}

function OrgChart({ tree, onOpen, paused }: { tree: OrgNode[]; onOpen: (a: CrewAgent) => void; paused: ReadonlySet<string> }) {
  return (
    <div className="space-y-3" aria-label="Who reports to whom">
      <p className="hq-org-owner">You, the owner</p>
      {tree.map((root) => (
        <div key={root.agent.id} className="space-y-3 min-w-0">
          <div className="hq-org-card hq-org-lead"><OrgRow node={{ agent: root.agent, reports: [] }} onOpen={onOpen} paused={paused} /></div>
          {root.reports.length ? <div className="hq-org-grid">{root.reports.map((r) => <OrgBranch key={r.agent.id} node={r} onOpen={onOpen} paused={paused} />)}</div> : null}
        </div>
      ))}
    </div>
  );
}

export type AgentsSub = 'team' | 'usage';
const SUBS: { key: AgentsSub; label: string }[] = [{ key: 'team', label: 'Team' }, { key: 'usage', label: 'Token usage' }];

export function AgentsView({ data, onOpen, sub, onSub }: { data: HqData; onOpen: (a: CrewAgent, tab?: 'messages') => void; sub: AgentsSub; onSub: (s: AgentsSub) => void }) {
  const paused = usePausedIds();
  const runs = useLatestRuns();
  const wakes = useWakeQueue();
  const lastSaid = useMemo(() => { const m = new Map<string, string>(); for (const r of runs.data ?? []) if (!m.has(r.agent_id) && r.summary?.trim()) m.set(r.agent_id, r.summary.trim()); return m; }, [runs.data]);
  const loads = useMemo(() => agentLoads(wakes.data, Date.now()), [wakes.data]);
  const [q, setQ] = useState('');
  const { density, setDensity } = useDensity();
  const compact = density === 'compact';
  const tree = useMemo(() => buildOrgTree(data.agents), [data.agents]);
  const needle = q.trim().toLowerCase();
  const shown = data.agents.filter((a) => !needle || [a.name, a.title, a.department, a.role, a.activity].some((x) => (x ?? '').toLowerCase().includes(needle)));
  // the team in wings (one per department), the leaders' wing first, busiest people first inside each
  const wings = useMemo(() => {
    const by = new Map<string, CrewAgent[]>();
    for (const a of shown) { const k = a.department || 'Team'; by.set(k, [...(by.get(k) ?? []), a]); }
    const rank = (st: string) => (st === 'waiting_approval' ? 0 : st === 'working' || st === 'thinking' ? 1 : st === 'meeting' ? 2 : st === 'idle' ? 3 : 4);
    return [...by.entries()].map(([name, list]) => ({ name, list: [...list].sort((x, y) => rank(x.status) - rank(y.status) || x.name.localeCompare(y.name)), busy: list.filter((x) => x.status === 'working' || x.status === 'thinking').length }))
      .sort((x, y) => (x.name === 'Executive' ? -1 : y.name === 'Executive' ? 1 : x.name.localeCompare(y.name)));
  }, [shown]);
  if (data.loading) return <LoadingRows rows={3} label="Loading the team" />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="The team">
          {SUBS.map((s) => <button key={s.key} type="button" role="tab" aria-selected={sub === s.key} onClick={() => onSub(s.key)} className={cn('hq-focus rounded-lg px-3 py-1.5 text-sm font-bold transition', sub === s.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>{s.label}</button>)}
        </div>
        <UsageStrip onOpen={sub === 'usage' ? undefined : () => onSub('usage')} />
      </div>
      {sub === 'usage' ? <UsageView data={data} /> : (
      <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the team" placeholder="Search a name, or a job like payroll, tax, hiring…" className="hq-focus h-10 w-full rounded-full border border-input bg-background pl-10 pr-4 text-sm" />
          </div>
          <DensityToggle value={density} onChange={setDensity} />
        </div>
        {shown.length === 0 ? <EmptyState title="No one matches" action={<Btn tone="soft" onClick={() => setQ('')}>Clear the search</Btn>} /> : wings.map((w) => (
          <section key={w.name} className="space-y-3" aria-label={`${w.name} wing`}>
            <header className="hq-wing-head">
              <h2 className="hq-wing-name">{w.name}</h2>
              <span className="hq-meta">{w.list.length} {w.list.length === 1 ? 'person' : 'people'}{w.busy ? ` · ${w.busy} working` : ''}</span>
              <span className="hq-wing-rule" aria-hidden />
            </header>
            <ul className={cn('grid gap-3 sm:grid-cols-2', compact ? '2xl:grid-cols-4' : '2xl:grid-cols-3')}>
              {w.list.map((a) => {
                const isPaused = paused.has(a.id);
                const boss = data.byId.get(a.reports_to ?? '');
                const leads = data.agents.filter((x) => x.reports_to === a.id);
                const last = runs.byAgent.get(a.id) ?? a.last_seen_at;
                const load = loads.get(a.id);
                return (
                  <li key={a.id} className="min-w-0">
                    <HqCard interactive risk="none" data-status={isPaused ? 'paused' : a.status} className={`hq-presence hq-person flex h-full flex-col gap-3 hq-pad ${isPaused ? 'opacity-80' : ''}`}>
                      <button type="button" onClick={() => onOpen(a)} className="hq-focus flex min-w-0 items-center gap-3.5 rounded-2xl text-left" aria-label={`Open ${a.name}'s profile`}>
                        <Face agent={a} size={compact ? 44 : 60} paused={isPaused} />
                        <span className="min-w-0 flex-1"><span className="hq-person-name block truncate">{a.name}</span><span className="block truncate text-xs text-muted-foreground">{a.title}</span><span className="mt-1 block"><StatusLine agent={a} paused={isPaused} /></span></span>
                      </button>
                      {!compact ? <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>Reports to</span>{boss ? <Chip>{boss.name.split(' ')[0]}</Chip> : <Chip tone="signal">You</Chip>}
                        {leads.length ? <><span>· Leads</span>{leads.slice(0, 3).map((l) => <Chip key={l.id}>{l.name.split(' ')[0]}</Chip>)}{leads.length > 3 ? <span>+{leads.length - 3}</span> : null}</> : null}
                      </p> : null}
                      {lastSaid.get(a.id) ? <p className="line-clamp-2 text-xs text-muted-foreground" title={lastSaid.get(a.id)}>Last report: {lastSaid.get(a.id)}</p> : null}
                      {load ? <p className="flex flex-wrap items-center gap-1.5"><Chip tone={load.stuck ? 'risk' : 'neutral'}>{load.queued} waiting</Chip>{load.stuck ? <Chip tone="risk">Waiting {load.oldestMinutes} min: looks stuck</Chip> : null}</p> : null}
                      {!compact ? <p><UsageChip agentId={a.id} /></p> : null}
                      {!compact ? <AgentRunsLine agentId={a.id} /> : null}
                      <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>{last ? `Last run ${ago(last)}` : 'No runs yet'}</span>
                        <Btn tone="soft" className="min-h-8 px-3 py-1" onClick={() => onOpen(a, 'messages')}><MessageSquare className="h-3.5 w-3.5" />Message</Btn>
                      </div>
                      {isPaused ? <p className="text-xs font-semibold text-[hsl(var(--hq-warn))]">Paused: will read messages when resumed</p> : null}
                    </HqCard>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <HiringGaps data={data} />
        <VoicesCard agents={data.agents} />
        <details className="hq-fold"><summary>Who reports to whom</summary><div className="mt-3"><OrgChart tree={tree} onOpen={onOpen} paused={paused} /></div></details>
      </div>
      </>
      )}
    </div>
  );
}
