// Crew HQ's token-usage and message-flow queries. Kept apart from hooks.ts so the screens that only need the older queries do not pull these in.
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSupabaseMutation, useSupabaseQuery } from '@/queries/useSupabaseQuery';
import { cdb } from '../crewDb';
import { normalizeStatus, type LimitHit } from './limits';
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

/** The daily token limit and today's use, as the database counts it (owner only). Polled gently: it also drives the banner. */
export function useLimits(enabled = true) {
  const q = useSupabaseQuery<unknown>([...KEY, 'limits'], () => cdb.rpc('crew_limits_status') as never, { enabled, staleTime: 30_000, refetchInterval: 60_000, retry: 1 });
  const status = useMemo(() => normalizeStatus(q.data), [q.data]);
  return { ...q, status };
}

/** The wakes the limits held back, newest first (at most one row per agent per hour). */
export function useLimitHits(enabled = true) {
  return useSupabaseQuery<LimitHit[]>([...KEY, 'limit-hits'], () => cdb.from('crew_limit_hits').select('id, agent_id, reason, source, detail, at').order('at', { ascending: false }).limit(20) as never, { enabled, staleTime: 30_000, refetchInterval: 60_000, retry: 1 });
}

export function useSetLimits() {
  const qc = useQueryClient();
  return useSupabaseMutation<unknown, { budget?: number; runs?: number; enabled?: boolean }>(
    (v) => cdb.rpc('crew_set_limits', { p_budget: v.budget ?? null, p_runs: v.runs ?? null, p_enabled: v.enabled ?? null }) as never,
    { onSuccess: () => { void qc.invalidateQueries({ queryKey: KEY }); } },
  );
}
