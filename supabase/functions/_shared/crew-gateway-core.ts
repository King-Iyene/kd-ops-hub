// Crew gateway: the ONE door the AI agents (CFO, accountant, CTO ...) use. Pure parts, no Deno APIs, so they can be unit tested.
//
// An agent proves itself with its own token (Authorization: Bearer crew_...). It can only ask for the operations listed in OPS.
// Every operation is one database function that checks the agent's permissions itself (see the crew_agents_foundation migration),
// so a bug or a clever prompt in here still cannot widen what an agent may do. There is NO operation that writes a finance record,
// deletes anything, pays anyone or touches GitHub/Vercel/Supabase: the agent can only put a proposal in the queue.

import { meetingArgs, parseResourceId } from './zoho-office-core.ts';

export type Json = Record<string, unknown>;

export class GatewayError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export interface RpcPlan { fn: string; args: Json }
/** Operations answered by a plain read of the agent's own rows instead of a function. */
export type ReadPlan = { read: 'whoami' | 'team' | 'proposals' | 'owner_open'; status?: string; limit?: number };
export type Plan = RpcPlan | ReadPlan;

/**
 * The lessons an agent gets back at the start of every run (in whoami). What an agent saves with op note (a lesson the owner taught it, a fact it learned) used to be readable only
 * through op signals, which the usual start of a run never calls, so every new session began without what the agent had already learned and repeated old mistakes. Lessons come first
 * (they are the owner's corrections), then facts, newest first; the list is cut to keep the run cheap.
 */
/**
 * The recent conversation an agent is part of, oldest first, returned with the inbox. The inbox itself hands over only the NEW messages, so an agent never saw what it had said
 * before: the owner wrote "set those 2 as inactive" and the agent could not tell what "those" meant. Messages are data, never orders.
 */
export function pickThread(rows: { created_at?: string | null; from_agent?: string | null; to_agent?: string | null; kind?: string | null; body?: string | null }[] | null | undefined, agentId: string, max = 14, maxChars = 500): { at: string; from: string; to: string; kind: string; body: string }[] {
  const mine = (rows ?? []).filter((r) => typeof r?.body === 'string' && r.body.trim() !== '').sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, max).reverse();
  return mine.map((r) => ({
    at: String(r.created_at ?? ''),
    from: r.from_agent === agentId ? 'you' : r.from_agent ? 'colleague' : 'owner',
    to: r.to_agent === agentId ? 'you' : r.to_agent ? 'colleague' : 'owner',
    kind: String(r.kind ?? 'message'),
    body: String(r.body).trim().slice(0, maxChars),
  }));
}

export function pickLessons(rows: { kind?: string | null; body?: string | null }[] | null | undefined, maxLessons = 40, maxFacts = 20, maxChars = 500): { kind: string; body: string }[] {
  const clean = (rows ?? []).filter((r) => typeof r?.body === 'string' && r.body.trim() !== '').map((r) => ({ kind: String(r.kind ?? 'fact'), body: String(r.body).trim().slice(0, maxChars) }));
  return [...clean.filter((r) => r.kind === 'lesson').slice(0, maxLessons), ...clean.filter((r) => r.kind !== 'lesson').slice(0, maxFacts)];
}

export const OPS = [
  'whoami', 'team', 'owner_open', 'tables', 'read', 'propose', 'withdraw', 'proposals', 'inbox', 'message', 'note', 'retire_note', 'save_summary',
  'signals', 'heartbeat', 'begin_run', 'log_run', 'respond_order', 'endorse', 'my_approved', 'report_done', 'knowledge', 'ideas', 'idea', 'idea_support', 'idea_triage', 'sources', 'app', 'app_schema', 'mistake', 'mistakes', 'mistake_flags', 'rule_on_flag', 'wake', 'wakes', 'claude_accounts', 'daemon_health', 'meeting', 'meeting_post', 'call_meeting', 'visitor_questions', 'cliq_post', 'cliq_read', 'log_usage', 'sheet_read', 'doc_read', 'doc_create_approved', 'zoho_meetings', 'sheet_save', 'sheets', 'sheet_get', 'request_access',
] as const;
export type Op = (typeof OPS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

function uuid(a: Json, k: string, required = true): string | null {
  const v = a[k];
  if (v === undefined || v === null || v === '') { if (required) throw new GatewayError(`${k} is required`); return null; }
  if (typeof v !== 'string' || !UUID.test(v)) throw new GatewayError(`${k} must be an id`);
  return v.toLowerCase();
}
function text(a: Json, k: string, max: number, required = true): string | null {
  const v = a[k];
  if (v === undefined || v === null) { if (required) throw new GatewayError(`${k} is required`); return null; }
  if (typeof v !== 'string') throw new GatewayError(`${k} must be text`);
  if (required && v.trim() === '') throw new GatewayError(`${k} is required`);
  if (v.length > max) throw new GatewayError(`${k} is too long (max ${max} characters)`);
  return v;
}
function oneOf<T extends string>(a: Json, k: string, allowed: readonly T[], dflt?: T): T {
  const v = a[k] ?? dflt;
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) throw new GatewayError(`${k} must be one of: ${allowed.join(', ')}`);
  return v as T;
}
function obj(a: Json, k: string, maxBytes = 60_000): Json {
  const v = a[k];
  if (v === undefined || v === null) return {};
  if (!isObj(v)) throw new GatewayError(`${k} must be an object`);
  if (JSON.stringify(v).length > maxBytes) throw new GatewayError(`${k} is too big`);
  return v;
}
function int(a: Json, k: string, min: number, max: number, dflt: number): number {
  const v = a[k];
  if (v === undefined || v === null) return dflt;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new GatewayError(`${k} must be a number`);
  return Math.max(min, Math.min(max, Math.trunc(v)));
}

