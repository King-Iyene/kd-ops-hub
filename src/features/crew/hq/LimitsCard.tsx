// The daily token limit: where the owner sees today's use against the budget, changes the limits, and sees what was held back.
// The limit itself is enforced in the database; this is only the window onto it. Also the slim banner shown when the budget is at warning or reached.
import { useEffect, useState } from 'react';
import { Gauge, TriangleAlert } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ago } from '../helpers';
import { budgetFromMillions, bannerWords, HIT_WORDS, limitState, limitWords, percentUsed, runsFromText, runsState, STATE_LABEL, STATE_TONE, toMillions, type LimitState } from './limits';
import { useLimitHits, useLimits, useSetLimits } from './queries';
import { Btn, Chip, Eyebrow, Face, HqCard } from './ui';
import { fmtTokens } from './usage';
import type { HqData } from './useHq';

const FILL: Record<LimitState, string> = { off: 'bg-muted-foreground/40', ok: 'bg-[hsl(var(--hq-ok))]', warning: 'bg-[hsl(var(--hq-warn))]', reached: 'bg-[hsl(var(--hq-risk))]', over: 'bg-[hsl(var(--hq-risk))]' };

/** A slim bar at the top of Crew HQ and the quick inbox when today's budget is past the warning level. Shows nothing otherwise (or when the limits cannot be read). */
export function LimitBanner({ onOpen, className, slim }: { onOpen?: () => void; className?: string; /** a single quiet line: for pages where the card in front is the hero */ slim?: boolean }) {
  const { status } = useLimits();
  if (!status) return null;
  const state = limitState(status);
  const words = bannerWords(state, percentUsed(status.tokens_today, status.daily_token_budget));
  if (!words) return null;
  return (
    <div role="status" className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3', slim ? 'py-1 text-xs' : 'py-2 text-sm', words.tone === 'risk' ? 'border-[hsl(var(--hq-risk)/0.45)] bg-[hsl(var(--hq-risk)/0.08)]' : 'border-[hsl(var(--hq-warn)/0.45)] bg-[hsl(var(--hq-warn)/0.1)]', className)}>
      <TriangleAlert className={cn('h-4 w-4 shrink-0', words.tone === 'risk' ? 'text-[hsl(var(--hq-risk))]' : 'text-[hsl(var(--hq-warn))]')} aria-hidden />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{words.text}</span>
      {onOpen ? <button type="button" onClick={onOpen} className="hq-focus shrink-0 rounded text-xs font-bold underline">See usage and limits</button> : null}
    </div>
  );
}

