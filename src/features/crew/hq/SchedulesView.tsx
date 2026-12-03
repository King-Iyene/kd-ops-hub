// WORK → Schedules: everything that runs by itself on a timer, in plain words, and whether its last run worked. Read only: nothing here changes a schedule.
import { ago } from '../helpers';
import { cronWords, scheduleHealth } from './dataSheets';
import { useSchedules } from './hooks';
import { Chip, EmptyState, ErrorState, HqCard, LoadingRows } from './ui';

const LABEL = { ok: 'Ran fine', failed: 'Last run failed', never: 'Never ran', off: 'Switched off' } as const;
const TONE = { ok: 'ok', failed: 'risk', never: 'warn', off: 'neutral' } as const;

export function SchedulesView() {
  const q = useSchedules(true);
  if (q.isLoading) return <LoadingRows rows={3} label="Loading the schedules" />;
  if (q.error) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const rows = q.data ?? [];
  if (!rows.length) return <EmptyState title="No schedules found">Nothing is set to run on a timer, or the scheduler cannot be read from here.</EmptyState>;
  return (
    <HqCard flat className="hq-pad">
      <p className="text-sm text-muted-foreground">Everything that runs on a timer. This is a list to look at: to change a time, ask for it to be changed in the code.</p>
      <ul className="mt-3 divide-y divide-border">
        {rows.map((r) => {
          const h = scheduleHealth(r);
          return (
            <li key={r.jobname} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <span className="min-w-0 flex-1 break-words font-semibold">{r.jobname.replace(/_/g, ' ')}</span>
              <span className="text-xs text-muted-foreground">{cronWords(r.schedule)}</span>
              <span className="text-xs text-muted-foreground">{r.last_run ? `Last ran ${ago(r.last_run)}` : 'No run yet'}</span>
              <Chip tone={TONE[h] as never}>{LABEL[h]}</Chip>
              {h === 'failed' && r.last_message ? <span className="w-full break-words text-xs text-muted-foreground">{r.last_message}</span> : null}
            </li>
          );
        })}
      </ul>
    </HqCard>
  );
}
