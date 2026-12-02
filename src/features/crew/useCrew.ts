import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSupabaseMutation, useSupabaseQuery } from '@/queries/useSupabaseQuery';
import { challengeState } from './hq/logic';
import { uploadChatImages } from './chatImages';
import { cdb, restingStatus, type CliqConnection, type CliqPostLogRow, type CliqReadLogRow, type StandingPermission, type CrewAgent, type CrewAgentPrivate, type CrewIdea, type CrewMeeting, type CrewMeetingMember, type CrewMistake, type CrewSettings, type CrewKnowledge, type CrewMessage, type CrewNote, type CrewOrder, type CrewProposal, type CrewRun, type ProposalStatus, type VisitorThread } from './crewDb';

/** Every hook here only reads on mount. A write happens from a button, never from a render. */
const KEY = ['crew'] as const;
const k = {
  agents: () => [...KEY, 'agents'] as const,
  priv: () => [...KEY, 'private'] as const,
  proposals: (s: string) => [...KEY, 'proposals', s] as const,
  messages: () => [...KEY, 'messages'] as const,
  orders: () => [...KEY, 'orders'] as const,
  notes: (id: string) => [...KEY, 'notes', id] as const,
  knowledge: () => [...KEY, 'knowledge'] as const,
  runs: (id: string) => [...KEY, 'runs', id] as const,
};

export function useCrewAgents() {
  const q = useSupabaseQuery<CrewAgent[]>(k.agents(), () => cdb.from('crew_agents').select('*').eq('active', true).order('department').order('name') as never, { staleTime: 15_000, refetchInterval: 30_000 });
  const h = useDaemonHealth();
  const data = useMemo(() => (q.data ? restingStatus(q.data, h.data) : q.data), [q.data, h.data]);
  return { ...q, data } as typeof q;
}

export function useCrewPrivate() {
  return useSupabaseQuery<CrewAgentPrivate[]>(k.priv(), () => cdb.from('crew_agent_private').select('agent_id, persona, instructions, notes, model, effort, claude_account, advisor_model, allowed_actions, max_pending, max_runs_per_day') as never, { staleTime: 60_000 });
}

const GROUPS: Record<string, ProposalStatus[]> = {
  waiting: ['pending'],
  carry_out: ['approved'],
  history: ['executed', 'rejected', 'failed', 'expired', 'withdrawn'],
};

export function useCrewProposals(group: keyof typeof GROUPS) {
  return useSupabaseQuery<CrewProposal[]>(
    k.proposals(group),
    () => cdb.from('crew_proposals').select('*').in('status', GROUPS[group]).order('created_at', { ascending: group !== 'history' }).limit(group === 'history' ? 100 : 200) as never,
    { staleTime: 10_000, refetchInterval: 20_000 },
  );
}

/**
 * Lines said in a meeting carry a meeting_id and belong to the Meetings tab, not to the inbox or the team channel; viewer chat (a person the owner let in,
 * talking to an executive) is read in its own place and is never "to the owner". Both are dropped here as well as in the query below, as a second guard.
 */
function withoutSideLines(q: unknown) {
  return (q as PromiseLike<{ data: CrewMessage[] | null; error: unknown }>).then((r) => ({ ...r, data: r.data ? r.data.filter((m) => !m.meeting_id && !m.viewer_chat) : r.data })) as never;
}

export function useCrewMessages() {
  return useSupabaseQuery<CrewMessage[]>(k.messages(), () => withoutSideLines(cdb.from('crew_messages').select('*').eq('viewer_chat', false).or('to_owner.eq.true,from_agent.is.null').order('created_at', { ascending: false }).limit(150)), { staleTime: 10_000, refetchInterval: 20_000 });
}

export function useCrewOrders() {
  return useSupabaseQuery<CrewOrder[]>(k.orders(), () => cdb.from('crew_orders').select('*').order('created_at', { ascending: false }).limit(100) as never, { staleTime: 10_000, refetchInterval: 30_000 });
}