export function LimitsCard({ data }: { data: HqData }) {
  const { status, isLoading, error } = useLimits();
  const hits = useLimitHits();
  const save = useSetLimits();
  const { toast } = useToast();
  const [budget, setBudget] = useState('');
  const [runs, setRuns] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [dirty, setDirty] = useState(false);

  // show what is saved, until the owner starts typing
  useEffect(() => {
    if (!status || dirty) return;
    setBudget(toMillions(status.daily_token_budget)); setRuns(String(status.per_agent_daily_runs)); setEnabled(status.enabled);
  }, [status, dirty]);

  if (isLoading) return null;
  if (error || !status) return null;   // not the owner, or the database update is not applied yet: say nothing rather than guess

  const state = limitState(status);
  const pct = percentUsed(status.tokens_today, status.daily_token_budget);
  const budgetN = budgetFromMillions(budget), runsN = runsFromText(runs);
  const valid = budgetN !== null && runsN !== null;
  const changed = valid && (budgetN !== status.daily_token_budget || runsN !== status.per_agent_daily_runs || enabled !== status.enabled);
  const submit = () => {
    if (!valid || !changed) return;
    save.mutate({ budget: budgetN, runs: runsN, enabled }, {
      onSuccess: () => { setDirty(false); toast({ title: 'Limits saved' }); },
      onError: (e) => toast({ title: 'Could not save the limits', description: e.message, variant: 'destructive' }),
    });
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setDirty(true); };
  // only the last 24 hours: this is a log of what was held back, and days-old entries read as if agents were stuck right now
  const allHits = hits.data ?? [];
  const list = allHits.filter((h) => Date.now() - new Date(h.at).getTime() < 24 * 3600_000);
  const hiddenOlder = allHits.length - list.length;

  return (
    <HqCard flat className="hq-pad" data-testid="limits-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Eyebrow>Daily limit</Eyebrow>
        <Chip tone={STATE_TONE[state]}><Gauge className="h-3 w-3" aria-hidden />{STATE_LABEL[state]}</Chip>
      </div>
      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span><span className="hq-num text-2xl font-bold">{fmtTokens(status.tokens_today)}</span><span className="text-muted-foreground"> of {fmtTokens(status.daily_token_budget)} tokens today</span></span>
          <span className="hq-num font-bold">{Math.round(pct)}%</span>
        </div>
        <div role="progressbar" aria-label="Today's tokens against the daily budget" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} aria-valuetext={`${Math.round(pct)} percent of the daily budget`} className="relative mt-2 h-3 overflow-hidden rounded-full bg-muted">
          <div className={cn('h-full rounded-full transition-[width] duration-300', FILL[state])} style={{ width: `${Math.min(100, pct)}%` }} />
          {state !== 'off' ? <span className="absolute inset-y-0 w-px bg-foreground/40" style={{ left: `${status.warn_percent}%` }} aria-hidden /> : null}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{limitWords(state, status)}</p>
        <p className="mt-1 text-xs text-muted-foreground">Counts tokens in, out and written to the cache (cache reads are not counted). The day ends at midnight, {status.timezone.replace(/_/g, ' ')} time.</p>
      </div>

      <form className="mt-4 grid gap-3 sm:grid-cols-[repeat(2,minmax(0,1fr))_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); submit(); }} aria-label="Change the limits">
        <label className="block text-xs font-semibold text-muted-foreground">Budget a day, in millions of tokens
          <input inputMode="decimal" value={budget} onChange={(e) => edit(setBudget)(e.target.value)} aria-invalid={budgetN === null} className="hq-focus mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal text-foreground" />
          {budgetN === null ? <span className="mt-1 block font-normal text-[hsl(var(--hq-risk))]">A number from 0.01 up, like 4 or 4.5</span> : null}
        </label>
        <label className="block text-xs font-semibold text-muted-foreground">Runs per agent per day
          <input inputMode="numeric" value={runs} onChange={(e) => edit(setRuns)(e.target.value)} aria-invalid={runsN === null} className="hq-focus mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-sm font-normal text-foreground" />
          {runsN === null ? <span className="mt-1 block font-normal text-[hsl(var(--hq-risk))]">A whole number from 1 to 1000</span> : null}
        </label>
        <div className="flex items-center gap-3">
          <label className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={enabled} onChange={(e) => edit(setEnabled)(e.target.checked)} className="h-4 w-4" />Limits on</label>
          <Btn tone="go" type="submit" disabled={!changed || save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Btn>
        </div>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">An agent with its own number in its profile limits keeps it. The Chief of Staff has 20.</p>

      <div className="mt-4">
        <Eyebrow>Runs today</Eyebrow>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {status.agents.map((a) => {
            const who = data.byId.get(a.agent_id);
            const rs = runsState(a.runs_today, a.run_limit);
            return <li key={a.agent_id}><Chip tone={rs === 'full' ? 'risk' : rs === 'near' ? 'warn' : 'neutral'} title={rs === 'full' ? 'Will not start more on its own today' : undefined}>{who?.name.split(' ')[0] ?? 'Agent'} <span className="hq-num">{a.runs_today}/{a.run_limit}</span></Chip></li>;
          })}
        </ul>
      </div>

      <div className="mt-4">
        <Eyebrow>Held back, last 24 hours</Eyebrow>
        {list.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nothing has been held back in the last 24 hours.</p> : (
          <ul className="mt-2 divide-y divide-border" aria-label="Wake-ups the limits held back">
            {list.map((h) => {
              const who = data.byId.get(h.agent_id);
              return (
                <li key={h.id} className="flex items-start gap-3 py-2">
                  {who ? <Face agent={who} size={24} /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm"><span className="font-semibold">{who?.name.split(' ')[0] ?? 'An agent'}</span> · {HIT_WORDS[h.reason]} <span className="text-xs text-muted-foreground">· {ago(h.at)}</span></p>
                    {h.detail ? <p className="line-clamp-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{h.source === 'owner' ? 'You: ' : h.source === 'agent' ? 'A colleague: ' : ''}{h.detail}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {hiddenOlder > 0 ? <p className="mt-2 text-xs text-muted-foreground">{hiddenOlder} older {hiddenOlder === 1 ? 'entry is' : 'entries are'} not shown: nothing is waiting on them now.</p> : null}
      </div>
    </HqCard>
  );
}
