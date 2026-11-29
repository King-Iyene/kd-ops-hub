// Feeds the office with the reasons executives have to walk. Owner only (`enabled` is false for everyone else, so no owner-only query is made for them).
// It shares the inbox and pending-proposal queries the Command Center already runs; the one extra query (messages between agents in the last
// 15 minutes) is small and polled every 45 s.
import { useMemo } from 'react';
import { cdb, type CrewProposal } from '@/features/crew/crewDb';
import { useCrewAgents, useCrewInbox } from '@/features/crew/useCrew';
import { useDismissed } from '@/features/crew/hq/store';
import { useSupabaseQuery } from '@/queries/useSupabaseQuery';
import { buildIntents, VISIT_WINDOW_MS, type AgentIntent } from './world/intents';

type AgentMsg = { id: string; from_agent: string | null; to_agent: string | null; created_at: string };

export function useOfficeIntents(enabled: boolean): Record<string, AgentIntent> {
  const agents = useCrewAgents();
  const inbox = useCrewInbox(enabled);
  const waiting = useSupabaseQuery<CrewProposal[]>(['crew', 'proposals', 'waiting'], () => cdb.from('crew_proposals').select('*').in('status', ['pending']).order('created_at', { ascending: true }).limit(200) as never, { enabled, staleTime: 10_000, refetchInterval: 30_000 });
  const talk = useSupabaseQuery<AgentMsg[]>(['crew', 'office-agent-msgs'], () => cdb.from('crew_messages').select('id, from_agent, to_agent, created_at').not('from_agent', 'is', null).not('to_agent', 'is', null).gte('created_at', new Date(Date.now() - VISIT_WINDOW_MS).toISOString()).order('created_at', { ascending: false }).limit(100) as never, { enabled, staleTime: 20_000, refetchInterval: 45_000 });
  const { dismissed } = useDismissed();
  return useMemo(() => {
    if (!enabled) return {};
    const activeIds = new Set((agents.data ?? []).filter((a) => a.active).map((a) => a.id));
    return buildIntents({ proposals: waiting.data ?? [], inbox: inbox.data ?? [], agentMessages: talk.data ?? [], dismissed, activeIds, now: Date.now() });
  }, [enabled, agents.data, waiting.data, inbox.data, talk.data, dismissed]);
}
