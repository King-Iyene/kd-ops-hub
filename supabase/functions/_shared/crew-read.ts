// Crew: the read-only look at the permitted Cliq channel (gateway op cliq_read), after the database allowed it (crew_cliq_read_reserve).
//
// It reuses the Ops Agent's Cliq code: the Zoho sign-in and cached access token (agent-cliq.ts), and the channel reader the Crew commands use (crew-cliq.ts,
// which finds the channel by its unique name and reads its messages from the fixed Zoho host). Nothing is written to Cliq. A token or secret is never put in
// a result or a log. The messages are cleaned by crew-read-core.ts (plain text, 48 hours, 40 at most, our own posts marked as 'agent').

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { validChannel, validDc } from './agent-cliq-core.ts';
import { cliqAccessToken } from './agent-cliq.ts';
import { accessSaver, readConnectionSecrets } from './agent-conn-secrets.ts';
import { readChannel, zohoGet } from './crew-cliq.ts';
import { READ_WINDOW_HOURS, shapeMessages, type AgentReadMessage, type ReadAllowed } from './crew-read-core.ts';

export async function readTeamChannel(db: SupabaseClient, r: ReadAllowed, doFetch: typeof fetch = fetch, now = Date.now()): Promise<{ ok: true; messages: AgentReadMessage[] } | { ok: false; error: string }> {
  const { data: conn } = await db.from('agent_connections').select('id, kind, name, config, vault_secret_names').eq('id', r.connection_id).maybeSingle();
  if (!conn || conn.kind !== 'cliq') return { ok: false, error: 'The Cliq connection no longer exists.' };
  const cfg = (conn.config ?? {}) as Record<string, unknown>;
  const dc = cfg.dc;
  if (cfg.mode !== 'api' || !validDc(dc) || !validChannel(cfg.channel) || cfg.channel !== r.channel) return { ok: false, error: 'The Cliq connection needs the Zoho sign-in and the channel of your permission.' };
  const ref = conn as { id: string; name: string; vault_secret_names: string[] };
  const tok = await cliqAccessToken(cfg, await readConnectionSecrets(db, ref), accessSaver(db, ref), doFetch);
  if (!tok.ok) return { ok: false, error: `${tok.error} The owner must press Reconnect to Zoho in Agent > Connections.` };
  const res = await readChannel(zohoGet(tok.token, doFetch), dc, r.channel, now - READ_WINDOW_HOURS * 3_600_000);
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, messages: shapeMessages(res.messages.map((m) => ({ id: m.id, time: m.time, senderName: m.senderName, text: m.text, mentionNames: m.mentionNames })), { now, limit: r.limit }) };
}