export function useCrewNotes(agentId: string | null) {
  return useSupabaseQuery<CrewNote[]>(k.notes(agentId ?? ''), () => cdb.from('crew_notes').select('*').eq('agent_id', agentId!).eq('status', 'active').order('created_at', { ascending: false }).limit(100) as never, { enabled: !!agentId, staleTime: 30_000 });
}

export function useCrewRuns(agentId: string | null) {
  return useSupabaseQuery<CrewRun[]>(k.runs(agentId ?? ''), () => cdb.from('crew_runs').select('id, agent_id, kind, started_at, finished_at, ok, summary').eq('agent_id', agentId!).order('started_at', { ascending: false }).limit(10) as never, { enabled: !!agentId, staleTime: 30_000 });
}

export function useCrewKnowledge() {
  return useSupabaseQuery<CrewKnowledge[]>(k.knowledge(), () => cdb.from('crew_knowledge').select('*').order('topic') as never, { staleTime: 30_000 });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

export function useDecideProposal() {
  const refresh = useRefresh();
  return useSupabaseMutation<{ status: string; error?: string | null; result?: Record<string, unknown> }, { id: string; decision: 'approve' | 'reject'; note?: string }>(
    (v) => cdb.rpc('crew_decide', { p_proposal: v.id, p_decision: v.decision, p_note: v.note?.trim() ? v.note.trim() : null }) as never,
    { onSuccess: refresh },
  );
}

export function useMarkDone() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, { id: string; note?: string }>((v) => cdb.rpc('crew_mark_done', { p_proposal: v.id, p_note: v.note?.trim() ? v.note.trim() : null }) as never, { onSuccess: refresh });
}

export function useSay() {
  const refresh = useRefresh();
  return useSupabaseMutation<string, { agentId: string; body: string; files?: File[] }>(async (v) => {
    // pictures first (shrunk and saved), then the message that names them
    const attachments = v.files?.length ? await uploadChatImages(v.files) : [];
    return cdb.rpc('crew_say', { p_agent: v.agentId, p_body: v.body.trim(), ...(attachments.length ? { p_attachments: attachments } : {}) }) as never;
  }, { onSuccess: refresh });
}

export function useMarkRead() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string[]>((ids) => cdb.rpc('crew_mark_read', { p_ids: ids }) as never, { onSuccess: refresh });
}

export function useGiveOrder() {
  const refresh = useRefresh();
  return useSupabaseMutation<string, { agentId: string; text: string }>((v) => cdb.rpc('crew_give_order', { p_agent: v.agentId, p_text: v.text.trim() }) as never, { onSuccess: refresh });
}

export function useResolveOrder() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, { id: string; resolution: 'veto' | 'insist' | 'accept_challenge'; note?: string }>(
    (v) => cdb.rpc('crew_resolve_order', { p_order: v.id, p_resolution: v.resolution, p_note: v.note?.trim() ? v.note.trim() : null }) as never,
    { onSuccess: refresh },
  );
}

export function useRetireNote() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string>((id) => cdb.rpc('crew_retire_note', { p_note: id }) as never, { onSuccess: refresh });
}

/** The owner sets an agent's model and thinking effort; the daemon runs exactly that. */
export function useSetAgentModel() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, { agentId: string; model: string; effort: string }>(
    (v) => cdb.rpc('crew_set_agent_model', { p_agent: v.agentId, p_model: v.model, p_effort: v.effort || null }) as never, { onSuccess: refresh });
}

export interface ClaudeAccount { id: string; name: string; profile: string; email?: string | null; signed_in?: boolean; signed_in_as?: string | null; checked_at?: string | null; login_pending?: boolean }
export interface ClaudeRecentTask { agent: string; account: string | null; at: string }
export interface ClaudeAccountsStatus { active: string | null; accounts: ClaudeAccount[]; recent?: ClaudeRecentTask[] }

