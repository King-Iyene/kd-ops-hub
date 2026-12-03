// MEMORY: the company brain (what every agent reads first) and a digest of what the agents wrote down this week.
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { BrainTab } from '../components/BrainTab';
import type { CrewAgent } from '../crewDb';
import { ago } from '../helpers';
import { cn } from '@/lib/utils';
import { useWeeklyNotes } from './hooks';
import { weeklyDigest } from './logic';
import { NotesCheck } from './NotesCheck';
import { SheetsView } from './SheetsView';
import { WeeklyReview } from './WeeklyReview';
import { usePausedIds } from './pause';
import { EmptyState, ErrorState, Eyebrow, Face, HqCard, LoadingRows, Prose } from './ui';
import type { HqData } from './useHq';

export type MemorySub = 'week' | 'brain' | 'check' | 'sheets' | 'review';
const SUBS: { key: MemorySub; label: string }[] = [{ key: 'week', label: 'Learned this week' }, { key: 'brain', label: 'Company brain' }, { key: 'check', label: 'Notes check' }, { key: 'sheets', label: 'Data sheets' }, { key: 'review', label: 'Weekly review' }];

const KIND_HUE: Record<string, string> = { lesson: '217 84% 58%', rule: '152 58% 42%', fact: '262 70% 62%', preference: '36 92% 52%', mistake: '4 78% 56%' };
const hueOf = (k: string) => KIND_HUE[k] ?? '215 14% 55%';

const FINANCE_SLUGS = ['finance_head', 'controller', 'cfo'];

