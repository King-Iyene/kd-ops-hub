// Crew: the network side of reading Zoho Sheet, reading and creating Zoho Writer documents, and reading Zoho Meeting (see zoho-office-core.ts).
//
// It reuses the Ops Agent's Zoho sign-in: the refresh token and cached access token of the 'zoho_office' connection (agent-cliq.ts), the fixed Zoho hosts only,
// redirects never followed. A token or secret is never put in a result or a log. Reads write nothing; the only write is creating one approved document.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { cliqAccessToken } from './agent-cliq.ts';
import { accessSaver, readConnectionSecrets } from './agent-conn-secrets.ts';
import {
  MEETING_MAX, NOT_CONNECTED, OFFICE_NOTE, meetingListUrl, meetingParticipantsUrl, meetingUserUrl, parseResourceId, readCreatedDoc, shapeAttendance, shapeDoc, shapeMeeting, shapeSheet,
  sheetRange, sheetUrl, validOfficeDc, worksheetNames, writerCreateUrl, writerDownloadUrl, type MeetingOut, type OfficeDc,
} from './zoho-office-core.ts';

type Fetch = typeof fetch;
type Fail = { ok: false; error: string };
interface Session { token: string; dc: OfficeDc; conn: { id: string; name: string; config: Record<string, unknown>; vault_secret_names: string[] } }

export async function officeSession(db: SupabaseClient, connectionId: string, doFetch: Fetch = fetch): Promise<({ ok: true } & Session) | Fail> {
  const { data } = await db.from('agent_connections').select('id, kind, name, config, vault_secret_names').eq('id', connectionId).maybeSingle();
  if (!data || data.kind !== 'zoho_office') return { ok: false, error: NOT_CONNECTED };
  const cfg = (data.config ?? {}) as Record<string, unknown>;
  const dc = cfg.dc;
  if (!validOfficeDc(dc)) return { ok: false, error: NOT_CONNECTED };
  const ref = data as { id: string; name: string; config: Record<string, unknown>; vault_secret_names: string[] };
  const tok = await cliqAccessToken(cfg, await readConnectionSecrets(db, ref), accessSaver(db, ref), doFetch);
  if (!tok.ok) return { ok: false, error: `${tok.error} The owner must press Reconnect to Zoho in Agent > Connections.` };
  return { ok: true, token: tok.token, dc, conn: ref };
}

