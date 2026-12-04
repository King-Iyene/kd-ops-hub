// Crew HQ's own queries. They live here (not in useCrew.ts) so this screen adds nothing to the shared hooks; every key starts with 'crew', so the
// existing mutations (which invalidate ['crew']) refresh them too. Nothing polls faster than the hooks it sits beside.
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSupabaseMutation, useSupabaseQuery } from '@/queries/useSupabaseQuery';
import { cdb, restingStatus, type CrewAgent, type CrewNote, type CrewProposal, type CrewRun } from '../crewDb';
import { useDaemonHealth } from '../useCrew';
import type { AccessRequest, ScheduleRow, SheetRow } from './dataSheets';
import type { WakeRow } from './logic';
import { latestRunByAgent } from './logic';

const KEY = ['crew'] as const;

/**
 * The wake queue: the owner may read it (policy crew_wake_queue_owner). If it cannot be read (the table is missing or the policy refuses), the
 * query errors and callers fall back to each agent's own status, which is why `data` is optional there.
 */
export function useWakeQueue() {
  return useSupabaseQuery<WakeRow[]>([...KEY, 'wake-queue'], () => cdb.from('crew_wake_queue').select('id, agent_id, status, created_at, fired_at, error').order('created_at', { ascending: false }).limit(80) as never, { staleTime: 10_000, refetchInterval: 20_000, retry: 1 });
}

/** The latest runs of every agent in one query (rather than one per agent): used for "last run" on the team pulse. */
export function useLatestRuns() {
  const q = useSupabaseQuery<Pick<CrewRun, 'agent_id' | 'started_at' | 'ok' | 'summary'>[]>([...KEY, 'runs-latest'], () => cdb.from('crew_runs').select('agent_id, started_at, ok, summary').order('started_at', { ascending: false }).limit(120) as never, { staleTime: 30_000, refetchInterval: 60_000 });
  const byAgent = useMemo(() => latestRunByAgent(q.data ?? []), [q.data]);
  return { ...q, byAgent };
}

/** Notes the agents wrote in the last 7 days (the weekly "what they learned" digest). */
export function useWeeklyNotes() {
  return useSupabaseQuery<CrewNote[]>([...KEY, 'notes-week'], () => {
    const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
    return cdb.from('crew_notes').select('*').eq('status', 'active').gte('created_at', since).order('created_at', { ascending: false }).limit(300) as never;
  }, { staleTime: 60_000 });
}

export interface SelfReview { agent_id: string; status: string; created_at: string; fired_at: string | null }
/** When each agent last had its weekly self-review woken (the wake reason starts with "WEEKLY SELF-REVIEW"). */
export function useSelfReviews() {
  return useSupabaseQuery<SelfReview[]>([...KEY, 'self-reviews'], () => cdb.from('crew_wake_queue').select('agent_id, status, created_at, fired_at').like('reason', 'WEEKLY SELF-REVIEW%').order('created_at', { ascending: false }).limit(40) as never, { staleTime: 5 * 60_000 });
}

export interface AgentAccess { agent_id: string; allowed_sources: string[] | null; allowed_read_bases: string[]; allowed_write_bases: string[]; scorecard: Record<string, unknown> | null }
/** What each agent may read (`allowed_sources` are the named app data sources; bases are the older record tables). Owner only. */
export function useAgentAccess() {
  return useSupabaseQuery<AgentAccess[]>([...KEY, 'agent-access'], () => cdb.from('crew_agent_private').select('agent_id, allowed_sources, allowed_read_bases, allowed_write_bases, scorecard') as never, { staleTime: 60_000, retry: 1 });
}

/**
 * Every agent, including the ones who have left the team (the owner may read inactive rows), so an old message from "Sophie" can still say who it
 * was from. A separate hook on purpose: useCrewAgents keeps returning only the active team for every other screen.
 */
