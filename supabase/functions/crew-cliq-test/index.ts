// Crew: the "Send a test post" button of an agent's card in Crew HQ > Settings > Cliq. OWNER ONLY.
//
// Deploy: supabase functions deploy crew-cliq-test --no-verify-jwt   (it checks the JWT and that the caller is the owner itself)
//
// POST { agent_id }  ->  { ok: true } | { ok: false, error }
//   The database decides (crew_cliq_test_reserve: the agent's permission must be ON with a usable channel, not paused, at most 3 tests an hour for each agent),
//   then ONE clearly marked test line goes to the channel the same way a real post does (same Zoho sign-in, same invisible mark), and the result is logged
//   (crew_cliq_post_finish). The text is fixed by the database: nothing a browser sends reaches the channel. A token or secret is never returned or logged.

import { getCorsHeaders } from '../_shared/cors.ts';
import { jsonResponse } from '../_shared/agent-auth.ts';
import { serviceClient } from '../_shared/agent-claude.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { readReserve } from '../_shared/crew-post-core.ts';
import { postTeamMessage } from '../_shared/crew-post.ts';

const cors = (req: Request) => ({ ...getCorsHeaders(req), 'Access-Control-Allow-Methods': 'POST, OPTIONS' });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const headers = cors(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return jsonResponse(headers, { ok: false, error: 'method_not_allowed' }, 405);
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) return jsonResponse(headers, { ok: false, error: 'unauthorized' }, 401);
  try {
    const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await asUser.auth.getUser(auth.slice(7));
    if (userError || !userData?.user) return jsonResponse(headers, { ok: false, error: 'unauthorized' }, 401);
    const { data: isOwner } = await asUser.rpc('crew_is_owner');
    if (isOwner !== true) return jsonResponse(headers, { ok: false, error: 'only the owner can send a test post' }, 403);

    const body = (await req.json().catch(() => ({}))) as { agent_id?: unknown };
    if (typeof body.agent_id !== 'string' || !UUID.test(body.agent_id)) return jsonResponse(headers, { ok: false, error: 'choose an agent' }, 400);

    const db = serviceClient();
    const { data, error } = await db.rpc('crew_cliq_test_reserve', { p_agent: body.agent_id });
    if (error) return jsonResponse(headers, { ok: false, error: 'the test could not be prepared' });
    const reserve = readReserve(data);
    if (!reserve.allowed) return jsonResponse(headers, { ok: false, error: reserve.error });
    const sent = await postTeamMessage(db, reserve);
    await db.rpc('crew_cliq_post_finish', { p_post: reserve.post_id, p_ok: sent.ok, p_error: sent.ok ? null : sent.error.slice(0, 300) });
    return jsonResponse(headers, sent.ok ? { ok: true } : { ok: false, error: sent.error });
  } catch (e) {
    console.error('crew-cliq-test error', e instanceof Error ? e.message : e);
    return jsonResponse(headers, { ok: false, error: 'server_error' }, 500);
  }
});