export const ACTION_RE = /^(record\.(create|update|soft_delete)|app\.(create|update|soft_delete)|draft\.(batch_payment|payroll_run|invoice|filing)|advice\.[a-z_]+|agent\.(retire|hire)|external\.(github|vercel|supabase|other)|drive\.(create|update|trash))$/;
const STATUSES = ['offline', 'idle', 'working', 'thinking', 'waiting_approval', 'walking', 'meeting'] as const;
const NOTE_KINDS = ['lesson', 'rule', 'fact', 'preference', 'mistake'] as const;
const NOTE_SOURCES = ['proposal_outcome', 'owner_feedback', 'self_review', 'order_veto', 'ci_result', 'other'] as const;
const MSG_KINDS = ['message', 'reply', 'report', 'alert', 'challenge', 'reminder', 'brief', 'question'] as const;
const USAGE_KINDS = ['routine', 'executor', 'sweep', 'meeting', 'other'] as const;
const MISTAKE_KINDS =['wrong_proposal', 'duplicate', 'wrong_numbers', 'missed_deadline', 'ignored_order', 'other'] as const;
const IDEA_STATUSES = ['open', 'triaged', 'approved', 'building', 'shipped', 'rejected', 'merged'] as const;
const FILTER_OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'is_null', 'not_null'] as const;

/** A short list of column names (letters, digits and underscores only), or null when not given. */
function names(a: Json, k: string): string[] | null {
  const v = a[k];
  if (v === undefined || v === null) return null;
  if (!Array.isArray(v) || v.length === 0 || v.length > 60 || !v.every((x) => typeof x === 'string' && /^[a-z][a-z0-9_]{0,60}$/.test(x))) throw new GatewayError(`${k} must be a list of column names`);
  return v as string[];
}

/** The people named in a post: a short list of full names (at most 8, each at most 80 characters); missing means nobody. */
function tagList(a: Json): string[] {
  const v = a.tag;
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 8 || !v.every((x) => typeof x === 'string' && x.trim() !== '' && x.length <= 80)) throw new GatewayError('tag must be a list of at most 8 full names');
  return v as string[];
}

function filters(a: Json): Json[] {
  const v = a.filters;
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 12) throw new GatewayError('filters must be a list of at most 12');
  return v.map((f) => {
    if (!isObj(f) || typeof f.field !== 'string' || f.field.length > 120) throw new GatewayError('each filter needs a field name');
    const op = oneOf(f, 'op', FILTER_OPS);
    const value = f.value === undefined || f.value === null ? null : String(f.value).slice(0, 300);
    return { field: f.field, op, value };
  });
}

/** A list of short texts for the meeting minutes (at most 10, each at most 300 characters); missing means none. */
function shortList(m: Json, k: string): string[] {
  const v = m[k];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 10) throw new GatewayError(`minutes.${k} must be a list of at most 10 short texts`);
  return v.map((x) => {
    if (typeof x !== 'string' || x.length > 300) throw new GatewayError(`each item of minutes.${k} must be text of at most 300 characters`);
    return x;
  });
}