export function useClaudeAccounts() {
  return useSupabaseQuery<ClaudeAccountsStatus>([...KEY, 'claude-accounts'], () => cdb.rpc('crew_claude_accounts_status') as never,
    { staleTime: 3_000, refetchInterval: (query: { state: { data?: ClaudeAccountsStatus } }) => (query.state.data?.accounts.some((a) => a.login_pending) ? 3_000 : 15_000), retry: 1 });
}
export function useAddClaudeAccount() {
  const refresh = useRefresh();
  return useSupabaseMutation<string, { name: string; profile: string; email?: string }>((v) => cdb.rpc('crew_add_claude_account', { p_name: v.name, p_profile: v.profile, p_email: v.email?.trim() ? v.email.trim() : null }) as never, { onSuccess: refresh });
}
/** Press "Sign in": the daemon opens Claude's own login for this account on the PC. */
export function useRequestClaudeLogin() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string>((id) => cdb.rpc('crew_request_claude_login', { p_id: id }) as never, { onSuccess: refresh });
}
export function useRemoveClaudeAccount() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string>((id) => cdb.rpc('crew_remove_claude_account', { p_id: id }) as never, { onSuccess: refresh });
}
/** null = the PC's normal login */
export function useUseClaudeAccount() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string | null>((id) => cdb.rpc('crew_use_claude_account', { p_id: id }) as never, { onSuccess: refresh });
}
export function useSetAgentClaudeAccount() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, { agentId: string; accountId: string | null }>((v) => cdb.rpc('crew_set_agent_claude_account', { p_agent: v.agentId, p_id: v.accountId }) as never, { onSuccess: refresh });
}

export interface DaemonEvent { at: string; kind: string; text: string }
export interface DaemonHealth {
  reported: boolean; seconds_ago?: number; commit?: string; host?: string; started_at?: string;
  agents?: { slug: string; name: string; state: string }[];
  events?: DaemonEvent[]; limit?: { at: string; resets_at: string | null; text: string } | null;
  pcs?: string[]; queue?: { waiting: number; oldest_minutes: number; failed_24h: number };
}
/** What the daemon on the PC last reported: its version, the PC's name and whether each agent's key works. */
export function useDaemonHealth() {
  return useSupabaseQuery<DaemonHealth>([...KEY, 'daemon-health'], () => cdb.rpc('crew_daemon_health_status') as never, { staleTime: 5_000, refetchInterval: 15_000, retry: 1 });
}

export function useSetKnowledge() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, { topic: string; body: string }>((v) => cdb.rpc('crew_set_knowledge', { p_topic: v.topic, p_body: v.body }) as never, { onSuccess: refresh });
}

export function useIssueToken() {
  return useSupabaseMutation<string, { slug: string; label: string }>((v) => cdb.rpc('crew_issue_token', { p_slug: v.slug, p_label: v.label }) as never);
}

export function useRevokeTokens() {
  return useSupabaseMutation<number, string>((slug) => cdb.rpc('crew_revoke_tokens', { p_slug: slug }) as never);
}

export function useCrewIdeas() {
  return useSupabaseQuery<CrewIdea[]>([...KEY, 'ideas'], () => cdb.from('crew_ideas').select('*').neq('status', 'merged').order('support_count', { ascending: false }).order('created_at', { ascending: false }).limit(200) as never, { staleTime: 15_000, refetchInterval: 30_000 });
}

export function useDecideIdea() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, { id: string; decision: 'approve' | 'reject' | 'building' | 'shipped'; note?: string }>(
    (v) => cdb.rpc('crew_idea_decide', { p_idea: v.id, p_decision: v.decision, p_note: v.note?.trim() ? v.note.trim() : null }) as never,
    { onSuccess: refresh },
  );
}

export function useAddIdea() {
  const refresh = useRefresh();
  return useSupabaseMutation<string, { title: string; problem: string; proposal: string }>(
    (v) => cdb.rpc('crew_idea_owner_add', { p_title: v.title.trim(), p_problem: v.problem.trim(), p_proposal: v.proposal.trim() }) as never,
    { onSuccess: refresh },
  );
}

export function useCrewSettings() {
  return useSupabaseQuery<CrewSettings>([...KEY, 'settings'], () => cdb.from('crew_settings').select('*').eq('id', true).single() as never, { staleTime: 30_000 });
}

