// The crew_* tables are newer than the generated database types, so the Crew screens talk to them through an untyped
// client. Every row shape the screens use is declared here.
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export const cdb = supabase as unknown as SupabaseClient;

/** The PC reports every 5 minutes, so it counts as gone only after 10 minutes of silence (the same as the "PC is not connected" banner). A shorter wait made every agent flip to Offline between two reports. */
export const PC_SILENT_AFTER_S = 600;
/** What the PC daemon last reported (only what the status needs). */
export interface RestHealth { reported?: boolean; seconds_ago?: number; limit?: unknown; agents?: { slug: string; state: string }[] }
/**
 * The resting status, kept steady on purpose. An active agent shows Idle (on and waiting). It shows Offline ONLY when the PC has been silent for 10 minutes (the PC is off, asleep
 * or the daemon stopped), or the agent is paused or retired. Working, thinking and the other live states are shown as they are. A rejected key or Claude's usage limit are shown
 * by the red banner on every Crew HQ screen, not by flipping the avatars. Nothing is known yet (the report has not loaded): the stored status is left alone.
 */
export function restingStatus<T extends { slug?: string; status: string; active?: boolean; paused?: boolean }>(rows: T[] | null | undefined, health: RestHealth | null | undefined): T[] {
  const list = rows ?? [];
  if (!health) return list;
  const pcUp = !!health.reported && typeof health.seconds_ago === 'number' && health.seconds_ago < PC_SILENT_AFTER_S;
  return list.map((a) => {
    if (a.status !== 'offline' && a.status !== 'idle') return a;
    const want = a.active !== false && !a.paused && pcUp ? 'idle' : 'offline';
    return a.status === want ? a : { ...a, status: want };
  });
}
export type CrewStatus = 'offline' | 'idle' | 'working' | 'thinking' | 'waiting_approval' | 'walking' | 'meeting';

export interface CrewAgent {
  id: string;
  slug: string;
  name: string;
  title: string;
  role: string;
  department: string;
  company: string;
  reports_to: string | null;
  status: CrewStatus;
  activity: string;
  last_seen_at: string | null;
  office_x: number | null;
  office_y: number | null;
  color: string;
  active: boolean;
  /** Who took over this agent's work once it left the team (set for merged agents). */
  successor_id?: string | null;
}