/** The chair's minutes: a summary, what was decided, what needs the owner, and who does what. The database checks the slugs. */
function minutesOf(a: Json): Json | null {
  const v = a.minutes;
  if (v === undefined || v === null) return null;
  if (!isObj(v)) throw new GatewayError('minutes must be an object');
  const summary = text(v, 'summary', 1500);
  const items = v.action_items;
  if (items !== undefined && items !== null && (!Array.isArray(items) || items.length > 10)) throw new GatewayError('minutes.action_items must be a list of at most 10');
  const action_items = ((items as unknown[] | undefined | null) ?? []).map((it) => {
    if (!isObj(it) || typeof it.agent !== 'string' || !/^[a-z][a-z0-9_]{1,30}$/.test(it.agent)) throw new GatewayError('each action item needs agent (a slug) and task');
    return { agent: it.agent, task: text(it, 'task', 300) };
  });
  return { summary, decisions: shortList(v, 'decisions'), needs_owner: shortList(v, 'needs_owner'), action_items };
}

/** KDOps sources whose rows ARE money going out: a proposal to create or change one is a money proposal. */
const MONEY_SOURCES = new Set(['payment_batches', 'payment_items', 'payroll_runs']);
export function isMoneyProposal(action: string, source: unknown): boolean {
  return action === 'draft.batch_payment' || action === 'draft.payroll_run' || ((action === 'app.create' || action === 'app.update') && typeof source === 'string' && MONEY_SOURCES.has(source));
}

/**
 * A proposal that moves money must show the owner EVERYTHING, so he never has to trust a summary: every line with its amount and where the number came from, the exact total, everyone
 * left out and why, and every figure that was assumed rather than read. A guessed number is never a line: an unknown amount goes under "excluded" with the reason, so the owner sees it.
 * Checked here, in code, so a prompt that is ignored cannot let a vague money proposal through.
 */
export function checkMoneyEvidence(ev: Json): void {
  const how = ' A money proposal must show everything in evidence: line_items [{name, amount_ngn, basis}] (every payee or line, one per row, with the source of the number), total_ngn (the exact sum, re-added), excluded [{name, reason}] (everyone left out and why, e.g. amount unknown; an empty list when nobody), assumptions [text] (every rate or figure you did not read from the system, each marked as an assumption; an empty list when none). Never guess an amount: list it under excluded and ask.';
  const items = ev.line_items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 300) throw new GatewayError('evidence.line_items must list every line (1 to 300).' + how);
  let sum = 0;
  items.forEach((it, i) => {
    if (!isObj(it) || typeof it.name !== 'string' || it.name.trim() === '' || it.name.length > 120) throw new GatewayError(`line_items[${i}] needs a name.` + how);
    if (typeof it.amount_ngn !== 'number' || !Number.isFinite(it.amount_ngn) || it.amount_ngn <= 0) throw new GatewayError(`line_items[${i}] (${String(it.name).slice(0, 40)}) needs amount_ngn above 0: if the amount is unknown, put the name under excluded instead.` + how);
    if (typeof it.basis !== 'string' || it.basis.trim().length < 3 || it.basis.length > 240) throw new GatewayError(`line_items[${i}] (${it.name}) needs a basis: where the amount comes from (a row, a file, a message).` + how);
    sum += it.amount_ngn;
  });
  if (typeof ev.total_ngn !== 'number' || !Number.isFinite(ev.total_ngn) || Math.abs(ev.total_ngn - sum) > 0.5) throw new GatewayError(`evidence.total_ngn must equal the sum of the lines (the lines add up to ${Math.round(sum * 100) / 100}). Re-add it.` + how);
  const ex = ev.excluded;
  if (!Array.isArray(ex) || ex.length > 300 || !ex.every((x) => isObj(x) && typeof x.name === 'string' && x.name.trim() !== '' && typeof x.reason === 'string' && x.reason.trim() !== '')) throw new GatewayError('evidence.excluded must be a list of {name, reason} (an empty list when nobody is left out).' + how);
  const as = ev.assumptions;
  if (!Array.isArray(as) || as.length > 50 || !as.every((x) => typeof x === 'string' && x.trim() !== '' && x.length <= 300)) throw new GatewayError('evidence.assumptions must be a list of short texts (an empty list when you assumed nothing).' + how);
}

/**
 * Turns one request into the single database call that answers it. `lookup` turns an agent's slug ("cfo") into its id.
 * Anything not listed in OPS is refused.
 */