/** The owner's dismissals as the database has them, and how to save one or take it back (the screens call these from useDismissed). A failed save is simply not saved: the browser still remembers it. */
export function useServerDismissals() {
  const q = useCrewSettings();
  const qc = useQueryClient();
  const refresh = () => { void qc.invalidateQueries({ queryKey: [...KEY, 'settings'] }); };
  return {
    server: q.data?.dismissed_ids,
    ready: !!q.data,
    save: (ids: string[]) => { void Promise.resolve(cdb.rpc('crew_dismiss_items', { p_ids: ids }) as never).then(refresh, () => undefined); },
    restore: (id: string) => { void Promise.resolve(cdb.rpc('crew_restore_item', { p_id: id }) as never).then(refresh, () => undefined); },
  };
}

export function useCliqConnections() {
  return useSupabaseQuery<CliqConnection[]>([...KEY, 'cliq-connections'], () => cdb.from('agent_connections').select('id, name, kind, status, config').eq('kind', 'cliq').order('name') as never, { staleTime: 60_000 });
}

export function useSetOfficeViewers() {
  const refresh = useRefresh();
  return useSupabaseMutation<string[], string[]>((ids) => cdb.rpc('crew_set_office_viewers', { p_ids: ids }) as never, { onSuccess: refresh });
}

/** The owner's inbox, polled; shared with the Messages tab through the same query key. `enabled` is false for everyone but the owner (no queries are made). */
export function useCrewInbox(enabled: boolean) {
  return useSupabaseQuery<CrewMessage[]>(k.messages(), () => withoutSideLines(cdb.from('crew_messages').select('*').eq('viewer_chat', false).or('to_owner.eq.true,from_agent.is.null').order('created_at', { ascending: false }).limit(150)), { enabled, staleTime: 10_000, refetchInterval: 20_000 });
}

/** What is waiting on the owner: messages from the executives he has not read, and proposals to decide. */
export function useCrewAttention(enabled: boolean) {
  const inbox = useCrewInbox(enabled);
  const waiting = useSupabaseQuery<CrewProposal[]>(k.proposals('waiting'), () => cdb.from('crew_proposals').select('*').in('status', GROUPS.waiting).order('created_at', { ascending: true }).limit(200) as never, { enabled, staleTime: 10_000, refetchInterval: 20_000 });
  const unread = (inbox.data ?? []).filter((m) => m.to_owner && !m.read_at && m.from_agent !== null);
  // a proposal the owner challenged is with the agent until it answers: it does not count as waiting for him
  const waitingCount = (waiting.data ?? []).filter((p) => challengeState(p, inbox.data ?? []).state !== 'with_agent').length;
  return { unread, unreadCount: unread.length, waitingCount, total: unread.length + waitingCount };
}

export function useCrewMistakes(agentId: string | null) {
  return useSupabaseQuery<CrewMistake[]>([...KEY, 'mistakes', agentId ?? ''], () => cdb.from('crew_mistakes').select('*').eq('agent_id', agentId!).order('created_at', { ascending: false }).limit(20) as never, { enabled: !!agentId, staleTime: 20_000 });
}

export function useLogMistake() {
  const refresh = useRefresh();
  return useSupabaseMutation<string, { agentId: string; kind: string; note: string }>((v) => cdb.rpc('crew_log_mistake', { p_target: v.agentId, p_kind: v.kind, p_note: v.note.trim() }) as never, { onSuccess: refresh });
}

export function useRetireAgent() {
  const refresh = useRefresh();
  return useSupabaseMutation<{ retired: string }, { agentId: string; reason: string }>((v) => cdb.rpc('crew_retire_agent', { p_agent: v.agentId, p_reason: v.reason.trim() }) as never, { onSuccess: refresh });
}

/** Every message in the team channel: the executives to you, to each other, and yours to them (the owner reads them all). */
export function useCrewChannel() {
  return useSupabaseQuery<CrewMessage[]>([...KEY, 'channel'], () => withoutSideLines(cdb.from('crew_messages').select('*').eq('viewer_chat', false).order('created_at', { ascending: false }).limit(300)), { staleTime: 8_000, refetchInterval: 15_000 });
}

