// "What changed on its own": the agent writes that were applied the moment they were proposed (owner rule 2026-12-02), so nothing in the app
// changes without a line here. Read-only: it only shows rows the proposals table already holds.
import type { CrewProposal } from '../crewDb';

export const AUTO_NOTE_PREFIX = 'Applied at once';

export interface AutoChange { id: string; agentId: string; what: string; summary: string; at: string; table: string | null }

const WHAT: Record<string, string> = {
  'app.create': 'Added', 'app.update': 'Changed', 'app.soft_delete': 'Removed',
  'record.create': 'Added', 'record.update': 'Changed', 'record.soft_delete': 'Removed',
};

/** The proposals that went in by themselves (executed with the "applied at once" note), newest first. */
export function autoChanges(rows: CrewProposal[] | undefined): AutoChange[] {
  return (rows ?? [])
    .filter((p) => p.status === 'executed' && (p.decision_note ?? '').startsWith(AUTO_NOTE_PREFIX))
    .map((p) => ({
      id: p.id,
      agentId: p.agent_id,
      what: WHAT[p.action] ?? 'Changed',
      summary: (p.summary || p.action).trim(),
      at: p.executed_at ?? p.decided_at ?? p.created_at,
      table: typeof p.payload?.source === 'string' ? p.payload.source : null,
    }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** How many went in within the last `hours`. */
export function autoCount(list: AutoChange[], now: number, hours = 24): number {
  return list.filter((c) => now - Date.parse(c.at) <= hours * 3600_000).length;
}