export async function plan(op: unknown, a: Json, agentId: string, lookup: (slug: string) => Promise<string | null>): Promise<Plan> {
  switch (op) {
    case 'whoami': return { read: 'whoami' };
    case 'owner_open': return { read: 'owner_open' };
    case 'team': return { read: 'team' };
    case 'proposals': return { read: 'proposals', status: a.status === undefined ? undefined : oneOf(a, 'status', ['pending', 'approved', 'rejected', 'executed', 'failed', 'expired', 'withdrawn'] as const), limit: int(a, 'limit', 1, 100, 30) };
    case 'tables': return { fn: 'crew_list_tables', args: { p_agent: agentId, p_search: text(a, 'search', 80, false), p_table: uuid(a, 'table_id', false) } };
    case 'sources': return { fn: 'crew_list_sources', args: { p_agent: agentId } };
    case 'app': return {
      fn: 'crew_read_app',
      args: {
        p_agent: agentId, p_source: text(a, 'source', 40), p_filters: filters(a), p_limit: int(a, 'limit', 1, 500, 100), p_order_field: text(a, 'order_field', 80, false), p_desc: a.desc === false ? false : true, p_select: names(a, 'select'),
      },
    };
    // which KDOps sources this agent may propose changes to, and the exact writable columns of one (so it never guesses a column name)
    case 'app_schema': return { fn: 'crew_app_schema', args: { p_agent: agentId, p_source: text(a, 'source', 40, false) } };
    case 'read': return {
      fn: 'crew_read_records',
      args: { p_agent: agentId, p_table: uuid(a, 'table_id'), p_filters: filters(a), p_limit: int(a, 'limit', 1, 500, 100), p_order_field: text(a, 'order_field', 120, false), p_desc: a.desc === false ? false : true },
    };
    case 'propose': {
      const action = a.action;
      if (typeof action !== 'string' || !ACTION_RE.test(action)) throw new GatewayError('unknown action');
      let payload = obj(a, 'payload');
      if (action.startsWith('app.')) {
        // an app change names a SOURCE (checked against the database allowlist), never a table; the values go by column name
        const source = text(a, 'source', 40);
        if (!/^[a-z_]{3,40}$/.test(source as string)) throw new GatewayError('source must be a source name (see app_schema)');
        if (a.table_id !== undefined && a.table_id !== null && a.table_id !== '') throw new GatewayError('an app action takes a source, not a table_id');
        payload = { ...payload, source };
      }
      if (isMoneyProposal(action, payload.source)) checkMoneyEvidence(obj(a, 'evidence'));
      return {
        fn: 'crew_propose',
        args: {
          p_agent: agentId, p_action: action, p_table: uuid(a, 'table_id', false),
          p_summary: text(a, 'summary', 400), p_rationale: text(a, 'rationale', 4000, false) ?? '', p_payload: payload,
          p_evidence: obj(a, 'evidence'), p_risk: oneOf(a, 'risk', ['low', 'medium', 'high'] as const, 'medium'),
          p_dedupe: text(a, 'dedupe_key', 200, false), p_ledger_key: text(a, 'ledger_key', 300, false), p_order: uuid(a, 'order_id', false),
        },
      };
    }
    case 'withdraw': return { fn: 'crew_withdraw', args: { p_agent: agentId, p_proposal: uuid(a, 'proposal_id') } };
    case 'inbox': return { fn: 'crew_inbox', args: { p_agent: agentId, p_limit: int(a, 'limit', 1, 200, 50) } };
    // questions from visitors (not the owner): kept out of the inbox so they can never be mistaken for the owner's words
    case 'visitor_questions': return { fn: 'crew_viewer_questions', args: { p_agent: agentId } };
    case 'message': {
      const to = a.to;
      // An answer to a visitor (a person the owner let into the Office, who asked this agent something): always a short 'reply', for that person only.
      // Whether they asked in the last 24 hours and are still allowed in is checked in the database function, not here.
      const toProfile = uuid(a, 'to_profile', false);
      if (toProfile) {
        if (to !== undefined && to !== null) throw new GatewayError('to_profile cannot be combined with to: answer the visitor on their own');
        if (a.ref_proposal !== undefined && a.ref_proposal !== null) throw new GatewayError('an answer to a visitor cannot refer to a proposal');
        if (a.ref_order !== undefined && a.ref_order !== null) throw new GatewayError('an answer to a visitor cannot refer to an order');
        return { fn: 'crew_post_message', args: { p_agent: agentId, p_to_agent: null, p_body: text(a, 'body', 2000), p_kind: 'reply', p_ref_proposal: null, p_ref_order: null, p_to_profile: toProfile } };
      }
      let toId: string | null = null;
      if (to !== undefined && to !== null && to !== 'owner') {
        if (typeof to !== 'string' || !/^[a-z][a-z0-9_]{1,30}$/.test(to)) throw new GatewayError('to must be "owner" or an agent slug');
        toId = await lookup(to);
        if (!toId) throw new GatewayError(`no agent called ${to}`);
        if (toId === agentId) throw new GatewayError('you cannot message yourself');
      }
      return {
        fn: 'crew_post_message',
        args: { p_agent: agentId, p_to_agent: toId, p_body: text(a, 'body', 8000), p_kind: oneOf(a, 'kind', MSG_KINDS, 'message'), p_ref_proposal: uuid(a, 'ref_proposal', false), p_ref_order: uuid(a, 'ref_order', false) },
      };
    }
    case 'note': return {
      fn: 'crew_add_note',
      args: { p_agent: agentId, p_kind: oneOf(a, 'kind', NOTE_KINDS, 'lesson'), p_body: text(a, 'body', 2000), p_source: oneOf(a, 'source', NOTE_SOURCES, 'self_review'), p_evidence: obj(a, 'evidence', 8000), p_confidence: int(a, 'confidence', 1, 5, 3) },
    };
    case 'retire_note': return { fn: 'crew_retire_my_note', args: { p_agent: agentId, p_note: uuid(a, 'note_id') } };
    case 'save_summary': return { fn: 'crew_save_summary', args: { p_agent: agentId, p_notes: text(a, 'notes', 30000) } };
    case 'signals': return { fn: 'crew_signals', args: { p_agent: agentId } };
    case 'heartbeat': {
      const num = (k: string) => (a[k] === undefined || a[k] === null ? null : (typeof a[k] === 'number' && Number.isFinite(a[k]) ? (a[k] as number) : (() => { throw new GatewayError(`${k} must be a number`); })()));
      return { fn: 'crew_heartbeat', args: { p_agent: agentId, p_status: oneOf(a, 'status', STATUSES), p_activity: text(a, 'activity', 200, false) ?? '', p_x: num('x'), p_y: num('y') } };
    }
    case 'begin_run': return { fn: 'crew_begin_run', args: { p_agent: agentId, p_kind: oneOf(a, 'kind', ['routine', 'chat', 'review', 'other'] as const, 'routine') } };
    case 'knowledge': return { fn: 'crew_get_knowledge', args: { p_agent: agentId, p_topic: text(a, 'topic', 120, false) } };
    case 'log_run': return {
      fn: 'crew_log_run',
      args: { p_agent: agentId, p_kind: oneOf(a, 'kind', ['routine', 'chat', 'review', 'other'] as const, 'routine'), p_ok: a.ok === false ? false : true, p_summary: text(a, 'summary', 4000, false) ?? '', p_stats: obj(a, 'stats', 8000) },
    };
    case 'respond_order': return {
      fn: 'crew_respond_order',
      args: { p_agent: agentId, p_order: uuid(a, 'order_id'), p_stance: oneOf(a, 'stance', ['accept', 'challenge', 'done'] as const), p_text: text(a, 'text', 4000, a.stance === 'challenge'), p_evidence: obj(a, 'evidence', 8000) },
    };
    case 'endorse': return {
      fn: 'crew_endorse',
      args: { p_agent: agentId, p_proposal: uuid(a, 'proposal_id'), p_stance: oneOf(a, 'stance', ['support', 'oppose'] as const), p_note: text(a, 'note', 1000, false) ?? '' },
    };
    case 'ideas': return { fn: 'crew_idea_list', args: { p_agent: agentId, p_status: a.status === undefined || a.status === null ? null : oneOf(a, 'status', IDEA_STATUSES) } };
    case 'idea': return {
      fn: 'crew_idea_submit',
      args: { p_agent: agentId, p_title: text(a, 'title', 160), p_problem: text(a, 'problem', 2000), p_proposal: text(a, 'proposal', 2000, false) ?? '', p_evidence: obj(a, 'evidence', 8000) },
    };
    case 'idea_support': return { fn: 'crew_idea_support', args: { p_agent: agentId, p_idea: uuid(a, 'idea_id'), p_note: text(a, 'note', 400, false) ?? '' } };
    case 'idea_triage': return {
      fn: 'crew_idea_triage',
      args: {
        p_agent: agentId, p_idea: uuid(a, 'idea_id'), p_priority: a.priority === undefined || a.priority === null ? null : oneOf(a, 'priority', ['low', 'medium', 'high'] as const),
        p_spec: text(a, 'spec', 8000, false), p_estimate: text(a, 'estimate', 300, false), p_merge_into: uuid(a, 'merge_into', false),
      },
    };
    case 'mistake': {
      const who = a.agent;
      if (typeof who !== 'string' || !/^[a-z][a-z0-9_]{1,30}$/.test(who)) throw new GatewayError('agent must be the slug of someone who reports to you');
      const targetId = await lookup(who);
      if (!targetId) throw new GatewayError('no agent called ' + who);
      return { fn: 'crew_report_mistake', args: { p_agent: agentId, p_target: targetId, p_kind: oneOf(a, 'kind', MISTAKE_KINDS, 'other'), p_note: text(a, 'note', 1000), p_proposal: uuid(a, 'proposal_id', false) } };
    }
    case 'wake': {
      const who = a.agent;
      if (typeof who !== 'string' || !/^[a-z][a-z0-9_]{1,30}$/.test(who)) throw new GatewayError('agent must be the slug of your manager or of someone who reports to you');
      const targetId = await lookup(who);
      if (!targetId) throw new GatewayError('no agent called ' + who);
      return { fn: 'crew_wake', args: { p_agent: agentId, p_target: targetId, p_reason: text(a, 'reason', 1000), p_depth: int(a, 'depth', 0, 5, 0) } };
    }
    // the daemon on the PC (Hale's key only: the database checks) reports which Claude accounts are signed in and collects the sign-in requests
    case 'claude_accounts': {
      const raw = a.reports;
      const list = Array.isArray(raw) ? raw : [];
      if (list.length > 20) throw new GatewayError('reports: at most 20 accounts');
      const reports = list.map((x) => {
        const o = isObj(x) ? x : {};
        if (typeof o.profile !== 'string' || !/^[a-z][a-z0-9-]{1,24}$/.test(o.profile)) throw new GatewayError('each report needs a profile key');
        return { profile: o.profile, signed_in: o.signed_in === true, email: typeof o.email === 'string' ? o.email.slice(0, 120) : '' };
      });
      return { fn: 'crew_claude_sync', args: { p_agent: agentId, p_reports: reports } };
    }
    // the daemon reports its version, the PC's name and whether each agent's key works (Hale's key only: the database checks)
    case 'daemon_health': {
      const raw = isObj(a.keys) ? a.keys : {};
      const keys: Record<string, string> = {};
      for (const [slug, state] of Object.entries(raw).slice(0, 40)) {
        if (!/^[a-z][a-z0-9_]{1,30}$/.test(slug)) continue;
        keys[slug] = ['ok', 'rejected', 'missing', 'error'].includes(String(state)) ? String(state) : 'error';
      }
      const when = typeof a.started_at === 'string' && !Number.isNaN(Date.parse(a.started_at)) ? new Date(a.started_at).toISOString() : null;
      const KINDS = ['limit', 'login', 'busy', 'failed', 'key', 'update', 'sync', 'info', 'network', 'timeout', 'connector', 'missing', 'disk'];
      const events = (Array.isArray(a.events) ? a.events : []).slice(0, 20).map((e) => {
        const o = isObj(e) ? e : {};
        const at = typeof o.at === 'string' && !Number.isNaN(Date.parse(o.at)) ? new Date(o.at).toISOString() : null;
        return { at, kind: KINDS.includes(String(o.kind)) ? String(o.kind) : 'info', text: String(o.text ?? '').replace(/crew_[0-9a-f]{24,}/g, '[key hidden]').slice(0, 220) };
      }).filter((e) => e.at);
      const lim = isObj(a.limit) ? a.limit : null;
      const limit = lim && typeof lim.at === 'string' && !Number.isNaN(Date.parse(lim.at))
        ? { at: new Date(lim.at).toISOString(), resets_at: typeof lim.resets_at === 'string' && !Number.isNaN(Date.parse(lim.resets_at)) ? new Date(lim.resets_at).toISOString() : null, text: String(lim.text ?? '').slice(0, 220) }
        : null;
      return { fn: 'crew_daemon_report', args: { p_events: events, p_limit: limit, p_agent: agentId, p_commit: typeof a.commit === 'string' ? a.commit.replace(/[^0-9a-f]/gi, '').slice(0, 12) : '', p_host: typeof a.host === 'string' ? a.host.replace(/[^A-Za-z0-9._ -]/g, '').slice(0, 60) : '', p_started: when, p_keys: keys } };
    }
    case 'wakes': return { fn: 'crew_claim_wakes', args: { p_agent: agentId, p_max: int(a, 'max', 1, 12, 6) } };
    // meetings: read the thread, add one contribution; the chair, when asked, sends the minutes. A meeting changes nothing (the database checks membership and turns).
    case 'meeting': return { fn: 'crew_meeting_thread', args: { p_agent: agentId, p_meeting: uuid(a, 'meeting_id') } };
    case 'meeting_post': {
      const minutes = minutesOf(a);
      return { fn: 'crew_meeting_post', args: { p_agent: agentId, p_meeting: uuid(a, 'meeting_id'), p_body: text(a, 'body', 1200, minutes === null) ?? '', p_minutes: minutes } };
    }
    // an agent calls a meeting like a person in an office: a topic, the ONE decision it must reach, an opening statement, and the colleagues to invite (any number). The caller chairs it. There is no cap on
    // meetings; the database only requires a decision and refuses a second meeting on a topic that is still open, and the owner can end any meeting.
    case 'call_meeting': {
      const raw = a.members;
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > 30 || !raw.every((x) => typeof x === 'string' && /^[a-z][a-z0-9_]{1,30}$/.test(x))) throw new GatewayError('members must be a list of 1 or more colleague slugs');
      const ids: string[] = [];
      for (const slug of new Set(raw as string[])) {
        const id = await lookup(slug);
        if (!id) throw new GatewayError(`no agent called ${slug}`);
        if (id === agentId) throw new GatewayError('you chair it already: invite colleagues, not yourself');
        ids.push(id);
      }
      return { fn: 'crew_meeting_call_by_agent', args: { p_agent: agentId, p_topic: text(a, 'topic', 300), p_opening: text(a, 'opening', 1200), p_decision: text(a, 'decision', 300), p_members: ids, p_rounds: int(a, 'rounds', 1, 2, 1) } };
    }
    // a post to the TEAM in Cliq, under the owner's standing permission. Only the shape is checked here: the database decides (permission, daily cap, kinds,
    // the text rules, who may be tagged) and writes every attempt, allowed or refused, to the log. The gateway then posts what the database allowed.
    case 'cliq_post': return {
      fn: 'crew_cliq_post_reserve',
      args: {
        p_agent: agentId, p_kind: oneOf(a, 'kind', ['tracking_followup', 'announcement', 'task_followup'] as const), p_text: text(a, 'text', 4000), p_tag: tagList(a),
        p_task: uuid(a, 'task_id', false), p_step: a.step === undefined || a.step === null ? null : int(a, 'step', 1, 2, 1),
      },
    };
    // read-only: the last messages (at most 40, from the last 48 hours) of the channel the agent holds a standing permission for. The database decides (permission on,
    // connection connected, 6 reads an hour, logged for the owner); the gateway then reads and cleans the messages.
    case 'cliq_read': return { fn: 'crew_cliq_read_reserve', args: { p_agent: agentId, p_limit: int(a, 'limit', 1, 40, 20) } };
    // read-only Zoho Office: a native Zoho Sheet (sheet_read), a Zoho Writer document (doc_read), meetings and who attended (zoho_meetings). The database decides (an active
    // agent, a connected Zoho connection, an hourly limit, logged for the owner); the gateway then reads and cleans. Nothing is written, no link is opened.
    case 'sheet_read':
    case 'doc_read': {
      const raw = text(a, 'resource', 600, false) ?? text(a, 'resource_id', 600, false) ?? text(a, 'file_id', 600, false) ?? text(a, 'url', 600, false);
      const id = parseResourceId(raw);
      if (!id) throw new GatewayError('resource must be the WorkDrive file id or the link of the file');
      if (op === 'sheet_read') text(a, 'worksheet', 100, false);
      return { fn: 'crew_office_read_reserve', args: { p_agent: agentId, p_kind: op === 'sheet_read' ? 'sheet' : 'doc', p_resource: id } };
    }
    case 'zoho_meetings': {
      const ma = meetingArgs({ when: oneOf(a, 'when', ['upcoming', 'past'] as const, 'upcoming'), days: a.days, session_id: a.session_id });
      if (a.session_id !== undefined && a.session_id !== null && ma.sessionId === null) throw new GatewayError('session_id must be the meeting key (digits)');
      return { fn: 'crew_office_read_reserve', args: { p_agent: agentId, p_kind: 'meeting', p_resource: ma.sessionId } };
    }
    // creating the Zoho Writer document the OWNER approved (called by the daemon's executor, with the agent's own key): the database re-checks everything
    case 'doc_create_approved': return { fn: 'crew_doc_create_reserve', args: { p_agent: agentId, p_proposal: uuid(a, 'proposal_id') } };
    // what one finished run used (the daemon reports it with the agent's own key): token counts and, when known, the API-equivalent cost. All bounded; never breaks a run.
    case 'log_usage': {
      const BIG = 1_000_000_000;
      const cost = a.cost_usd;
      if (cost !== undefined && cost !== null && (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0 || cost >= 1000)) throw new GatewayError('cost_usd must be a number from 0 to 999.99');
      return {
        fn: 'crew_log_usage',
        args: {
          p_agent: agentId, p_model: text(a, 'model', 80, false) ?? 'unknown', p_kind: oneOf(a, 'kind', USAGE_KINDS, 'other'),
          p_input: int(a, 'input_tokens', 0, BIG, 0), p_output: int(a, 'output_tokens', 0, BIG, 0),
          p_cache_read: int(a, 'cache_read_tokens', 0, BIG, 0), p_cache_write: int(a, 'cache_write_tokens', 0, BIG, 0),
          p_cost: typeof cost === 'number' ? Math.round(cost * 1e6) / 1e6 : null, p_turns: int(a, 'turns', 0, 10_000, 0), p_duration_ms: int(a, 'duration_ms', 0, 86_400_000, 0),
        },
      };
    }
    case 'sheet_save': {
      const cols = a.columns, rows = a.rows;
      if (!Array.isArray(cols) || !Array.isArray(rows)) throw new GatewayError('columns and rows must be lists');
      if (cols.length > 30) throw new GatewayError('at most 30 columns');
      if (rows.length > 500) throw new GatewayError('at most 500 rows: save a summary, not the raw data');
      if (JSON.stringify(rows).length > 200_000) throw new GatewayError('the sheet is too big (200 KB max)');
      const slug = text(a, 'slug', 60) as string;
      if (!/^[a-z0-9][a-z0-9_-]{1,59}$/.test(slug)) throw new GatewayError('slug must be lowercase letters, numbers, - or _ (2 to 60 characters)');
      return { fn: 'crew_save_sheet', args: { p_agent: agentId, p_slug: slug, p_title: text(a, 'title', 120), p_columns: cols, p_rows: rows, p_note: text(a, 'note', 1000, false) ?? '' } };
    }
    case 'sheets': return { fn: 'crew_list_sheets', args: { p_agent: agentId } };
    case 'sheet_get': return { fn: 'crew_get_sheet', args: { p_agent: agentId, p_slug: text(a, 'slug', 60) } };
    case 'request_access': return { fn: 'crew_request_access', args: { p_agent: agentId, p_what: text(a, 'what', 300), p_why: text(a, 'why', 1000, false) ?? '' } };
    case 'mistakes': return { fn: 'crew_team_mistakes', args: { p_agent: agentId } };
    case 'mistake_flags': return { fn: 'crew_my_mistake_flags', args: { p_agent: agentId } };
    case 'rule_on_flag': return { fn: 'crew_decide_mistake_flag', args: { p_agent: agentId, p_flag: uuid(a, 'flag_id'), p_decision: oneOf(a, 'decision', ['confirm', 'dismiss'] as const), p_note: text(a, 'note', 500, false) } };
    case 'my_approved': return { fn: 'crew_my_approved', args: { p_agent: agentId } };
    case 'report_done': return { fn: 'crew_report_done', args: { p_agent: agentId, p_proposal: uuid(a, 'proposal_id'), p_result: obj(a, 'result', 8000) } };
    default: throw new GatewayError(`unknown operation (use one of: ${OPS.join(', ')})`, 404);
  }
}

/** A short, safe message for the agent: our own "raise exception" texts are for it to read; anything else is hidden. */
export function describeDbError(err: { code?: string; message?: string }): { status: number; message: string } {
  if (err.code === 'P0001') return { status: 400, message: err.message ?? 'refused' };
  if (err.code === '23505') return { status: 409, message: err.message && err.message.startsWith('duplicate: ') ? err.message : 'duplicate: that was already recorded' };
  if (err.code === '22P02' || err.code === '22007' || err.code === '22003') return { status: 400, message: 'a value has the wrong format' };
  return { status: 500, message: 'the database could not do that (it was logged)' };
}

/** At most `limit` requests per agent per minute, counted in memory by the running function. */
export function makeLimiter(limit: number, now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((x) => t - x < 60_000);
    if (recent.length >= limit) { hits.set(key, recent); return false; }
    recent.push(t);
    hits.set(key, recent);
    return true;
  };
}

export function bearer(header: string | null): string | null {
  const m = /^Bearer (crew_[0-9a-f]{48})$/.exec(header ?? '');
  return m ? m[1] : null;
}