// ── Meetings (owner only: the database lets nobody else read or change them) ──────────────────────────────────────────────────────────────────
const LIVE_POLL = 5_000;

/** Every meeting, newest first. Polled every 5 s while one is running, every 30 s otherwise. */
export function useCrewMeetings(enabled = true) {
  return useSupabaseQuery<CrewMeeting[]>([...KEY, 'meetings'], () => cdb.from('crew_meetings').select('*').order('created_at', { ascending: false }).limit(50) as never, {
    enabled, staleTime: 3_000, refetchInterval: (q) => ((q.state.data ?? []).some((m) => m.status !== 'closed') ? LIVE_POLL : 30_000),
  });
}

export function useCrewMeetingMembers(meetingId: string | null, live: boolean) {
  return useSupabaseQuery<CrewMeetingMember[]>([...KEY, 'meeting-members', meetingId ?? ''], () => cdb.from('crew_meeting_members').select('*').eq('meeting_id', meetingId!) as never, { enabled: !!meetingId, staleTime: 3_000, refetchInterval: live ? LIVE_POLL : false });
}

/** The transcript of one meeting, oldest first: what the agents said and what the owner said. Polled every 5 s while the meeting is running. */
export function useCrewMeetingLines(meetingId: string | null, live: boolean) {
  return useSupabaseQuery<CrewMessage[]>([...KEY, 'meeting-lines', meetingId ?? ''], () => cdb.from('crew_messages').select('*').eq('meeting_id', meetingId!).order('created_at', { ascending: true }).limit(300) as never, { enabled: !!meetingId, staleTime: 3_000, refetchInterval: live ? LIVE_POLL : false });
}

export function useCallMeeting() {
  const refresh = useRefresh();
  return useSupabaseMutation<string, { topic: string; brief: string; agents: string[]; chair: string }>(
    (v) => cdb.rpc('crew_meeting_call', { p_topic: v.topic.trim(), p_brief: v.brief.trim(), p_agents: v.agents, p_chair: v.chair }) as never,
    { onSuccess: refresh },
  );
}

export function useMeetingSay() {
  const refresh = useRefresh();
  return useSupabaseMutation<string, { meetingId: string; body: string }>((v) => cdb.rpc('crew_meeting_say', { p_meeting: v.meetingId, p_body: v.body.trim() }) as never, { onSuccess: refresh });
}

export function useMeetingEnd() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string>((meetingId) => cdb.rpc('crew_meeting_end', { p_meeting: meetingId }) as never, { onSuccess: refresh });
}

/** What agents may do on their own, inside limits the owner sets (today: post to the team in a Cliq channel). Owner-only (the database hides it from everyone else). */
export function useStandingPermissions() {
  return useSupabaseQuery<StandingPermission[]>([...KEY, 'standing'], () => cdb.from('crew_standing_permissions').select('*').order('created_at') as never, { staleTime: 15_000 });
}

/** The latest posts agents made (or tried to make) under a standing permission. */
export function useCliqPostLog() {
  return useSupabaseQuery<CliqPostLogRow[]>([...KEY, 'cliq-post-log'], () => cdb.from('crew_cliq_posts').select('*').order('created_at', { ascending: false }).limit(30) as never, { staleTime: 10_000, refetchInterval: 30_000 });
}

/** The latest looks agents took at the permitted channel (op cliq_read). */
export function useCliqReadLog() {
  return useSupabaseQuery<CliqReadLogRow[]>([...KEY, 'cliq-read-log'], () => cdb.from('crew_cliq_reads').select('*').order('created_at', { ascending: false }).limit(15) as never, { staleTime: 10_000, refetchInterval: 30_000 });
}

export function useSetStandingPermission() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, { agent: string; connection: string | null; enabled: boolean; max: number; kinds: string[] }>(
    (v) => cdb.rpc('crew_set_standing_permission', { p_agent: v.agent, p_connection: v.connection, p_enabled: v.enabled, p_max: v.max, p_kinds: v.kinds }) as never,
    { onSuccess: refresh },
  );
}

