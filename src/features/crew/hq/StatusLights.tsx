// Five lights, now in the top bar of Crew HQ: Computer, Claude, Queue, Timers, Access asks. A press goes to where it can be fixed.
import { useMemo } from 'react';
import { useDaemonHealth } from '../useCrew';
import { agentLoads } from './agentLoad';
import { useAccessRequests, useSchedules, useWakeQueue } from './hooks';
import { statusLights, type LightTone } from './statusLights';
import type { Navigate } from './logic';

const DOT: Record<LightTone, string> = { ok: 'hsl(var(--hq-ok))', warn: 'hsl(var(--hq-warn))', risk: 'hsl(var(--hq-risk))', unknown: 'hsl(var(--muted-foreground))' };
const WORD: Record<LightTone, string> = { ok: 'fine', warn: 'check', risk: 'act now', unknown: 'unknown' };

export function StatusLights({ onNavigate, variant = 'pills' }: { onNavigate: Navigate; variant?: 'pills' | 'bar' }) {
  const health = useDaemonHealth();
  const wakes = useWakeQueue();
  const sched = useSchedules(true);
  const access = useAccessRequests(true);
  const lights = useMemo(() => statusLights({ health: health.data, loads: agentLoads(wakes.data, Date.now()), schedules: sched.isError ? undefined : sched.data, openAccess: (access.data ?? []).filter((r) => r.status === 'open').length }), [health.data, wakes.data, sched.data, sched.isError, access.data]);
  const go = (k: string) => (k === 'timers' ? onNavigate('work', { sub: 'schedules' }) : k === 'queue' ? onNavigate('agents') : k === 'asks' ? onNavigate('today') : onNavigate('settings'));
  if (variant === 'bar') {
    return (
      <ul className="hq-lb-lights" aria-label="Status lights">
        {lights.map((l) => (
          <li key={l.key}>
            <button type="button" onClick={() => go(l.key)} title={l.detail} aria-label={`${l.label}: ${WORD[l.tone]}. ${l.detail}`} className="hq-lb-focus">
              <i aria-hidden style={{ background: DOT[l.tone] }} />{l.label}
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Status lights">
      {lights.map((l) => (
        <li key={l.key}>
          <button type="button" onClick={() => go(l.key)} title={l.detail} aria-label={`${l.label}: ${WORD[l.tone]}. ${l.detail}`} className="hq-focus flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold">
            <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: DOT[l.tone] }} />{l.label}<span className="font-normal text-muted-foreground">{l.detail}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