export function useCrewAllAgents() {
  const q = useSupabaseQuery<CrewAgent[]>([...KEY, 'agents-all'], () => cdb.from('crew_agents').select('*').order('department').order('name') as never, { staleTime: 60_000, refetchInterval: 120_000 });
  const h = useDaemonHealth();
  const data = useMemo(() => (q.data ? restingStatus(q.data, h.data) : q.data), [q.data, h.data]);
  return { ...q, data } as typeof q;
}

/** The runs that started on one local day (for the Day Replay). Read only while that screen is open. */
export function useRunsOnDay(from: number, to: number, enabled = true) {
  return useSupabaseQuery<(Pick<CrewRun, 'id' | 'agent_id' | 'kind' | 'started_at' | 'finished_at' | 'ok' | 'summary'>)[]>(
    [...KEY, 'runs-day', from], () => cdb.from('crew_runs').select('id, agent_id, kind, started_at, finished_at, ok, summary').gte('started_at', new Date(from).toISOString()).lt('started_at', new Date(to).toISOString()).order('started_at', { ascending: true }).limit(400) as never,
    { enabled, staleTime: 30_000, retry: 1 },
  );
}

/** Every active note of every agent (for the Notes check). Read only while that screen is open. */
export function useAllActiveNotes(enabled = true) {
  return useSupabaseQuery<CrewNote[]>([...KEY, 'notes-all-active'], () => cdb.from('crew_notes').select('*').eq('status', 'active').order('created_at', { ascending: false }).limit(2000) as never, { enabled, staleTime: 60_000, retry: 1 });
}

/** Agent writes that went in by themselves in the last 7 days (the "what changed on its own" log). */
export function useAutoApplied(enabled = true) {
  return useSupabaseQuery<CrewProposal[]>([...KEY, 'auto-applied'], () => {
    const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
    return cdb.from('crew_proposals').select('*').eq('status', 'executed').like('decision_note', 'Applied at once%').gte('executed_at', since).order('executed_at', { ascending: false }).limit(60) as never;
  }, { enabled, staleTime: 30_000, refetchInterval: 60_000 });
}

/** Data sheets the agents saved (the owner reads them; agents write through the gateway). */
export function useSheets(enabled = true) {
  return useSupabaseQuery<SheetRow[]>([...KEY, 'sheets'], () => cdb.from('crew_sheets').select('*').order('updated_at', { ascending: false }).limit(200) as never, { enabled, staleTime: 30_000 });
}

/** Access requests: every open one, plus the last 100 answered (so a repeated ask is noticed). */
export function useAccessRequests(enabled = true) {
  return useSupabaseQuery<AccessRequest[]>([...KEY, 'access-requests'], () => cdb.from('crew_access_requests').select('*').order('created_at', { ascending: false }).limit(150) as never, { enabled, staleTime: 15_000, refetchInterval: 30_000 });
}

/** The owner answers an access request. A button press, never a render. */
export function useDecideAccess() {
  const qc = useQueryClient();
  return useSupabaseMutation<null, { id: string; status: 'granted' | 'declined'; note?: string }>(
    (v) => cdb.rpc('crew_decide_access_request', { p_id: v.id, p_status: v.status, p_note: v.note?.trim() ? v.note.trim() : null }) as never,
    { onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) },
  );
}

/** Every scheduled job and when it last ran (read only). */
export function useSchedules(enabled = true) {
  return useSupabaseQuery<ScheduleRow[]>([...KEY, 'schedules'], () => cdb.rpc('crew_schedules') as never, { enabled, staleTime: 60_000, retry: 1 });
}

/** The owner changes a schedule or switches a job off or on. A button press, never a render. The database refuses anything it should not do and says why. */
export function useSetSchedule() {
  const qc = useQueryClient();
  return useSupabaseMutation<null, { jobname: string; schedule?: string; active?: boolean }>(
    (v) => cdb.rpc('crew_set_schedule', { p_jobname: v.jobname, p_schedule: v.schedule ?? null, p_active: v.active ?? null }) as never,
    { onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) },
  );
}
