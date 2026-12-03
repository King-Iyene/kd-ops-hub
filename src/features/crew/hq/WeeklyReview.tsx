// MEMORY → Weekly review: the week in numbers and a clean-up you can apply in one press. Retiring keeps the note, it is just no longer read.
import { useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useRetireNote } from '../useCrew';
import { autoChanges } from './autoLog';
import { useAccessRequests, useAllActiveNotes, useAutoApplied, useLatestRuns, useWeeklyNotes } from './hooks';
import { safeCleanup, weekNumbers } from './weeklyReview';
import { Btn, EmptyState, ErrorState, Eyebrow, HqCard, LoadingRows } from './ui';

function Stat({ label, value }: { label: string; value: number | string }) {
  return <div className="rounded-xl bg-muted/50 p-3"><p className="hq-num text-xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div>;
}

export function WeeklyReview() {
  const runs = useLatestRuns();
  const learned = useWeeklyNotes();
  const auto = useAutoApplied();
  const access = useAccessRequests();
  const notes = useAllActiveNotes(true);
  const retire = useRetireNote();
  const { toast } = useToast();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Set<string>>(new Set());
  const clean = useMemo(() => safeCleanup(notes.data ?? []), [notes.data]);
  const ids = clean.ids.filter((i) => !done.has(i));
  const nums = useMemo(() => weekNumbers({ runs: runs.data ?? [], learned: learned.data ?? [], autoChanges: autoChanges(auto.data), openAccess: (access.data ?? []).filter((r) => r.status === 'open').length }, Date.now()), [runs.data, learned.data, auto.data, access.data]);
  if (notes.isLoading || runs.isLoading) return <LoadingRows rows={3} label="Preparing the weekly review" />;
  if (notes.error) return <ErrorState message={notes.error.message} onRetry={() => void notes.refetch()} />;
  const applyAll = async () => {
    setBusy(true);
    let failed = 0;
    for (const id of ids) {
      try { await retire.mutateAsync(id); setDone((d) => new Set(d).add(id)); } catch { failed += 1; }
    }
    setBusy(false); setSure(false);
    toast(failed ? { title: `${failed} note${failed === 1 ? '' : 's'} could not be retired`, description: 'The rest were done. Try again for the others.', variant: 'destructive' } : { title: 'Clean-up applied', description: 'The notes were retired, not deleted.' });
  };
  return (
    <div className="space-y-4">
      <HqCard flat className="hq-pad">
        <Eyebrow>The week in numbers</Eyebrow>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="runs" value={nums.runs} /><Stat label="worked" value={nums.okRuns} /><Stat label="failed" value={nums.failedRuns} />
          <Stat label="things learned" value={nums.learned} /><Stat label="changed on their own" value={nums.autoChanges} /><Stat label="access asks open" value={nums.openAccess} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Runs are counted from the most recent 120.</p>
      </HqCard>
      <HqCard flat className="hq-pad">
        <Eyebrow>Clean-up</Eyebrow>
        {ids.length === 0 ? <div className="mt-2"><EmptyState compact title="Nothing to tidy">No repeated or old notes right now. Contradictions and promises are in Notes check, because they need your choice.</EmptyState></div> : (
          <div className="mt-2 space-y-3">
            <p className="text-sm text-muted-foreground">{ids.length} note{ids.length === 1 ? ' is a repeat or an old fact' : 's are repeats or old facts'}. One press retires them all (kept, but no longer read). Contradictions and promises are left for you in Notes check.</p>
            {sure ? (
              <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">Retire {ids.length}?</span><Btn tone="go" disabled={busy} onClick={() => void applyAll()}>{busy ? 'Working…' : 'Yes, retire them'}</Btn><Btn tone="ghost" disabled={busy} onClick={() => setSure(false)}>Cancel</Btn></div>
            ) : <Btn tone="soft" onClick={() => setSure(true)}>Apply the whole clean-up</Btn>}
          </div>
        )}
      </HqCard>
    </div>
  );
}
