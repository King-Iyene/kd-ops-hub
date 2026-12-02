// Crew gateway: the single door the AI agents use to read their allowed data, put proposals in the approval queue, talk and learn.
//
// Deploy: supabase functions deploy crew-gateway --no-verify-jwt   (an agent proves itself with its OWN token, not a user session)
//
// Request:  POST  Authorization: Bearer crew_<48 hex>   body {"op": "...", ...arguments}   (operations: see OPS in _shared/crew-gateway-core.ts)
// The token is checked against a hash in the database (crew_agent_by_token). Each operation is one database function that checks the
// agent's permissions again, so this file cannot widen them. There is no operation here that writes a finance record, deletes,
// pays, or touches GitHub, Vercel or Supabase: those need the owner's approval in the app and are applied by the database.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { GatewayError, bearer, describeDbError, makeLimiter, pickLessons, pickThread, plan, type Json } from '../_shared/crew-gateway-core.ts';
import { readReserve } from '../_shared/crew-post-core.ts';
import { postTeamMessage } from '../_shared/crew-post.ts';
import { READ_NOTE, READ_WINDOW_HOURS, readReadReserve } from '../_shared/crew-read-core.ts';
import { readTeamChannel } from '../_shared/crew-read.ts';
import { meetingArgs, readDocCreate, readOfficeReserve } from '../_shared/zoho-office-core.ts';
import { createDoc, readDoc, readMeetings, readSheet } from '../_shared/zoho-office.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const allowed = makeLimiter(90);

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'use POST' }, 405);
  const token = bearer(req.headers.get('authorization'));
  if (!token) return reply({ error: 'unauthorized' }, 401);
  const { data: agentId, error: authErr } = await db.rpc('crew_agent_by_token', { p_token: token });
  if (authErr || !agentId) return reply({ error: 'unauthorized' }, 401);
  if (!allowed(agentId as string)) return reply({ error: 'slow down: too many requests this minute' }, 429);

  let body: Json;
  try {
    const raw = await req.text();
    if (raw.length > 200_000) return reply({ error: 'request too big' }, 413);
    body = JSON.parse(raw);
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error('not an object');
  } catch { return reply({ error: 'send a JSON object' }, 400); }

  try {
    const lookup = async (slug: string) => {
      const { data } = await db.from('crew_agents').select('id').eq('slug', slug).eq('active', true).maybeSingle();
      return (data?.id as string | undefined) ?? null;
    };
    const p = await plan(body.op, body, agentId as string, lookup);

    if ('read' in p) {
      if (p.read === 'whoami') {
        const [{ data: a }, { data: priv }, { data: saved }] = await Promise.all([
          db.from('crew_agents').select('id, slug, name, title, role, department, company, reports_to, status, activity').eq('id', agentId).single(),
          db.from('crew_agent_private').select('persona, instructions, notes, model, advisor_model, allowed_actions, max_pending').eq('agent_id', agentId).single(),
          db.from('crew_notes').select('kind, body').eq('agent_id', agentId).eq('status', 'active').order('created_at', { ascending: false }).limit(120),
        ]);
        // the agent's own saved lessons and facts come back with who it is, so a new session starts with what it already learned (see pickLessons)
        // lessons FIRST: if a long reply is ever cut short, the end of it is lost, never what the agent has already learned
        return reply({ ok: true, lessons: pickLessons(saved), agent: a, ...priv });
      }
      if (p.read === 'owner_open') {
        // what is ALREADY waiting for the owner from anyone, so two agents never ask him the same thing: pending proposals, and what agents sent him in the last 24 hours
        const since = new Date(Date.now() - 24 * 3600_000).toISOString();
        const [{ data: team }, { data: props }, { data: msgs }] = await Promise.all([
          db.from('crew_agents').select('id, slug'),
          db.from('crew_proposals').select('id, agent_id, action, summary, created_at').eq('status', 'pending').order('created_at', { ascending: false }).limit(25),
          db.from('crew_messages').select('from_agent, kind, body, created_at').is('to_agent', null).not('from_agent', 'is', null).eq('viewer_chat', false).gte('created_at', since).order('created_at', { ascending: false }).limit(25),
        ]);
        const slug = new Map((team ?? []).map((t: { id: string; slug: string }) => [t.id, t.slug]));
        return reply({
          ok: true,
          note: 'This is what is already waiting for the owner. If a colleague already asked or proposed the same thing, do NOT ask again: message that colleague or wait.',
          pending_proposals: (props ?? []).map((x: { id: string; agent_id: string; action: string; summary: string; created_at: string }) => ({ id: x.id.slice(0, 8), by: slug.get(x.agent_id) ?? '?', action: x.action, summary: String(x.summary).slice(0, 160), at: x.created_at })),
          sent_to_owner_last_24h: (msgs ?? []).map((m: { from_agent: string; kind: string; body: string; created_at: string }) => ({ by: slug.get(m.from_agent) ?? '?', kind: m.kind, text: String(m.body).slice(0, 200), at: m.created_at })),
        });
      }
      if (p.read === 'team') {
        const { data } = await db.from('crew_agents').select('slug, name, title, role, department, reports_to, status, activity').eq('active', true).order('department').order('name');
        return reply({ ok: true, team: data });
      }
      let q = db.from('crew_proposals').select('id, action, summary, status, risk, decision_note, error, created_at, decided_at').eq('agent_id', agentId).order('created_at', { ascending: false }).limit(p.limit ?? 30);
      if (p.status) q = q.eq('status', p.status);
      const { data } = await q;
      return reply({ ok: true, proposals: data });
    }

    const { data, error } = await db.rpc(p.fn, p.args);
    if (error) {
      const d = describeDbError(error);
      if (d.status >= 500) console.error('crew-gateway', body.op, error.code, error.message);
      return reply({ ok: false, error: d.message }, d.status);
    }
    // A post to the team in Cliq: the database has already applied the permission, the cap and the text rules (and logged the attempt).
    // Post only what it allowed, then write the result into the log.
    if (p.fn === 'crew_cliq_post_reserve') {
      const r = readReserve(data);
      if (!r.allowed) return reply({ ok: false, error: r.error }, 400);
      const sent = await postTeamMessage(db, r);
      await db.rpc('crew_cliq_post_finish', { p_post: r.post_id, p_ok: sent.ok, p_error: sent.ok ? null : sent.error });
      if (!sent.ok) return reply({ ok: false, error: `the post could not be sent: ${sent.error}` }, 502);
      return reply({ ok: true, result: { posted: true, tagged: r.mentions.filter((m) => m.id).map((m) => m.name), named_only: r.mentions.filter((m) => !m.id).map((m) => m.name) } });
    }
    // Reading the permitted channel (read-only): the database allowed it and logged it; read, clean, record the count, and say that the text is data.
    if (p.fn === 'crew_cliq_read_reserve') {
      const r = readReadReserve(data);
      if (!r.allowed) return reply({ ok: false, error: r.error }, 400);
      const got = await readTeamChannel(db, r);
      await db.rpc('crew_cliq_read_finish', { p_read: r.read_id, p_count: got.ok ? got.messages.length : 0, p_ok: got.ok, p_error: got.ok ? null : got.error });
      if (!got.ok) return reply({ ok: false, error: `the channel could not be read: ${got.error}` }, 502);
      return reply({ ok: true, result: { channel: r.channel, window_hours: READ_WINDOW_HOURS, count: got.messages.length, messages: got.messages, note: READ_NOTE } });
    }
    // Zoho Office reads (sheet_read, doc_read, zoho_meetings): the database allowed it and logged it; read, clean, record the size, and say that the text is data.
    if (p.fn === 'crew_office_read_reserve') {
      const r = readOfficeReserve(data);
      if (!r.allowed) return reply({ ok: false, error: r.error }, 400);
      const got = r.kind === 'sheet' ? await readSheet(db, r.connection_id, { resource: r.resource, worksheet: typeof body.worksheet === 'string' ? body.worksheet : null, start_row: body.start_row, rows: body.rows })
        : r.kind === 'doc' ? await readDoc(db, r.connection_id, r.resource)
        : await readMeetings(db, r.connection_id, meetingArgs({ when: body.when, days: body.days, session_id: body.session_id }));
      await db.rpc('crew_office_read_finish', { p_read: r.read_id, p_count: got.ok ? got.count : 0, p_ok: got.ok, p_error: got.ok ? null : got.error, p_detail: got.ok && 'detail' in got ? got.detail : null });
      if (!got.ok) return reply({ ok: false, error: got.error }, 502);
      return reply({ ok: true, result: got.result });
    }
    // Creating the Zoho Writer document the owner approved: the database re-checked the approval, then the one document is made and the proposal is marked done with its link.
    if (p.fn === 'crew_doc_create_reserve') {
      const r = readDocCreate(data);
      if (!r.allowed) {
        if (r.already) {
          const url = typeof r.already.url === 'string' ? r.already.url : '';
          await db.rpc('crew_report_done', { p_agent: agentId, p_proposal: body.proposal_id, p_result: { ok: true, duplicate: true, url, doc_id: r.already.doc_id ?? null, note: 'that document already existed: nothing was created again' } });
          return reply({ ok: true, result: { created: false, duplicate: true, url } });
        }
        return reply({ ok: false, error: r.error }, 400);
      }
      const made = await createDoc(db, r.connection_id, r);
      await db.rpc('crew_office_read_finish', { p_read: r.read_id, p_count: r.content.length, p_ok: made.ok, p_error: made.ok ? null : made.error, p_detail: r.title });
      if (!made.ok) return reply({ ok: false, error: `the document could not be created: ${made.error}` }, 502);
      const { error: doneErr } = await db.rpc('crew_report_done', { p_agent: agentId, p_proposal: r.proposal_id, p_result: { ok: true, url: made.url, doc_id: made.id, note: 'Zoho Writer document created' } });
      if (doneErr) console.error('crew-gateway report_done after doc create', doneErr.code);
      return reply({ ok: true, result: { created: true, url: made.url, doc_id: made.id } });
    }
    // the inbox hands over only the NEW messages: add the recent conversation (both directions, including what the agent itself said) so it can understand "those", "it", "what do you mean"
    if (body.op === 'inbox') {
      const { data: hist } = await db.from('crew_messages').select('created_at, from_agent, to_agent, kind, body').eq('viewer_chat', false).or(`to_agent.eq.${agentId},from_agent.eq.${agentId}`).order('created_at', { ascending: false }).limit(14);
      // pictures the owner attached: each becomes a short-lived link (15 minutes) so the session can fetch and look at it; the stored path never leaves the database
      const rows = Array.isArray(data) ? data as Array<Record<string, unknown>> : [];
      for (const m of rows) {
        const atts = Array.isArray(m.attachments) ? m.attachments as Array<{ path?: string; name?: string; type?: string }> : [];
        m.attachments = (await Promise.all(atts.slice(0, 4).map(async (a) => {
          if (typeof a.path !== 'string') return null;
          const { data: signed } = await db.storage.from('crew-attachments').createSignedUrl(a.path, 900);
          return signed?.signedUrl ? { name: a.name ?? 'picture', type: a.type ?? 'image/jpeg', url: signed.signedUrl } : null;
        }))).filter(Boolean);
      }
      return reply({ ok: true, result: data, recent_thread: pickThread(hist, agentId as string) });
    }
    return reply({ ok: true, result: data });
  } catch (e) {
    if (e instanceof GatewayError) return reply({ ok: false, error: e.message }, e.status);
    console.error('crew-gateway unexpected', e);
    return reply({ ok: false, error: 'unexpected error' }, 500);
  }
});