/** The owner's standing order to the finance team (understand the whole KDS finance base): how far each of them is, from what they have written down this week. */
function FinanceDive({ data, notes }: { data: HqData; notes: { agent_id: string; kind: string; body: string; created_at: string }[] }) {
  const team = FINANCE_SLUGS.map((s) => data.agents.find((a) => a.slug === s)).filter((a): a is CrewAgent => !!a);
  if (team.length === 0) return null;
  const rows = team.map((a) => {
    const mine = notes.filter((n) => n.agent_id === a.id);
    const facts = mine.filter((n) => n.kind === 'fact').length;
    const latest = [...mine].sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
    return { a, facts, lessons: mine.filter((n) => n.kind === 'lesson').length, latest };
  });
  const understood = rows.reduce((n, r) => n + r.facts, 0);
  return (
    <HqCard flat className="hq-pad">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div><Eyebrow>Finance deep dive</Eyebrow><p className="mt-0.5 text-sm text-muted-foreground">The finance team is going over the whole KDS finance base. Each fact they write down is one part of it understood.</p></div>
        <span className="hq-num text-2xl font-bold">{understood}<span className="ml-1 text-sm font-semibold text-muted-foreground">facts written this week</span></span>
      </div>
      <ul className="mt-3 grid gap-2 md:grid-cols-3">
        {rows.map(({ a, facts, lessons, latest }) => (
          <li key={a.id} className="min-w-0 rounded-xl bg-muted/50 p-3">
            <p className="flex items-center gap-2 text-sm font-bold"><Face agent={a} size={28} />{a.name.split(' ')[0]}<span className="ml-auto text-xs font-medium text-muted-foreground">{facts} fact{facts === 1 ? '' : 's'} · {lessons} lesson{lessons === 1 ? '' : 's'}</span></p>
            {latest ? <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">Latest: {latest.body}</p> : <p className="mt-2 text-xs text-muted-foreground">Nothing written down yet this week.</p>}
          </li>
        ))}
      </ul>
    </HqCard>
  );
}

function Digest({ data, onOpen }: { data: HqData; onOpen: (a: CrewAgent) => void }) {
  const notes = useWeeklyNotes();
  const paused = usePausedIds();
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const everything = useMemo(() => weeklyDigest(notes.data ?? [], Date.now()), [notes.data]);
  const total = everything.reduce((n, d) => n + d.notes.length, 0);
  const kinds = everything.reduce<Record<string, number>>((m, d) => { for (const [k, v] of Object.entries(d.byKind)) m[k] = (m[k] ?? 0) + v; return m; }, {});
  const needle = q.trim().toLowerCase();
  const filtered = useMemo(() => (notes.data ?? []).filter((n) => (kind === 'all' || n.kind === kind) && (!needle || n.body.toLowerCase().includes(needle))), [notes.data, kind, needle]);
  const digest = useMemo(() => weeklyDigest(filtered, Date.now()), [filtered]);
  const shown = digest.reduce((n, d) => n + d.notes.length, 0);
  if (notes.isLoading) return <LoadingRows rows={3} label="Loading what the agents learned" />;
  if (notes.error) return <ErrorState message={notes.error.message} onRetry={() => void notes.refetch()} />;
  if (total === 0) return <div className="space-y-4"><FinanceDive data={data} notes={[]} /><EmptyState title="Nothing written down this week">Lessons appear after a rejection, a challenge or a failure.</EmptyState></div>;
  return (
    <div className="space-y-4">
      <HqCard glow className="hq-pad">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0">
            <Eyebrow>This week</Eyebrow>
            <p className="mt-0.5 text-2xl font-bold tracking-tight"><span className="hq-num">{total}</span> <span className="text-base font-semibold text-muted-foreground">thing{total === 1 ? '' : 's'} learned by {everything.length} agent{everything.length === 1 ? '' : 's'}</span></p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Show only">
            {([['all', total], ...Object.entries(kinds)] as [string, number][]).map(([k, v]) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} style={{ ['--k' as string]: k === 'all' ? '215 14% 60%' : hueOf(k) }}
                className={cn('hq-focus inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition', kind === k ? 'border-[hsl(var(--k))] bg-[hsl(var(--k)/0.16)] text-foreground' : 'border-border text-muted-foreground hover:bg-muted')}>
                <span className="h-2 w-2 rounded-full bg-[hsl(var(--k))]" aria-hidden />{k === 'all' ? 'All' : k}<span className="hq-num">{v}</span>
              </button>
            ))}
          </div>
          <label className="ml-auto flex min-w-[12rem] flex-1 items-center gap-2 rounded-xl border border-input bg-background px-3 sm:max-w-xs">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden /><span className="sr-only">Search what they learned</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lessons and facts" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70" />
          </label>
        </div>
      </HqCard>
      <FinanceDive data={data} notes={notes.data ?? []} />
      {shown === 0 ? <EmptyState compact title="Nothing matches">Try another kind or a different word.</EmptyState> : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {digest.map((d) => {
            const a = data.byId.get(d.agentId);
            if (!a) return null;
            return (
              <li key={d.agentId} className="min-w-0">
                <HqCard flat className="hq-pad flex h-full flex-col">
                  <div className="flex items-center gap-3">
                    <Face agent={a} size={40} paused={paused.has(a.id)} />
                    <div className="min-w-0 flex-1"><p className="truncate font-bold">{a.name}</p><p className="truncate text-xs text-muted-foreground">{a.title}</p></div>
                    <span className="hq-num rounded-full bg-muted px-2 py-0.5 text-xs font-bold">{d.notes.length}</span>
                  </div>
                  <ul className="mt-3 flex-1 space-y-2">
                    {d.notes.slice(0, 4).map((n) => (
                      <li key={n.id} style={{ ['--k' as string]: hueOf(n.kind), boxShadow: 'inset 3px 0 0 hsl(var(--k))' }} className="rounded-xl bg-muted/50 p-2.5 pl-3.5">
                        <Prose text={n.body} lines={3} />
                        <p className="mt-1 text-[11px] text-muted-foreground"><span className="font-bold uppercase tracking-wide text-[hsl(var(--k))]">{n.kind}</span> · {ago(n.created_at)}</p>
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={() => onOpen(a)} className="hq-focus mt-3 self-start rounded text-xs font-bold text-[hsl(var(--hq-signal-ink))] hover:underline">{d.notes.length > 4 ? `See all ${d.notes.length} in ${a.name.split(' ')[0]}'s memory` : `Open ${a.name.split(' ')[0]}'s memory`}</button>
                </HqCard>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function MemoryView({ data, sub, onSub, onOpenAgent }: { data: HqData; sub: MemorySub; onSub: (s: MemorySub) => void; onOpenAgent: (a: CrewAgent) => void }) {
  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap rounded-xl bg-muted p-1" role="tablist" aria-label="Memory">
        {SUBS.map((s) => <button key={s.key} type="button" role="tab" aria-selected={sub === s.key} onClick={() => onSub(s.key)} className={cn('hq-focus rounded-lg px-3 py-1.5 text-sm font-bold transition', sub === s.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>{s.label}</button>)}
      </div>
      {sub === 'week' ? <Digest data={data} onOpen={onOpenAgent} /> : sub === 'check' ? <NotesCheck data={data} /> : sub === 'sheets' ? <SheetsView data={data} /> : sub === 'review' ? <WeeklyReview /> : <BrainTab />}
    </div>
  );
}