/** Which agents may use Zoho Sheet, Docs and Meeting (by slug). Owner-only (the database hides it from everyone else). */
export function useOfficeToolSlugs() {
  return useSupabaseQuery<string[]>([...KEY, 'office-tool-slugs'], async () => {
    const r = await cdb.from('crew_office_tool_slugs').select('slug').order('slug');
    return { data: ((r.data ?? []) as { slug: string }[]).map((x) => x.slug), error: r.error } as never;
  }, { staleTime: 15_000 });
}

export function useSetOfficeToolSlugs() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string[]>((slugs) => cdb.rpc('crew_set_office_agents', { p_slugs: slugs }) as never, { onSuccess: refresh });
}

/** The owner picks the one Zoho Cliq connection the team agents post through (every standing permission follows). */
export function useSetCliqConnection() {
  const refresh = useRefresh();
  return useSupabaseMutation<null, string>((connection) => cdb.rpc('crew_set_cliq_connection', { p_connection: connection }) as never, { onSuccess: refresh });
}

/** "Send a test post": one clearly marked line from that agent, through the same rules and the same log as a real post (edge function crew-cliq-test, owner only). */
export function useSendTestPost() {
  const refresh = useRefresh();
  return useSupabaseMutation<{ ok: boolean; error?: string }, string>(async (agentId) => {
    const { data, error } = await cdb.functions.invoke('crew-cliq-test', { body: { agent_id: agentId } });
    if (error) throw new Error('The test post could not be sent');
    return data as { ok: boolean; error?: string };
  }, { onSuccess: refresh });
}

/** The kill switch: every standing permission off, now. */
export function useStandingKillAll() {
  const refresh = useRefresh();
  return useSupabaseMutation<number, void>(() => cdb.rpc('crew_standing_kill_all') as never, { onSuccess: refresh });
}

// ── Visitors: people the owner let into the Office can see the executives and ask them questions, nothing more ──────────────────────────────────
/** True for the company owner only. The visitor panel shows the owner every conversation and a visitor only the chat. */
export function useIsCrewOwner() {
  return useSupabaseQuery<boolean>([...KEY, 'is-owner'], () => cdb.rpc('crew_is_company_owner') as never, { staleTime: 5 * 60_000 });
}

/** One viewer's conversation with one executive, polled every 6 s while it is open. `waiting`: the last line is theirs and the executive has not answered yet. */
export function useVisitorThread(agentId: string | null) {
  return useSupabaseQuery<VisitorThread>([...KEY, 'visitor-thread', agentId ?? ''], () => cdb.rpc('crew_viewer_thread', { p_agent: agentId }) as never, { enabled: !!agentId, staleTime: 3_000, refetchInterval: 6_000 });
}

export function useVisitorSay() {
  const qc = useQueryClient();
  return useSupabaseMutation<{ id: string; woken: boolean }, { agentId: string; body: string }>(
    (v) => cdb.rpc('crew_viewer_say', { p_agent: v.agentId, p_body: v.body.trim() }) as never,
    { onSuccess: (_d, v) => { void qc.invalidateQueries({ queryKey: [...KEY, 'visitor-thread', v.agentId] }); } },
  );
}

/** For the owner: every visitor conversation, newest first (the database lets nobody else read the other people's). */
export function useVisitorConversations(enabled: boolean) {
  return useSupabaseQuery<CrewMessage[]>([...KEY, 'visitor-conversations'], () => cdb.from('crew_messages').select('*').eq('viewer_chat', true).order('created_at', { ascending: false }).limit(300) as never, { enabled, staleTime: 8_000, refetchInterval: 15_000 });
}

/** Names for a few profile ids (the owner can read them; used to label who asked). */
export function usePeopleNames(ids: string[]) {
  const key = [...ids].sort();
  return useSupabaseQuery<{ id: string; full_name: string | null }[]>([...KEY, 'people-names', ...key], () => cdb.from('profiles').select('id, full_name').in('id', key) as never, { enabled: key.length > 0, staleTime: 5 * 60_000 });
}
