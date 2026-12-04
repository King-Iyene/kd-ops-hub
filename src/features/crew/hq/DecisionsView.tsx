// DECISIONS: one decision at a time, large, with single-key shortcuts; or a compact list. Questions, proposals and challenged orders share the stack.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ClampedText } from '../components/ClampedText';
import { ChevronLeft, ChevronRight, History, Keyboard, List, Layers } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { ApprovalsTab } from '../components/ApprovalsTab';
import { MistakeFlagsPanel } from '../components/MistakeFlagsPanel';
import { ago } from '../helpers';
import type { CrewAgent, CrewProposal } from '../crewDb';
import { useHqActions } from './actions';
import { DecisionCard, DecisionRow } from './DecisionCard';
import { useHotkeys } from './hotkeys';
import { rankNeeds } from './insights';
import { AsksPanel } from './AsksPanel';
import { isBulkSafe, questionLabel, resolveSelection, stepIndex, type DecisionItem, type Navigate } from './logic';
import { PickupChip, SentReceipts } from './Receipts';
import { WithAgentGroup } from './WithAgentGroup';
import { RetiredGroup } from './RetiredGroup';
import { useHqData } from './useHq';
import { usePausedIds } from './pause';
import { useDensity } from './store';
import { Btn, Chip, DensityToggle, EmptyState, ErrorState, Face, Kbd, LoadingRows } from './ui';

const SHORTCUTS: [string, string][] = [
  ['J', 'Next decision'], ['K', 'Previous decision'], ['A', 'Approve (high risk and deletes ask you to press it twice)'], ['R', 'Reject, with a reason; or "Not needed" on a question'],
  ['C', 'Challenge the agent; or write your answer to a question'], ['S', 'Snooze, then 1 for an hour or 2 for tomorrow 8am'], ['L', 'Switch between stack and list'], ['?', 'This help'], ['Esc', 'Close a box'],
];

function Help({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Keyboard shortcuts</DialogTitle><DialogDescription>Single keys work when you are not typing in a box.</DialogDescription></DialogHeader>
        <dl className="space-y-2">{SHORTCUTS.map(([k, d]) => <div key={k} className="flex items-start gap-3"><dt className="w-10 shrink-0"><Kbd>{k}</Kbd></dt><dd className="text-sm">{d}</dd></div>)}</dl>
      </DialogContent>
    </Dialog>
  );
}

