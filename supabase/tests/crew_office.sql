-- Crew and Zoho Sheet, Docs and Meeting: who may use the tools (the operations and task team), the reading rules and hourly limits, the log, creating a Zoho Writer
-- document only after the owner approved it, and the one-sentence knowledge note.
-- Replay: with the Crew migrations (through 20261497) applied, run  psql -v ON_ERROR_STOP=1 < supabase/tests/crew_office.sql   (everything is rolled back).
BEGIN;

CREATE FUNCTION pg_temp.t_err(p_sql text, p_needle text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF position(p_needle IN SQLERRM) = 0 THEN RAISE EXCEPTION 'FAIL: wanted an error containing "%" but got "%" for: %', p_needle, SQLERRM, p_sql; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL: no error (wanted "%") for: %', p_needle, p_sql;
END $$;
CREATE FUNCTION pg_temp.t_eq(p_label text, p_got anyelement, p_want anyelement) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_got IS DISTINCT FROM p_want THEN RAISE EXCEPTION 'FAIL: % (got %, want %)', p_label, p_got, p_want; END IF; END $$;
CREATE FUNCTION pg_temp.t_read(p_agent uuid, p_kind text, p_res text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN r := public.crew_office_read_reserve(p_agent, p_kind, p_res); RETURN CASE WHEN (r ->> 'allowed')::boolean THEN 'ALLOWED' ELSE r ->> 'error' END; END $$;
CREATE FUNCTION pg_temp.t_prop(p_agent uuid, p_action text, p_payload jsonb) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v uuid;
BEGIN INSERT INTO public.crew_proposals (agent_id, action, summary, payload) VALUES (p_agent, p_action, 'A Zoho Writer document for the test', p_payload) RETURNING id INTO v; RETURN v; END $$;

DO $$
DECLARE
  v_owner uuid; v_ops uuid; v_pm uuid; v_cfo uuid; v_fin uuid; v_conn uuid := gen_random_uuid(); v_checks integer := 0; r jsonb; v_p uuid; v_p2 uuid; v_p3 uuid; v_n integer; v_body text;
  NOTTEAM text := 'this tool is for the operations and task team';
  NOCONN text := 'the owner must connect Zoho Sheet, Docs and Meeting in Agent > Connections';
  ID1 text := 'abcd1234efgh5678';
BEGIN
  SELECT owner_profile_id INTO v_owner FROM public.crew_settings WHERE id;
  IF v_owner IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_owner AND role = 'super_admin') THEN
    v_owner := gen_random_uuid();
    INSERT INTO auth.users (id, email) VALUES (v_owner, 'owner@t.local');
    INSERT INTO public.profiles (id, email, full_name, role, status) VALUES (v_owner, 'owner@t.local', 'Test Owner', 'super_admin', 'active');
    UPDATE public.crew_settings SET owner_profile_id = v_owner WHERE id;
  END IF;
  SELECT id INTO v_ops FROM public.crew_agents WHERE slug = 'ops_head' AND active;
  SELECT id INTO v_pm FROM public.crew_agents WHERE slug = 'people_head' AND active;
  SELECT id INTO v_cfo FROM public.crew_agents WHERE slug = 'cfo' AND active;
  SELECT id INTO v_fin FROM public.crew_agents WHERE slug = 'finance_head' AND active;
  IF v_ops IS NULL OR v_pm IS NULL OR v_cfo IS NULL OR v_fin IS NULL THEN RAISE EXCEPTION 'FAIL: this test needs the ops_head, people_head, cfo and finance_head agents'; END IF;
  DELETE FROM public.agent_connections WHERE kind = 'zoho_office';
  DELETE FROM public.crew_office_reads;

  -- the list of who may: Henry, Margaret and Hale, nobody else
  PERFORM pg_temp.t_eq('the default list', (SELECT array_agg(slug ORDER BY slug) FROM public.crew_office_tool_slugs), ARRAY['cfo', 'ops_head', 'people_head']);
  PERFORM pg_temp.t_eq('Henry may', public.crew_office_agent_allowed(v_ops), true);
  PERFORM pg_temp.t_eq('Hale may', public.crew_office_agent_allowed(v_cfo), true);
  PERFORM pg_temp.t_eq('finance may not', public.crew_office_agent_allowed(v_fin), false);
  v_checks := v_checks + 4;

  -- refusals: not the team, not connected, a bad id, a bad meeting key
  PERFORM pg_temp.t_eq('a finance agent is refused (sheet)', pg_temp.t_read(v_fin, 'sheet', ID1), NOTTEAM);
  PERFORM pg_temp.t_eq('a finance agent is refused (meeting)', pg_temp.t_read(v_fin, 'meeting', NULL), NOTTEAM);
  PERFORM pg_temp.t_eq('not connected (sheet)', pg_temp.t_read(v_ops, 'sheet', ID1), NOCONN);
  PERFORM pg_temp.t_eq('not connected (doc)', pg_temp.t_read(v_pm, 'doc', ID1), NOCONN);
  PERFORM pg_temp.t_eq('not connected (meeting)', pg_temp.t_read(v_ops, 'meeting', NULL), NOCONN);
  PERFORM pg_temp.t_err('SELECT public.crew_office_read_reserve(gen_random_uuid(), ''sheet'', ''abcd1234efgh'')', 'unknown or inactive agent');
  PERFORM pg_temp.t_err(format('SELECT public.crew_office_read_reserve(%L, ''email'', NULL)', v_ops), 'unknown kind of read');
  PERFORM pg_temp.t_eq('refusals are logged', (SELECT count(*) FROM public.crew_office_reads WHERE status = 'refused')::int, 5);
  v_checks := v_checks + 8;

  -- a Zoho connection that is signed in
  INSERT INTO public.agent_connections (id, kind, name, status, config, vault_secret_names)
  VALUES (v_conn, 'zoho_office', 'Test Zoho Office', 'connected', '{"mode":"api","dc":"com","client_id":"1000.TESTCLIENT"}', ARRAY['agent_conn_' || replace(v_conn::text, '-', '') || '_refresh', 'agent_conn_' || replace(v_conn::text, '-', '') || '_secret']);
  PERFORM pg_temp.t_eq('the connection is found', public.crew_office_connection(), v_conn);
  PERFORM pg_temp.t_eq('a bad id is refused', pg_temp.t_read(v_ops, 'sheet', 'x y'), 'give the WorkDrive file id or the link of the file');
  PERFORM pg_temp.t_eq('a missing id is refused', pg_temp.t_read(v_ops, 'doc', NULL), 'give the WorkDrive file id or the link of the file');
  PERFORM pg_temp.t_eq('a bad meeting key is refused', pg_temp.t_read(v_ops, 'meeting', 'abc'), 'session_id must be the meeting key (digits)');
  PERFORM pg_temp.t_eq('the team may still not be a finance agent', pg_temp.t_read(v_fin, 'sheet', ID1), NOTTEAM);
  r := public.crew_office_read_reserve(v_ops, 'sheet', ID1);
  PERFORM pg_temp.t_eq('allowed', (r ->> 'allowed')::boolean, true);
  PERFORM pg_temp.t_eq('with the connection and kind', (r ->> 'connection_id') || (r ->> 'kind') || (r ->> 'resource'), v_conn::text || 'sheet' || ID1);
  PERFORM public.crew_office_read_finish((r ->> 'read_id')::uuid, 42, true, NULL, 'Sheet1');
  PERFORM pg_temp.t_eq('the log has the rows and the worksheet', (SELECT status || item_count::text || detail FROM public.crew_office_reads WHERE id = (r ->> 'read_id')::uuid), 'ok42Sheet1');
  PERFORM public.crew_office_read_finish((r ->> 'read_id')::uuid, 0, false, 'late');
  PERFORM pg_temp.t_eq('a finished read is not changed again', (SELECT status FROM public.crew_office_reads WHERE id = (r ->> 'read_id')::uuid), 'ok');
  v_checks := v_checks + 10;

  -- hourly limits: 20 sheet reads, 20 document reads, 12 meeting reads for each agent
  FOR v_n IN 2..20 LOOP PERFORM pg_temp.t_eq('sheet read ' || v_n, pg_temp.t_read(v_ops, 'sheet', ID1), 'ALLOWED'); END LOOP;
  PERFORM pg_temp.t_eq('the 21st sheet read is refused', pg_temp.t_read(v_ops, 'sheet', ID1), 'you may do this 20 times an hour: you have used them, wait a while');
  PERFORM pg_temp.t_eq('documents have their own limit', pg_temp.t_read(v_ops, 'doc', ID1), 'ALLOWED');
  PERFORM pg_temp.t_eq('another agent has its own limit', pg_temp.t_read(v_pm, 'sheet', ID1), 'ALLOWED');
  FOR v_n IN 1..12 LOOP PERFORM pg_temp.t_eq('meeting read ' || v_n, pg_temp.t_read(v_ops, 'meeting', NULL), 'ALLOWED'); END LOOP;
  PERFORM pg_temp.t_eq('the 13th meeting read is refused', pg_temp.t_read(v_ops, 'meeting', '1234567'), 'you may do this 12 times an hour: you have used them, wait a while');
  UPDATE public.crew_office_reads SET created_at = now() - interval '2 hours' WHERE agent_id = v_ops;
  PERFORM pg_temp.t_eq('an hour later it works again', pg_temp.t_read(v_ops, 'sheet', ID1), 'ALLOWED');
  UPDATE public.crew_agents SET paused = true WHERE id = v_ops;
  PERFORM pg_temp.t_eq('a paused agent cannot read', pg_temp.t_read(v_ops, 'doc', ID1), 'you are paused by the owner: you cannot read');
  UPDATE public.crew_agents SET paused = false WHERE id = v_ops;
  v_checks := v_checks + 19 + 12 + 6;

  -- the owner's list: only the owner, only active agents, effect at once
  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_err('SELECT public.crew_set_office_agents(ARRAY[''ops_head''])', 'only the owner');
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_err('SELECT public.crew_set_office_agents(ARRAY[''nobody_here''])', 'must be an active agent');
  PERFORM public.crew_set_office_agents(ARRAY['ops_head', 'people_head', 'cfo', 'finance_head']);
  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.t_eq('Charles is now on the list', public.crew_office_agent_allowed(v_fin), true);
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM public.crew_set_office_agents(ARRAY['ops_head', 'people_head', 'cfo']);
  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.t_eq('and off again', public.crew_office_agent_allowed(v_fin), false);
  PERFORM pg_temp.t_eq('the list is back to three', (SELECT count(*) FROM public.crew_office_tool_slugs)::int, 3);
  v_checks := v_checks + 5;

  -- proposing a Zoho Writer document: create only, the team only, owner approval, at least medium
  v_p := pg_temp.t_prop(v_ops, 'drive.create', jsonb_build_object('provider', 'zoho_writer', 'title', 'Weekly ops notes', 'content', 'Line one' || E'\n' || 'Line two', 'folder_id', 'fold1234abcd', 'format', 'writer'));
  PERFORM pg_temp.t_eq('it waits for the owner at least medium risk', (SELECT status || requires_approver || risk FROM public.crew_proposals WHERE id = v_p), 'pendingownermedium');
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.create'', %L::jsonb)', v_fin, '{"provider":"zoho_writer","title":"x","content":"y"}'), NOTTEAM);
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.update'', %L::jsonb)', v_ops, '{"provider":"zoho_writer","file_id":"abcd1234","content":"y"}'), 'only be created');
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.trash'', %L::jsonb)', v_ops, '{"provider":"zoho_writer","file_id":"abcd1234"}'), 'only be created');
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.create'', %L::jsonb)', v_ops, jsonb_build_object('provider', 'zoho_writer', 'title', 't', 'content', repeat('a', 50001))), '50,000');
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.create'', %L::jsonb)', v_ops, jsonb_build_object('provider', 'zoho_writer', 'title', repeat('t', 256), 'content', 'x')), '255');
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.create'', %L::jsonb)', v_ops, '{"provider":"zoho_writer","title":"t","content":"x","folder_id":"../etc"}'), 'folder_id');
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.create'', %L::jsonb)', v_ops, '{"provider":"zoho_writer","title":"t","content":"x","format":"docx"}'), 'format');
  PERFORM pg_temp.t_err(format('SELECT pg_temp.t_prop(%L, ''drive.create'', %L::jsonb)', v_ops, '{"provider":"zoho_writer","title":"","content":"x"}'), 'drive.create needs');
  PERFORM pg_temp.t_eq('google drive proposals are untouched (still fine for finance)', (SELECT pg_temp.t_prop(v_fin, 'drive.create', '{"provider":"google_drive","title":"t","content":"x"}') IS NOT NULL), true);
  v_checks := v_checks + 11;

  -- creating it after approval: the database re-checks everything
  PERFORM pg_temp.t_eq('a pending proposal cannot be created', public.crew_doc_create_reserve(v_ops, v_p) ->> 'error', 'that is not an approved, not yet executed Zoho Writer document of yours');
  UPDATE public.crew_proposals SET status = 'approved', decided_at = now() WHERE id = v_p;
  PERFORM pg_temp.t_eq('another agent cannot create it', public.crew_doc_create_reserve(v_pm, v_p) ->> 'error', 'that is not an approved, not yet executed Zoho Writer document of yours');
  PERFORM pg_temp.t_eq('a Google Drive proposal is not a Writer one', public.crew_doc_create_reserve(v_fin, (SELECT id FROM public.crew_proposals WHERE agent_id = v_fin AND action = 'drive.create' ORDER BY created_at DESC LIMIT 1)) ->> 'error', 'that is not an approved, not yet executed Zoho Writer document of yours');
  r := public.crew_doc_create_reserve(v_ops, v_p);
  PERFORM pg_temp.t_eq('the approved one is allowed', (r ->> 'allowed')::boolean, true);
  PERFORM pg_temp.t_eq('with its exact title, folder and text', (r ->> 'title') || '|' || (r ->> 'folder_id') || '|' || (r ->> 'content'), 'Weekly ops notes|fold1234abcd|Line one' || E'\n' || 'Line two');
  PERFORM pg_temp.t_eq('a second call is refused while it is being created', public.crew_doc_create_reserve(v_ops, v_p) ->> 'error', 'this document is already being created');
  PERFORM public.crew_office_read_finish((r ->> 'read_id')::uuid, 17, true, NULL, 'Weekly ops notes');
  PERFORM public.crew_report_done(v_ops, v_p, jsonb_build_object('ok', true, 'url', 'https://writer.zoho.com/writer/open/doc123456', 'doc_id', 'doc123456'));
  PERFORM pg_temp.t_eq('the proposal is executed with the link', (SELECT status || (result ->> 'url') FROM public.crew_proposals WHERE id = v_p), 'executedhttps://writer.zoho.com/writer/open/doc123456');
  PERFORM pg_temp.t_eq('an executed proposal cannot be created again', public.crew_doc_create_reserve(v_ops, v_p) ->> 'error', 'that is not an approved, not yet executed Zoho Writer document of yours');
  -- the same title in the same folder: the earlier document is reported, nothing new is made
  v_p2 := pg_temp.t_prop(v_ops, 'drive.create', jsonb_build_object('provider', 'zoho_writer', 'title', 'weekly ops NOTES', 'content', 'again', 'folder_id', 'fold1234abcd'));
  UPDATE public.crew_proposals SET status = 'approved' WHERE id = v_p2;
  r := public.crew_doc_create_reserve(v_ops, v_p2);
  PERFORM pg_temp.t_eq('a duplicate title is not created twice', (r ->> 'allowed') || (r ->> 'error') || (r -> 'already' ->> 'url'), 'falsea document with that title already exists in that folderhttps://writer.zoho.com/writer/open/doc123456');
  -- the same title in another folder is a different document
  v_p3 := pg_temp.t_prop(v_pm, 'drive.create', jsonb_build_object('provider', 'zoho_writer', 'title', 'Weekly ops notes', 'content', 'other folder', 'folder_id', 'other9876zz'));
  UPDATE public.crew_proposals SET status = 'approved' WHERE id = v_p3;
  r := public.crew_doc_create_reserve(v_pm, v_p3);
  PERFORM pg_temp.t_eq('another folder is allowed', (r ->> 'allowed')::boolean, true);
  PERFORM public.crew_office_read_finish((r ->> 'read_id')::uuid, 0, false, 'Zoho said no');
  PERFORM pg_temp.t_eq('a failed try can be retried', (public.crew_doc_create_reserve(v_pm, v_p3) ->> 'allowed')::boolean, true);
  UPDATE public.crew_office_reads SET status = 'failed', error = 'again' WHERE resource = v_p3::text AND status = 'reserved';
  PERFORM public.crew_office_read_finish((SELECT (public.crew_doc_create_reserve(v_pm, v_p3) ->> 'read_id')::uuid), 0, false, 'third');
  PERFORM pg_temp.t_eq('after three failures it stops', public.crew_doc_create_reserve(v_pm, v_p3) ->> 'error', 'creating this document failed three times: tell the owner');
  PERFORM pg_temp.t_eq('the log says what was created', (SELECT count(*) FROM public.crew_office_reads WHERE kind = 'doc_create' AND status = 'ok' AND detail = 'Weekly ops notes')::int, 1);
  -- not connected: nothing is created
  DELETE FROM public.agent_connections WHERE id = v_conn;
  UPDATE public.crew_proposals SET status = 'approved' WHERE id = v_p3;
  PERFORM pg_temp.t_eq('with no connection it says so', public.crew_doc_create_reserve(v_pm, v_p3) ->> 'error', NOCONN);
  v_checks := v_checks + 16;

  -- the note the agents are told, once, and the reporting line
  SELECT body INTO v_body FROM public.crew_knowledge WHERE topic = 'who-to-ask';
  PERFORM pg_temp.t_eq('the note is there once', (length(v_body) - length(replace(v_body, 'ZOHO OFFICE', ''))) / length('ZOHO OFFICE'), 1);
  PERFORM pg_temp.t_eq('it says who', v_body LIKE '%op sheet_read%op doc_read%op zoho_meetings%', true);
  PERFORM pg_temp.t_eq('Margaret reports to Henry, Henry to Hale', v_body LIKE '%Margaret, Head of People, Tasks & Product (reports to Henry):%' AND v_body LIKE '%Henry, Head of Operations (reports to Hale):%', true);
  v_checks := v_checks + 3;

  RAISE NOTICE 'crew_office: all % checks passed', v_checks;
END $$;

ROLLBACK;
