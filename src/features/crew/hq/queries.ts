// Crew HQ's token-usage and message-flow queries. Kept apart from hooks.ts so the screens that only need the older queries do not pull these in.
import { useMemo } from 'react';
import { useSupabaseQuery } from '@/queries/useSupabaseQuery';
import { cdb } from '../crewDb';
import { normalizeRows, type UsageRow } from './usage';

const KEY = ['crew'] as const;

/**
 * Token usage per agent and day for the last six weeks (owner only: the database function refuses anyone else). Days are cut in the viewer's own
 * time zone so "today" is the owner's today. Errors (the migration not applied yet) leave `rows` empty and callers show nothing rather than a guess.
 */
export const USAGE_DAYS = 42;
export function useUsage() {
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
  const q = useSupabaseQuery<UsageRow[]>([...KEY, 'usage', tz], () => cdb.rpc('crew_usage_summary', { p_days: USAGE_DAYS, p_tz: tz }) as never, { staleTime: 30_000, refetchInterval: 60_000, retry: 1 });
  const rows = useMemo(() => normalizeRows(q.data), [q.data]);
  return { ...q, rows };
}

export interface FlowWakeRow { id: string; agent_id: string; reason: string; source: 'owner' | 'agent' | 'event'; requested_by_agent: string | null; depth: number; created_at: string; status: 'pending' | 'fired' | 'failed' | 'skipped' }
/** The recent wakes with who asked for them, for the message-flow trail (owner only). Only read while a trail is open. */
export function useFlowWakes(enabled = true) {
  return useSupabaseQuery<FlowWakeRow[]>([...KEY, 'flow-wakes'], () => cdb.from('crew_wake_queue').select('id, agent_id, reason, source, requested_by_agent, depth, created_at, status').order('created_at', { ascending: false }).limit(300) as never, { enabled, staleTime: 15_000, refetchInterval: 30_000, retry: 1 });
}
