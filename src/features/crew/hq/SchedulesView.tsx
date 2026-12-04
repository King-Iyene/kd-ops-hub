// WORK → Schedules: everything that runs by itself on a timer, in plain words, and whether its last run worked.
// The agents' own jobs (crew and agent) can be changed here: pick a time in YOUR time zone, check the preview, press Save. Payroll, payments and the rest are shown but changed in code only.
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { ago } from '../helpers';
import { buildCron, localOffsetMinutes, looksLikeCron, tooOften, type ScheduleSpec } from './cronBuild';
import { cronWords, scheduleHealth, type ScheduleRow } from './dataSheets';
import { scheduleCause } from './asks';
import { useSchedules, useSetSchedule } from './hooks';
import { Btn, Chip, EmptyState, ErrorState, HqCard, LoadingRows } from './ui';

const LABEL = { ok: 'Ran fine', failed: 'Last run failed', never: 'No run in 8 days', off: 'Switched off' } as const;
const TONE = { ok: 'ok', failed: 'risk', never: 'neutral', off: 'neutral' } as const;
const FIELD = 'hq-focus h-9 rounded-lg border border-input bg-background px-2 text-sm';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
type Kind = ScheduleSpec['kind'] | 'custom';

function Editor({ row, onClose }: { row: ScheduleRow; onClose: () => void }) {
  const { toast } = useToast();
  const set = useSetSchedule();
  const [kind, setKind] = useState<Kind>('daily');
  const [every, setEvery] = useState<5 | 10 | 15 | 30>(15);
  const [time, setTime] = useState('09:00');
  const [minute, setMinute] = useState(0);
  const [dow, setDow] = useState(1);
  const [custom, setCustom] = useState(row.schedule);
  const [sure, setSure] = useState(false);
  const offset = localOffsetMinutes();
  const [h, m] = time.split(':').map((x) => Number(x));
  const spec: ScheduleSpec | null = kind === 'custom' ? null : kind === 'minutes' ? { kind, every } : kind === 'hourly' ? { kind, minute } : kind === 'weekly' ? { kind, dow, hour: h || 0, minute: m || 0 } : { kind, hour: h || 0, minute: m || 0 };
  const cron = spec ? buildCron(spec, offset) : custom.trim();
  const problem = !looksLikeCron(cron) ? 'That is not a valid schedule: it needs five fields, for example 30 8 * * 1-5.' : tooOften(cron, row.schedule) ? 'A job cannot be made to run more often than every 5 minutes.' : cron === row.schedule ? 'That is the schedule it already has.' : null;
  const save = () => set.mutate({ jobname: row.jobname, schedule: cron }, {
    onSuccess: () => { toast({ title: 'Schedule changed', description: `${row.jobname.replace(/_/g, ' ')}: ${cronWords(cron)}` }); onClose(); },
    onError: (e) => { setSure(false); toast({ title: 'Not changed', description: e.message, variant: 'destructive' }); },
  });
  return (
    <div className="mt-2 w-full space-y-3 rounded-xl bg-muted/50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select value={kind} onChange={(e) => { setKind(e.target.value as Kind); setSure(false); }} aria-label="How often" className={FIELD}>
          <option value="minutes">Every few minutes</option><option value="hourly">Every hour</option><option value="daily">Every day</option><option value="weekdays">Weekdays (Mon to Fri)</option><option value="weekly">Once a week</option><option value="custom">Advanced (write it)</option>
        </select>
        {kind === 'minutes' ? <select value={every} onChange={(e) => setEvery(Number(e.target.value) as 5 | 10 | 15 | 30)} aria-label="Every how many minutes" className={FIELD}>{[5, 10, 15, 30].map((n) => <option key={n} value={n}>every {n} minutes</option>)}</select> : null}
        {kind === 'hourly' ? <label className="flex items-center gap-2 text-sm">at minute <input type="number" min={0} max={59} value={minute} onChange={(e) => setMinute(Number(e.target.value))} aria-label="Minute" className={`${FIELD} w-20`} /></label> : null}
        {kind === 'weekly' ? <select value={dow} onChange={(e) => setDow(Number(e.target.value))} aria-label="Day of the week" className={FIELD}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select> : null}
        {kind === 'daily' || kind === 'weekdays' || kind === 'weekly' ? <label className="flex items-center gap-2 text-sm">at <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time, your time" className={FIELD} /> your time</label> : null}
        {kind === 'custom' ? <input value={custom} onChange={(e) => { setCustom(e.target.value); setSure(false); }} aria-label="Schedule line" placeholder="30 8 * * 1-5" className={`${FIELD} w-48 font-mono`} /> : null}
      </div>
      <p className="text-sm">Will run: <span className="font-semibold">{looksLikeCron(cron) ? cronWords(cron) : '…'}</span> <span className="font-mono text-xs text-muted-foreground">({cron})</span></p>
      <p className="text-xs text-muted-foreground">The database keeps time in UTC, so a time you pick is converted for you. It is now {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} for you.</p>
      {problem ? <p className="text-xs font-semibold text-[hsl(var(--hq-warn))]">{problem}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {sure ? (<><span className="text-sm font-semibold">Change {row.jobname.replace(/_/g, ' ')} to {cronWords(cron)}?</span><Btn tone="go" disabled={set.isPending} onClick={save}>{set.isPending ? 'Saving…' : 'Yes, change it'}</Btn><Btn tone="ghost" disabled={set.isPending} onClick={() => setSure(false)}>Back</Btn></>)
          : (<><Btn tone="go" disabled={!!problem} onClick={() => setSure(true)}>Save</Btn><Btn tone="ghost" onClick={onClose}>Cancel</Btn></>)}
      </div>
    </div>
  );
}

export function SchedulesView() {
  const q = useSchedules(true);
  const set = useSetSchedule();
  const { toast } = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  if (q.isLoading) return <LoadingRows rows={3} label="Loading the schedules" />;
  if (q.error) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  const rows = q.data ?? [];
  if (!rows.length) return <EmptyState title="No schedules found">Nothing is set to run on a timer, or the scheduler cannot be read from here.</EmptyState>;
  const toggle = (r: ScheduleRow) => set.mutate({ jobname: r.jobname, active: !r.active }, {
    onSuccess: () => toast({ title: r.active ? 'Switched off' : 'Switched on', description: r.jobname.replace(/_/g, ' ') }),
    onError: (e) => toast({ title: 'Not changed', description: e.message, variant: 'destructive' }),
  });
  return (
    <HqCard flat className="hq-pad">
      <p className="text-sm text-muted-foreground">Everything that runs on a timer. You can change the agents&rsquo; own jobs (Edit) or switch them off and on. Payroll, payments and the rest are shown but can only be changed in code. Switching off a job the agents rely on stops that work until you switch it back on.</p>
      <ul className="mt-3 divide-y divide-border">
        {rows.map((r) => {
          const h = scheduleHealth(r);
          return (
            <li key={r.jobname} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <span className="min-w-0 flex-1 break-words font-semibold">{r.jobname.replace(/_/g, ' ')}</span>
              <span className="text-xs text-muted-foreground">{cronWords(r.schedule)}</span>
              <span className="text-xs text-muted-foreground">{r.last_run ? `Last ran ${ago(r.last_run)}` : 'No recent run'}</span>
              <Chip tone={TONE[h] as never}>{LABEL[h]}</Chip>
              {r.editable ? (
                <span className="flex gap-1">
                  <Btn tone="soft" className="min-h-8 px-3 py-1" onClick={() => setEditing(editing === r.jobname ? null : r.jobname)}>{editing === r.jobname ? 'Close' : 'Edit'}</Btn>
                  <Btn tone="ghost" className="min-h-8 px-3 py-1" disabled={set.isPending} onClick={() => toggle(r)}>{r.active ? 'Switch off' : 'Switch on'}</Btn>
                </span>
              ) : <span className="text-[11px] text-muted-foreground">Changed in code only</span>}
              {h === 'failed' && r.last_message ? <span className="w-full break-words text-xs text-muted-foreground"><span className="block font-semibold text-foreground">{scheduleCause(r.last_message).cause}</span><span className="block">Stops: {scheduleCause(r.last_message).stops}</span><span className="block opacity-70">{r.last_message}</span></span> : null}
              {editing === r.jobname ? <Editor key={r.jobname} row={r} onClose={() => setEditing(null)} /> : null}
            </li>
          );
        })}
      </ul>
    </HqCard>
  );
}
