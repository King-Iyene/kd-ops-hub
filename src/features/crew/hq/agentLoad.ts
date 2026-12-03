// How much is waiting on each agent: tasks queued for them, and whether the oldest has been waiting too long (looks stuck).
import type { WakeRow } from './logic';

export const STUCK_WAKE_MINUTES = 15;

export interface AgentLoad { queued: number; oldestMinutes: number; stuck: boolean }

/** Per agent: pending wake-ups in the queue, how long the oldest has waited, and stuck = waited over 15 minutes. Agents with nothing waiting are not in the map. */
export function agentLoads(wakes: WakeRow[] | undefined, now: number): Map<string, AgentLoad> {
  const out = new Map<string, AgentLoad>();
  for (const w of wakes ?? []) {
    if (w.status !== 'pending') continue;
    const t = Date.parse(w.created_at);
    const mins = Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 60_000)) : 0;
    const cur = out.get(w.agent_id) ?? { queued: 0, oldestMinutes: 0, stuck: false };
    cur.queued += 1;
    cur.oldestMinutes = Math.max(cur.oldestMinutes, mins);
    cur.stuck = cur.oldestMinutes >= STUCK_WAKE_MINUTES;
    out.set(w.agent_id, cur);
  }
  return out;
}