export function DecisionsView({ focusId, initialSub, onNavigate }: { focusId?: string | null; initialSub?: 'now' | 'history'; onNavigate?: Navigate }) {
  const { density, setDensity } = useDensity();
  const [includeSnoozed, setIncludeSnoozed] = useState(false);
  const data = useHqData(includeSnoozed);
  const actions = useHqActions(data.agents);
  const paused = usePausedIds();
  const [mode, setMode] = useState<'stack' | 'list'>('stack');
  const [sub, setSub] = useState<'now' | 'history'>(initialSub ?? 'now');
  const [helpOpen, setHelpOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(focusId ?? null);
  const lastIndex = useRef(0);

  useEffect(() => { if (focusId) { setSelected(focusId); setMode('stack'); setSub('now'); } }, [focusId]);

  const ids = useMemo(() => data.items.map((i) => i.id), [data.items]);
  // why each decision is where it is (age, money, risk, an agent blocked): plain rules, shown as a chip
  const reasons = useMemo(() => {
    const now = Date.now();
    const text = (i: DecisionItem) => (i.kind === 'proposal' ? i.proposal.summary : i.kind === 'question' ? i.message.body : i.order.text);
    return new Map(rankNeeds(data.items.map((i) => ({ id: i.id, at: i.at, text: text(i), risk: i.kind === 'proposal' ? (i.proposal.risk as 'low' | 'medium' | 'high') : undefined, blocksAgent: i.kind !== 'proposal' })), now).map((r) => [r.id, r.reason] as const));
  }, [data.items]);
  const sel = resolveSelection(ids, selected, lastIndex.current);
  useEffect(() => { if (sel.index >= 0) lastIndex.current = sel.index; }, [sel.index]);
  useEffect(() => { if (sel.id !== selected) setSelected(sel.id); }, [sel.id, selected]);

  const go = (dir: 1 | -1) => { const i = stepIndex(sel.index, dir, ids.length); if (i >= 0) setSelected(ids[i]); };
  const live = sub === 'now' && !helpOpen;
  useHotkeys({ j: () => go(1), k: () => go(-1), l: () => setMode((m) => (m === 'stack' ? 'list' : 'stack')), '?': () => setHelpOpen(true) }, live);

  const item = sel.index >= 0 ? data.items[sel.index] : undefined;
  // when the card in front is decided (it leaves the stack), show it sliding away while the next one is already in place
  const [ghost, setGhost] = useState<DecisionItem | null>(null);
  const prevItem = useRef<DecisionItem | undefined>(undefined);
  useEffect(() => {
    const prev = prevItem.current;
    prevItem.current = item;
    if (prev && prev.id !== item?.id && !ids.includes(prev.id)) {
      setGhost(prev);
      const t = window.setTimeout(() => setGhost(null), 200);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);
  const total = data.items.length;
  const handledQuestions = data.closedQuestions.slice(0, 6);

  return (
    <div className="space-y-5">
      {sub === 'now' ? <MistakeFlagsPanel /> : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="Decisions">
          {([['now', 'Waiting for you'], ['history', 'History']] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={sub === k} onClick={() => setSub(k)} className={cn('hq-focus inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold transition', sub === k ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {k === 'history' ? <History className="h-4 w-4" aria-hidden /> : null}{label}{k === 'now' && total ? <span className="hq-num rounded-full bg-[hsl(var(--hq-signal)/0.14)] px-1.5 text-xs text-[hsl(var(--hq-signal-ink))]">{total}</span> : null}
            </button>
          ))}
        </div>
        {sub === 'now' && mode === 'stack' && total > 0 ? (
          <div className="flex min-w-[11rem] flex-1 items-center gap-1">
            <Btn tone="ghost" className="min-h-8 px-2" onClick={() => go(-1)} aria-label="Previous decision" disabled={total < 2}><ChevronLeft className="h-4 w-4" /></Btn>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs"><span className="hq-num font-bold" aria-live="polite">Decision {sel.index + 1} of {total}</span><span className="hidden text-muted-foreground sm:inline">{data.snoozedCount ? `${data.snoozedCount} snoozed` : ''}</span></div>
              <div role="progressbar" aria-valuemin={1} aria-valuenow={sel.index + 1} aria-valuemax={total} aria-label="Position in the stack" className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[hsl(var(--hq-signal))] transition-[width] duration-200" style={{ width: `${((sel.index + 1) / total) * 100}%` }} /></div>
            </div>
            <Btn tone="ghost" className="min-h-8 px-2" onClick={() => go(1)} aria-label="Next decision" disabled={total < 2}><ChevronRight className="h-4 w-4" /></Btn>
          </div>
        ) : <span className="flex-1" />}
        {sub === 'now' ? (
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-muted p-1" role="group" aria-label="Layout">
              <button type="button" aria-pressed={mode === 'stack'} onClick={() => setMode('stack')} className={cn('hq-focus inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-bold', mode === 'stack' ? 'bg-card shadow-sm' : 'text-muted-foreground')}><Layers className="h-4 w-4" aria-hidden /><span className="hidden lg:inline">Stack</span></button>
              <button type="button" aria-pressed={mode === 'list'} onClick={() => setMode('list')} className={cn('hq-focus inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-bold', mode === 'list' ? 'bg-card shadow-sm' : 'text-muted-foreground')}><List className="h-4 w-4" aria-hidden /><span className="hidden lg:inline">List</span></button>
            </div>
            {mode === 'list' ? <DensityToggle value={density} onChange={setDensity} /> : null}
            <Btn tone="ghost" onClick={() => setHelpOpen(true)} aria-label="Keyboard shortcuts"><Keyboard className="h-4 w-4" /><span className="sr-only">Shortcuts</span></Btn>
          </div>
        ) : null}
      </div>

      {sub === 'history' ? <ApprovalsTab groups={['history', 'carry_out']} /> : (
        <>
          {data.error ? <ErrorState message={data.error} /> : null}
          {data.loading ? <LoadingRows label="Loading decisions" /> : null}
          {!data.loading && !data.error && total === 0 ? (
            <EmptyState title="Nothing waiting for you" action={onNavigate ? <Btn tone="soft" onClick={() => onNavigate('work')}>See what the team is doing</Btn> : undefined}>{data.snoozedCount ? `${data.snoozedCount} snoozed.` : 'New decisions land here, most urgent first.'}</EmptyState>
          ) : null}

          {total > 0 && mode === 'stack' && item ? (
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
              <div className="min-w-0 space-y-3">
                <div className="relative">
                  {ghost ? <div className="hq-exit" aria-hidden="true"><DecisionCard key={'ghost-' + ghost.id} item={ghost} byId={data.byId} actions={actions} paused={paused} stateOf={data.stateOf} challengeOf={data.challengeOf} /></div> : null}
                  <DecisionCard key={item.id} item={item} byId={data.byId} actions={actions} paused={paused} stateOf={data.stateOf} challengeOf={data.challengeOf} hotkeys={live} />
                </div>
                {total > 1 ? <p className="text-center text-xs text-muted-foreground xl:hidden">Up next: {nextTitle(data.items[stepIndex(sel.index, 1, total)])}</p> : null}
              </div>
              <QueuePanel reasons={reasons} items={data.items} byId={data.byId} selectedId={sel.id} onSelect={setSelected} onApproveMany={(ps) => ps.forEach((p) => actions.approve(p))} busy={actions.deciding} />
            </div>
          ) : null}

          {total > 0 && mode === 'list' ? (
            <ul className="space-y-2" aria-label="Decisions waiting">
              {data.items.map((i) => <li key={i.id}><DecisionRow reason={reasons.get(i.id)} item={i} byId={data.byId} compact={density === 'compact'} selected={i.id === sel.id} onSelect={() => { setSelected(i.id); setMode('stack'); }} /></li>)}
            </ul>
          ) : null}

          {total > 0 ? <AsksPanel items={data.items} byId={data.byId} onNavigate={onNavigate} /> : null}

          <SentReceipts byId={data.byId} paused={paused} />

          <WithAgentGroup data={data} actions={actions} paused={paused} />

          <div className="flex flex-wrap items-center gap-3">
            {data.snoozedCount > 0 || includeSnoozed ? <button type="button" onClick={() => setIncludeSnoozed(!includeSnoozed)} className="hq-focus rounded text-xs font-semibold text-[hsl(var(--hq-signal-ink))] hover:underline">{includeSnoozed ? 'Hide' : 'Show'} the {data.snoozedCount || ''} you snoozed</button> : null}
          </div>

          <RetiredGroup data={data} actions={actions} />

          {handledQuestions.length ? (
            <details className="rounded-2xl border border-border bg-card p-4">
              <summary className="cursor-pointer text-sm font-bold">Questions you have dealt with ({data.closedQuestions.length})</summary>
              <ul className="mt-3 space-y-3">
                {handledQuestions.map(({ message: m, state }) => {
                  const a = m.from_agent ? data.byId.get(m.from_agent) : undefined;
                  return (
                    <li key={m.id} className="flex items-start gap-3">
                      {a ? <Face agent={a} size={28} paused={paused.has(a.id)} /> : null}
                      <div className="min-w-0 flex-1">
                        <ClampedText text={m.body} lines={3} textClassName="text-sm" />
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Chip tone={state.state === 'answered' ? 'ok' : 'neutral'}>{questionLabel(state, ago)}</Chip>{a && state.state === 'answered' ? <PickupChip agent={a} sentAt={state.at} paused={paused.has(a.id)} /> : null}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : null}
        </>
      )}
      <Help open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

const riskOf = (i: DecisionItem): 'high' | 'medium' | 'low' | 'ask' => (i.kind === 'proposal' ? (i.proposal.risk === 'high' ? 'high' : i.proposal.risk === 'medium' ? 'medium' : 'low') : i.kind === 'order' ? 'high' : 'ask');

/** The whole stack at a glance, beside the card in front: how many wait, how urgent, how old, and a row for each one to jump to. */
function QueuePanel({ reasons, items, byId, selectedId, onSelect, onApproveMany, busy }: { reasons: Map<string, string>; items: DecisionItem[]; byId: Map<string, CrewAgent>; selectedId: string | null; onSelect: (id: string) => void; onApproveMany: (p: CrewProposal[]) => void; busy: boolean }) {
  const [sure, setSure] = useState(false);
  const safe = items.filter(isBulkSafe);
  const count = (r: ReturnType<typeof riskOf>) => items.filter((i) => riskOf(i) === r).length;
  const oldest = items.reduce((m, i) => (i.at < m ? i.at : m), items[0]?.at ?? '');
  const tiles: { label: string; n: number; tone: 'risk' | 'warn' | 'ok' | 'signal' }[] = [
    { label: 'High risk', n: count('high'), tone: 'risk' }, { label: 'Medium', n: count('medium'), tone: 'warn' }, { label: 'Low risk', n: count('low'), tone: 'ok' }, { label: 'Questions', n: count('ask'), tone: 'signal' },
  ];
  return (
    <aside aria-label="Everything waiting for you" className="space-y-3 xl:sticky xl:top-[4.5rem]">
      <div className="grid grid-cols-4 gap-1.5 xl:grid-cols-2">
        {tiles.map((t) => (
          <div key={t.label} className="hq-strip-item rounded-xl border border-border bg-card px-3 py-2" data-tone={t.n ? t.tone : 'neutral'}>
            <p className="hq-num text-xl font-bold leading-none">{t.n}</p><p className="mt-1 text-[11px] font-semibold text-muted-foreground">{t.label}</p>
          </div>
        ))}
      </div>
      <p className="px-1 text-xs text-muted-foreground">Oldest has waited <span className="font-bold text-foreground">{ago(oldest)}</span></p>
      {safe.length >= 2 ? (
        <div className="rounded-xl border border-[hsl(var(--hq-ok)/0.35)] bg-[hsl(var(--hq-ok)/0.07)] p-2.5">
          {sure ? (
            <>
              <p className="text-xs font-semibold">Approve these {safe.length} low-risk decisions? Nothing in them deletes anything.</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">{safe.slice(0, 5).map((i) => <li key={i.id} className="line-clamp-1">{i.proposal.summary}</li>)}</ul>
              <div className="mt-2 flex gap-2"><Btn tone="go" className="min-h-8 px-3 py-1" disabled={busy} onClick={() => { onApproveMany(safe.map((i) => i.proposal)); setSure(false); }}>Yes, approve all {safe.length}</Btn><Btn className="min-h-8 px-3 py-1" onClick={() => setSure(false)}>Cancel</Btn></div>
            </>
          ) : <button type="button" onClick={() => setSure(true)} className="hq-focus w-full rounded text-left text-xs font-bold text-[hsl(var(--hq-ok))]">Approve all {safe.length} low-risk decisions at once</button>}
        </div>
      ) : null}
      <ul className="max-h-[28rem] space-y-1.5 overflow-y-auto pr-1" aria-label="Decision queue">
        {items.map((i) => <li key={i.id}><DecisionRow reason={reasons.get(i.id)} item={i} byId={byId} compact selected={i.id === selectedId} onSelect={() => onSelect(i.id)} /></li>)}
      </ul>
    </aside>
  );
}

function nextTitle(i: ReturnType<typeof useHqData>['items'][number] | undefined): string {
  if (!i) return '';
  const t = i.kind === 'proposal' ? i.proposal.summary : i.kind === 'question' ? i.message.body : i.order.text;
  return t.length > 90 ? t.slice(0, 90) + '…' : t;
}
