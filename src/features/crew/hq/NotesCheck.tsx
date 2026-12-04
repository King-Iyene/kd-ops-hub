// MEMORY → Notes check: notes that repeat, contradict, went stale, or are promises nobody cleared. It suggests; you press Retire.
import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ago } from '../helpers';
import { useRetireNote } from '../useCrew';
import { useAllActiveNotes } from './hooks';
import { notesBudget } from './insights';
import { checkNotes, type IssueType, type NoteIssue } from './notesCheck';
import { Btn, Chip, EmptyState, ErrorState, Eyebrow, Face, HqCard, LoadingRows, Prose } from './ui';
import type { HqData } from './useHq';

const LABEL: Record<IssueType, string> = { contradiction: 'May contradict', duplicate: 'Repeats', open_item: 'Promise not cleared', stale: 'Old fact' };
const TONE: Record<IssueType, 'risk' | 'warn' | 'signal' | 'neutral'> = { contradiction: 'risk', duplicate: 'warn', open_item: 'signal', stale: 'neutral' };

export function NotesCheck({ data }: { data: HqData }) {
  const notes = useAllActiveNotes(true);
  const retire = useRetireNote();
  const { toast } = useToast();
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState<IssueType | 'all'>('all');
  const issues = useMemo(() => checkNotes(notes.data ?? []).filter((i) => !i.notes.some((n) => gone.has(n.id))), [notes.data, gone]);
  // an agent whose notes are nearly full: which to let go of first (lessons before facts, lowest confidence, oldest)
  const budgets = useMemo(() => {
    const by = new Map<string, NonNullable<typeof notes.data>>();
    for (const n of notes.data ?? []) if (!gone.has(n.id)) (by.get(n.agent_id) ?? by.set(n.agent_id, []).get(n.agent_id)!).push(n);
    return [...by].map(([agentId, list]) => ({ agentId, b: notesBudget(list) })).filter((x) => x.b.level !== 'ok');
  }, [notes.data, gone]);
  if (notes.isLoading) return <LoadingRows rows={3} label="Checking the notes" />;
  if (notes.error) return <ErrorState message={notes.error.message} onRetry={() => void notes.refetch()} />;
  const counts = issues.reduce<Record<string, number>>((m, i) => { m[i.type] = (m[i.type] ?? 0) + 1; return m; }, {});
  const shown = issues.filter((i) => kind === 'all' || i.type === kind);
  const doRetire = (id: string) => retire.mutate(id, {
    onSuccess: () => setGone((g) => new Set(g).add(id)),
    onError: () => toast({ title: 'Could not retire the note', description: 'Try again in a moment.', variant: 'destructive' }),
  });
  return (
    <div className="space-y-4">
      {budgets.map(({ agentId, b }) => {
        const a = data.byId.get(agentId);
        return (
          <HqCard key={agentId} flat className="hq-pad" data-testid="notes-budget">
            <Eyebrow>{b.level === 'full' ? 'Notes full' : 'Notes nearly full'}</Eyebrow>
            <p className="mt-0.5 text-sm">{a?.name.split(' ')[0] ?? 'An agent'} has used <span className="hq-num font-bold">{b.pct}%</span> of the room for notes. Retire these first:</p>
            <ul className="mt-2 space-y-1.5">{b.retireFirst.map((n) => <li key={n.id} className="flex items-start gap-2 text-sm"><span className="line-clamp-2 min-w-0 flex-1">{n.body}</span><Btn className="min-h-8 px-3 py-1" disabled={retire.isPending} onClick={() => doRetire(n.id)}>Retire</Btn></li>)}</ul>
          </HqCard>
        );
      })}
      <HqCard flat className="hq-pad">
        <Eyebrow>Notes check</Eyebrow>
        <p className="mt-0.5 text-sm text-muted-foreground">Looks at what each agent has written down and points at notes that repeat, contradict each other, are old facts, or are promises (&ldquo;OPEN ITEM&rdquo;) nobody cleared. It only suggests: nothing is removed until you press Retire, and a retired note is kept, just no longer read.</p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Show only">
          {(['all', 'contradiction', 'duplicate', 'open_item', 'stale'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`hq-focus rounded-full border px-3 py-1 text-xs font-bold ${kind === k ? 'border-[hsl(var(--hq-signal))] bg-[hsl(var(--hq-signal)/0.12)]' : 'border-border text-muted-foreground hover:bg-muted'}`}>
              {k === 'all' ? 'All' : LABEL[k]} <span className="hq-num">{k === 'all' ? issues.length : counts[k] ?? 0}</span>
            </button>
          ))}
        </div>
      </HqCard>
      {shown.length === 0 ? <EmptyState title="The notes look clean">{notes.data?.length ?? 0} active notes were checked. Nothing repeats, contradicts or has gone stale.</EmptyState> : (
        <ul className="space-y-3">
          {shown.slice(0, 60).map((i: NoteIssue, idx) => {
            const a = data.byId.get(i.agentId);
            return (
              <li key={i.type + i.notes.map((n) => n.id).join('')} data-testid={`note-issue-${idx}`}>
                <HqCard flat className="hq-pad space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {a ? <Face agent={a} size={28} /> : null}
                    <span className="text-sm font-bold">{a?.name ?? 'Someone'}</span>
                    <Chip tone={TONE[i.type]}>{LABEL[i.type]}</Chip>
                    <span className="min-w-0 text-xs text-muted-foreground">{i.reason}</span>
                  </div>
                  <ul className={`grid gap-2 ${i.notes.length > 1 ? 'md:grid-cols-2' : ''}`}>
                    {i.notes.map((n) => (
                      <li key={n.id} className="min-w-0 rounded-xl bg-muted/50 p-3">
                        <Prose text={n.body} lines={4} />
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground"><span className="font-bold uppercase">{n.kind}</span> · {ago(n.created_at)}
                          <Btn tone={n.id === i.suggestRetire ? 'go' : 'ghost'} className="ml-auto min-h-8 px-2.5 py-1 text-xs" disabled={retire.isPending} onClick={() => doRetire(n.id)}>{n.id === i.suggestRetire ? 'Retire (suggested)' : 'Retire this one'}</Btn>
                        </p>
                      </li>
                    ))}
                  </ul>
                  <div className="flex justify-end"><Btn tone="soft" onClick={() => setGone((g) => new Set([...g, ...i.notes.map((n) => n.id)]))}><Check className="h-4 w-4" />Keep both, hide this</Btn></div>
                </HqCard>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length > 60 ? <p className="text-center text-xs text-muted-foreground">Showing the first 60 of {shown.length}. Retire some and the rest move up.</p> : null}
    </div>
  );
}
