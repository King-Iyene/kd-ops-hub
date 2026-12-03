// Status lights: five small lights that answer "is the village healthy?" at a glance. Green = fine, amber = look when you can, red = act now.
// Built only from what the app already knows (the daemon report, the queue, the scheduler, open access asks).
import type { DaemonHealth } from '../useCrew';
import { problemsOf } from './daemonProblems';
import { scheduleHealth, type ScheduleRow } from './dataSheets';
import type { AgentLoad } from './agentLoad';

export type LightTone = 'ok' | 'warn' | 'risk' | 'unknown';
export interface Light { key: 'computer' | 'claude' | 'queue' | 'timers' | 'asks'; label: string; tone: LightTone; detail: string }

export function statusLights(input: { health: DaemonHealth | undefined; loads: Map<string, AgentLoad>; schedules: ScheduleRow[] | undefined; openAccess: number }, now = Date.now()): Light[] {
  const probs = problemsOf(input.health, now);
  const has = (id: string) => probs.find((p) => p.id === id);
  const off = has('none') ?? has('off');
  const computer: Light = !input.health ? { key: 'computer', label: 'Computer', tone: 'unknown', detail: 'Not known yet' }
    : off ? { key: 'computer', label: 'Computer', tone: 'risk', detail: off.title }
    : has('two-pcs') ? { key: 'computer', label: 'Computer', tone: 'risk', detail: 'Running on two computers' }
    : { key: 'computer', label: 'Computer', tone: 'ok', detail: 'Connected' };

  const lim = has('limit');
  const bad = probs.find((p) => p.severity === 'red' && p.id !== 'limit' && p.id !== 'none' && p.id !== 'off' && p.id !== 'two-pcs');
  const claude: Light = !input.health ? { key: 'claude', label: 'Claude', tone: 'unknown', detail: 'Not known yet' }
    : lim && lim.severity === 'red' ? { key: 'claude', label: 'Claude', tone: 'risk', detail: 'Out of usage' }
    : bad ? { key: 'claude', label: 'Claude', tone: 'risk', detail: bad.title }
    : probs.some((p) => p.severity === 'amber') ? { key: 'claude', label: 'Claude', tone: 'warn', detail: probs.find((p) => p.severity === 'amber')?.title ?? '' }
    : { key: 'claude', label: 'Claude', tone: 'ok', detail: 'Working' };

  const stuck = [...input.loads.values()].filter((l) => l.stuck).length;
  const waiting = [...input.loads.values()].reduce((n, l) => n + l.queued, 0);
  const queue: Light = stuck ? { key: 'queue', label: 'Queue', tone: 'warn', detail: `${stuck} agent${stuck === 1 ? '' : 's'} waiting too long` }
    : { key: 'queue', label: 'Queue', tone: 'ok', detail: waiting ? `${waiting} waiting` : 'Empty' };

  const sched = input.schedules;
  const failed = (sched ?? []).filter((r) => scheduleHealth(r) === 'failed').length;
  const timers: Light = !sched ? { key: 'timers', label: 'Timers', tone: 'unknown', detail: 'Not known' }
    : failed ? { key: 'timers', label: 'Timers', tone: 'risk', detail: `${failed} timed job${failed === 1 ? '' : 's'} failed last time` }
    : { key: 'timers', label: 'Timers', tone: 'ok', detail: `${sched.length} running on time` };

  const asks: Light = input.openAccess ? { key: 'asks', label: 'Access asks', tone: 'warn', detail: `${input.openAccess} waiting for you` } : { key: 'asks', label: 'Access asks', tone: 'ok', detail: 'None' };
  return [computer, claude, queue, timers, asks];
}