async function call(token: string, url: string, init: RequestInit, doFetch: Fetch): Promise<{ ok: true; text: string; json: unknown } | Fail> {
  try {
    const res = await doFetch(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Zoho-oauthtoken ${token}`, Accept: '*/*' }, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    const text = (await res.text().catch(() => '')).slice(0, 3_000_000);
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { /* plain text answer */ }
    if (res.status === 401 || res.status === 403) return { ok: false, error: 'Zoho did not allow this: the owner must press Reconnect to Zoho in Agent > Connections (the new permissions are asked for there), and the file must be shared with the connected Zoho account.' };
    if (res.status === 429) return { ok: false, error: 'Zoho says too many requests: try again in a few minutes.' };
    if (res.status === 404) return { ok: false, error: 'Zoho could not find that: check the id or link, and that the connected Zoho account can open it.' };
    if (!res.ok) {
      const msg = json && typeof json === 'object' ? String((json as Record<string, unknown>).message ?? (json as Record<string, unknown>).error ?? '') : '';
      return { ok: false, error: `Zoho answered HTTP ${res.status}${msg ? `: ${msg.replace(/[^\x20-\x7e]/g, ' ').slice(0, 160)}` : ''}` };
    }
    return { ok: true, text, json };
  } catch {
    return { ok: false, error: 'Could not reach Zoho. Try again in a moment.' };
  }
}

const form = (o: Record<string, string>) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });

// ── a sheet ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function readSheet(db: SupabaseClient, connectionId: string, args: { resource: string; worksheet?: string | null; start_row?: unknown; rows?: unknown }, doFetch: Fetch = fetch):
  Promise<{ ok: true; result: Record<string, unknown>; count: number; detail: string } | Fail> {
  const id = parseResourceId(args.resource);
  if (!id) return { ok: false, error: 'give the WorkDrive file id or the link of the sheet' };
  const s = await officeSession(db, connectionId, doFetch);
  if (!s.ok) return s;
  const url = sheetUrl(s.dc, id);
  const list = await call(s.token, url, form({ method: 'worksheet.list' }), doFetch);
  if (!list.ok) return list;
  const names = worksheetNames(list.json);
  const wanted = (args.worksheet ?? '').trim();
  const sheet = wanted || names[0];
  if (!sheet) return { ok: false, error: 'the workbook has no worksheet I can read' };
  if (wanted && names.length > 0 && !names.includes(wanted)) return { ok: false, error: `no worksheet called "${wanted.slice(0, 60)}": the worksheets are ${names.join(', ')}` };
  const range = sheetRange(args);
  const got = await call(s.token, url, form({ method: 'worksheet.content.get', worksheet_name: sheet, start_row: String(range.startRow), end_row: String(range.endRow), start_column: '1', end_column: String(range.endColumn), visible_rows_only: 'false' }), doFetch);
  if (!got.ok) return got;
  const j = (got.json ?? {}) as Record<string, unknown>;
  if (j.status && j.status !== 'success') return { ok: false, error: `Zoho Sheet said: ${String(j.error_message ?? j.message ?? j.status).replace(/[^\x20-\x7e]/g, ' ').slice(0, 160)}` };
  const shaped = shapeSheet(j.range_details, { startRow: range.startRow, endRow: range.endRow, usedRow: j.used_row });
  return {
    ok: true, count: shaped.rows, detail: sheet.slice(0, 100),
    result: { worksheet: sheet, worksheets: names, format: 'each line is: row number, then the cells in column order (CSV)', rows: shaped.rows, columns: shaped.columns, truncated: shaped.truncated, ...(shaped.note ? { note: shaped.note } : {}), text: shaped.text, data_note: OFFICE_NOTE },
  };
}

// ── a document ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function readDoc(db: SupabaseClient, connectionId: string, resource: string, doFetch: Fetch = fetch): Promise<{ ok: true; result: Record<string, unknown>; count: number } | Fail> {
  const id = parseResourceId(resource);
  if (!id) return { ok: false, error: 'give the WorkDrive file id or the link of the document' };
  const s = await officeSession(db, connectionId, doFetch);
  if (!s.ok) return s;
  const got = await call(s.token, writerDownloadUrl(s.dc, id), { method: 'GET' }, doFetch);
  if (!got.ok) return got;
  const doc = shapeDoc(got.text);
  return { ok: true, count: doc.text.length, result: { truncated: doc.truncated, ...(doc.note ? { note: doc.note } : {}), text: doc.text, data_note: OFFICE_NOTE } };
}

/** Creates the one document the owner approved (plain text, in the folder if one was given). Returns its id and link. */
export async function createDoc(db: SupabaseClient, connectionId: string, doc: { title: string; content: string; folder_id: string | null }, doFetch: Fetch = fetch): Promise<{ ok: true; id: string; url: string } | Fail> {
  const s = await officeSession(db, connectionId, doFetch);
  if (!s.ok) return s;
  const fd = new FormData();
  fd.set('filename', doc.title.slice(0, 255));
  fd.set('text', doc.content.slice(0, 50_000));
  if (doc.folder_id) fd.set('folder_id', doc.folder_id.slice(0, 100));
  const res = await call(s.token, writerCreateUrl(s.dc), { method: 'POST', body: fd }, doFetch);
  if (!res.ok) return res;
  const made = readCreatedDoc(res.json);
  return made ? { ok: true, ...made } : { ok: false, error: 'Zoho Writer did not say which document it created' };
}

// ── meetings ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function readMeetings(db: SupabaseClient, connectionId: string, a: { when: 'upcoming' | 'past'; days: number; sessionId: string | null }, doFetch: Fetch = fetch, now = Date.now()):
  Promise<{ ok: true; result: Record<string, unknown>; count: number } | Fail> {
  const s = await officeSession(db, connectionId, doFetch);
  if (!s.ok) return s;
  // the organisation id (zsoid) of Zoho Meeting, asked once and kept on the connection
  let zsoid = typeof s.conn.config.zsoid === 'string' ? s.conn.config.zsoid : '';
  if (!/^[0-9]{4,24}$/.test(zsoid)) {
    const u = await call(s.token, meetingUserUrl(s.dc), { method: 'GET' }, doFetch);
    if (!u.ok) return u;
    const d = ((u.json as Record<string, unknown> | null)?.userDetails ?? {}) as Record<string, unknown>;
    zsoid = String(d.zsoid ?? '');
    if (!/^[0-9]{4,24}$/.test(zsoid)) return { ok: false, error: 'Zoho Meeting did not give the organisation id: the owner must press Reconnect to Zoho and accept the Meeting permissions' };
    await db.from('agent_connections').update({ config: { ...s.conn.config, zsoid } }).eq('id', s.conn.id);
  }
  // people are shown by name only: the team's names come from KD Ops, matched by email on this side
  const { data: profs } = await db.from('profiles').select('email, full_name');
  const byEmail = new Map<string, string>();
  for (const p of (profs ?? []) as { email: string | null; full_name: string | null }[]) if (p.email && p.full_name) byEmail.set(p.email.trim().toLowerCase(), p.full_name);
  const nameOf = (email: string) => byEmail.get(email.trim().toLowerCase()) ?? null;
  const { data: st } = await db.from('agent_settings').select('timezone').eq('id', true).maybeSingle();
  const zone = (st?.timezone as string | undefined) || 'UTC';

  const listed = await call(s.token, meetingListUrl(s.dc, zsoid, a.when, 50), { method: 'GET' }, doFetch);
  if (!listed.ok) return listed;
  const sessions = (((listed.json as Record<string, unknown> | null)?.session ?? []) as Record<string, unknown>[]).filter((x) => x && typeof x === 'object');
  const out: MeetingOut[] = [];
  for (const raw of sessions) {
    if (a.sessionId && String(raw.meetingKey) !== a.sessionId) continue;
    const m = shapeMeeting(raw, zone, nameOf);
    // only meetings inside the asked window (days ahead for upcoming, days back for past); a time that cannot be read stays in
    const t = Date.parse(m.start.replace(' ', 'T').replace(/ [A-Za-z_/]+$/, '') + 'Z');
    if (!a.sessionId && Number.isFinite(t) && Math.abs(t - now) > (a.days + 1) * 86_400_000 + 86_400_000) continue;
    out.push(m);
    if (out.length >= MEETING_MAX) break;
  }
  // who came: only for past meetings, and at most 8 reports a call so one question never uses many of Zoho's calls
  if (a.when === 'past') {
    for (const m of out.slice(0, a.sessionId ? 1 : 8)) {
      const p = await call(s.token, meetingParticipantsUrl(s.dc, zsoid, m.meeting_key), { method: 'GET' }, doFetch);
      if (!p.ok) { m.invited = 'not provided by Zoho (attendance could not be read)'; continue; }
      const att = shapeAttendance((p.json as Record<string, unknown> | null)?.participants, nameOf);
      m.attended = att.attended; m.outside_team_attended = att.outside;
    }
  }
  return { ok: true, count: out.length, result: { when: a.when, company_time_zone: zone, count: out.length, meetings: out, truncated: sessions.length > out.length, data_note: OFFICE_NOTE } };
}