export interface CrewAgentPrivate {
  agent_id: string;
  persona: string;
  instructions: string;
  notes: string;
  model: string;
  effort?: string | null;   // low | medium | high | xhigh | max; null = not set
  claude_account?: string | null;   // the Claude account this agent uses; null = follow the active one
  advisor_model: string | null;
  allowed_actions: string[];
  max_pending: number;
  max_runs_per_day: number | null;
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed' | 'expired' | 'withdrawn';
export type Risk = 'low' | 'medium' | 'high';

export interface Endorsement { agent: string; stance: 'support' | 'oppose'; note: string; at: string }

export interface CrewProposal {
  id: string;
  agent_id: string;
  action: string;
  base_id: string | null;
  table_id: string | null;
  summary: string;
  rationale: string;
  evidence: Record<string, unknown>;
  payload: Record<string, unknown>;
  risk: Risk;
  status: ProposalStatus;
  requires_approver: 'owner' | 'manager_or_owner';
  endorsements: Endorsement[];
  decision_note: string | null;
  result: Record<string, unknown>;
  error: string | null;
  remind_count: number;
  created_at: string;
  decided_at: string | null;
  executed_at: string | null;
}

export type MessageKind = 'message' | 'reply' | 'report' | 'alert' | 'challenge' | 'reminder' | 'brief' | 'question';

export interface CrewMessage {
  id: string;
  thread_id: string;
  from_agent: string | null;
  to_agent: string | null;
  to_owner: boolean;
  kind: MessageKind;
  body: string;
  ref_proposal: string | null;
  ref_order: string | null;
  created_at: string;
  read_at: string | null;
  /** Set on a line said in a meeting (the Meetings tab shows those; the inbox and the team channel leave them out). Missing until the meetings migration has run. */
  meeting_id?: string | null;
  meeting_round?: number | null;
  /** Viewer chat: a person the owner let into the Office asking an executive (from_profile), or the executive answering them (to_profile). Never shown in the inbox. */
  viewer_chat?: boolean;
  /** Pictures the owner attached (saved in the private crew-attachments bucket). */
  attachments?: { path: string; name: string; type: string; w?: number; h?: number }[];
  from_profile?: string | null;
  to_profile?: string | null;
}

/** One line of a viewer's own conversation with one executive (what crew_viewer_thread returns). */
export interface VisitorLine { id: string; mine: boolean; body: string; at: string }
export interface VisitorThread { messages: VisitorLine[]; waiting: boolean }

export type MeetingStatus = 'open' | 'summarising' | 'closed';
export interface MeetingMinutes { summary: string; decisions: string[]; needs_owner: string[]; action_items: { agent: string; task: string }[] }
export interface CrewMeeting {
  id: string;
  topic: string;
  brief: string;
  chair_agent: string;
  called_by: string | null;
  /** set when a colleague (not the owner) called the meeting, and the one decision it must reach */
  called_by_agent?: string | null;
  decision_needed?: string | null;
  status: MeetingStatus;
  round: number;
  max_rounds: number;
  round_started_at: string;
  summarising_at: string | null;
  created_at: string;
  closed_at: string | null;
  minutes: MeetingMinutes | null;
}
export interface CrewMeetingMember { meeting_id: string; agent_id: string; spoke_round: number }

export type OrderStatus = 'given' | 'accepted' | 'challenged' | 'vetoed' | 'withdrawn' | 'done';

export interface CrewOrder {
  id: string;
  agent_id: string;
  text: string;
  status: OrderStatus;
  challenge: string | null;
  owner_response: string | null;
  created_at: string;
  responded_at: string | null;
  resolved_at: string | null;
}

export interface CrewNote {
  id: string;
  agent_id: string;
  kind: string;
  body: string;
  source: string;
  status: 'active' | 'retired';
  confidence: number;
  created_at: string;
}

export interface CrewKnowledge { topic: string; body: string; updated_at: string; updated_by_agent: string | null }

export interface CrewRun { id: string; agent_id: string; kind: string; started_at: string; finished_at: string | null; ok: boolean | null; summary: string }

export type IdeaStatus = 'open' | 'triaged' | 'approved' | 'building' | 'shipped' | 'rejected' | 'merged';
export interface IdeaSupporter { agent: string; department: string; note: string; at: string }
export interface CrewIdea {
  id: string;
  title: string;
  problem: string;
  proposal: string;
  requested_by: string | null;
  evidence: Record<string, unknown>;
  supporters: IdeaSupporter[];
  departments: string[];
  support_count: number;
  status: IdeaStatus;
  priority: 'low' | 'medium' | 'high';
  spec: string;
  estimate: string;
  owner_note: string | null;
  created_at: string;
}

export interface CrewSettings {
  id: true; cliq_enabled: boolean; cliq_connection_id: string | null; notify_profile_id: string | null; notify_kinds: MessageKind[]; owner_profile_id: string | null; office_viewers: string[]; updated_at: string;
  /** Approve, reject and reply from Cliq (off by default) and the one Cliq account that is obeyed. Missing until the migration has run. */
  cliq_commands_enabled?: boolean; cliq_owner_id?: string | null;
  /** Send to the owner as a direct message instead of a channel, and the last problem sending or reading in Cliq (plain words). Missing until the migration has run. */
  cliq_dm?: boolean; cliq_error?: string | null; cliq_error_at?: string | null;
  /** The question and card ids the owner dismissed ("Not needed"), kept in the database so they stay dismissed on every browser. Missing until the migration has run. */
  dismissed_ids?: string[];
}
export interface CliqConnection { id: string; name: string; kind: string; status?: string; config: { channel?: string; mode?: string } }

/** What an agent may do on its own inside limits the owner sets (see crew_standing_permissions). Today: post to the team in a Cliq channel. */
export type PostKindKey = 'tracking_followup' | 'announcement' | 'task_followup';
export interface StandingPermission {
  id: string; agent_id: string; kind: 'cliq_post'; connection_id: string | null; enabled: boolean; max_posts_per_day: number; allowed_kinds: PostKindKey[]; created_at: string; updated_at: string;
}
/** One look an agent took at the permitted channel (op cliq_read): who, which channel, how many messages, when. */
export interface CliqReadLogRow { id: string; agent_id: string; channel: string | null; message_count: number; status: 'reserved' | 'ok' | 'failed' | 'refused'; error: string | null; created_at: string }
/** One post an agent made (or tried to make) under a standing permission. */
export interface CliqPostLogRow {
  id: string; agent_id: string; kind: string; body: string; tagged: { person_id: string; name: string; tagged: boolean }[]; status: 'reserved' | 'sent' | 'failed' | 'refused'; error: string | null; created_at: string; sent_at: string | null;
}

export interface CrewMistake { id: string; agent_id: string; kind: string; note: string; created_at: string; reported_by_agent: string | null; reported_by_profile: string | null }
