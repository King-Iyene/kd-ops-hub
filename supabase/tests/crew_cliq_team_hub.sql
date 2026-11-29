-- Crew in Cliq for the team: no finance in a post, the test post, the one connection for Crew, and the sentence in Henry's and Margaret's instructions.
-- Replay: with the Crew migrations (through 20261496) applied, run  psql -v ON_ERROR_STOP=1 < supabase/tests/crew_cliq_team_hub.sql   (everything is rolled back).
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
CREATE FUNCTION pg_temp.t_test(p_agent uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN r := public.crew_cliq_test_reserve(p_agent); RETURN CASE WHEN (r ->> 'allowed')::boolean THEN 'ALLOWED' ELSE r ->> 'error' END; END $$;

DO $$
DECLARE
  v_owner uuid; v_ops uuid; v_pm uuid; v_conn uuid := gen_random_uuid(); v_conn2 uuid := gen_random_uuid(); v_hook uuid := gen_random_uuid(); v_checks integer := 0; r jsonb; v_n integer; v_i text;
  v_fin text := 'finance matters never go in a post (money, payroll, invoices, bank details, budgets, tax): tell the owner in the Crew inbox instead';
  w text; v_alert_conn uuid; v_msg uuid;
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
  IF v_ops IS NULL OR v_pm IS NULL THEN RAISE EXCEPTION 'FAIL: this test needs the ops_head and people_head agents'; END IF;
  SELECT cliq_connection_id INTO v_alert_conn FROM public.crew_settings WHERE id;
  INSERT INTO public.agent_connections (id, kind, name, status, config) VALUES
    (v_conn, 'cliq', 'Test Hale', 'connected', '{"mode":"api","dc":"com","channel":"test_ops"}'),
    (v_conn2, 'cliq', 'Test Other', 'connected', '{"mode":"api","dc":"com","channel":"test_other"}'),
    (v_hook, 'cliq', 'Test webhook', 'connected', '{"mode":"webhook"}');

  -- no finance in a team post: the topic words are refused, ordinary follow-ups are not
  FOREACH w IN ARRAY ARRAY['The payroll run is late', 'your salary question', 'about the Salaries', 'the invoice is overdue', 'please check the bank', 'what is the balance', 'the budget is tight', 'a payment is due', 'the loan', 'tax season',
                           'we are short of cash', 'revenue is down', 'profit this month', 'an expense claim', 'a refund please', 'your bonus', 'send me the account number', 'wages for May'] LOOP
    PERFORM pg_temp.t_eq('refused: ' || w, public.crew_cliq_post_text_error(w), v_fin);
    v_checks := v_checks + 1;
  END LOOP;
  FOREACH w IN ARRAY ARRAY['@Sam Doe good morning, please start your timer when you can.', 'Where does this task stand?', 'Team meeting at 3 today, bring your laptop.', 'We are cashing in on a good week: a cashew snack at 4', 'He is bankrupt of ideas, a balanced plan please', 'Thanks, the taxi is booked'] LOOP
    PERFORM pg_temp.t_eq('allowed: ' || w, public.crew_cliq_post_text_error(w), NULL::text);
    v_checks := v_checks + 1;
  END LOOP;
  -- the older rules keep their own messages (money symbols and amounts first)
  PERFORM pg_temp.t_eq('money symbol first', public.crew_cliq_post_text_error('Salaries of $500 go out'), 'no money amounts in a post');
  PERFORM pg_temp.t_eq('a grouped number', public.crew_cliq_post_text_error('about 1,200,000 this month'), 'no money amounts in a post');
  PERFORM pg_temp.t_eq('an account number', public.crew_cliq_post_text_error('account 0123456789 please'), 'no phone or account numbers in a post');
  PERFORM pg_temp.t_eq('an email', public.crew_cliq_post_text_error('write to sam@example.com'), 'no email addresses in a post');
  v_checks := v_checks + 4;

  -- through the real path: refused, with the reason, and logged
  UPDATE public.crew_standing_permissions SET connection_id = v_conn, enabled = true WHERE agent_id = v_ops;
  DELETE FROM public.crew_cliq_posts WHERE agent_id = v_ops;
  r := public.crew_cliq_post_reserve(v_ops, 'announcement', 'The payroll run goes out tomorrow');
  PERFORM pg_temp.t_eq('a finance post is refused for Henry', r ->> 'error', v_fin);
  PERFORM pg_temp.t_eq('and logged', (SELECT count(*) FROM public.crew_cliq_posts WHERE agent_id = v_ops AND status = 'refused' AND error = v_fin)::int, 1);
  PERFORM pg_temp.t_eq('a plain announcement still passes', (public.crew_cliq_post_reserve(v_ops, 'announcement', 'Team meeting at 3 today') ->> 'allowed')::boolean, true);
  PERFORM pg_temp.t_eq('an agent cannot ask for a test post itself', public.crew_cliq_post_reserve(v_ops, 'test', 'TEST POST: hi') ->> 'error', 'kind must be tracking_followup, announcement or task_followup');
  v_checks := v_checks + 4;

  -- the test post: only with the permission on, clearly marked, logged, 3 an hour, never for a paused agent
  DELETE FROM public.crew_cliq_posts WHERE agent_id IN (v_ops, v_pm);
  UPDATE public.crew_standing_permissions SET enabled = false WHERE agent_id = v_ops;
  PERFORM pg_temp.t_eq('permission off: no test', pg_temp.t_test(v_ops), 'switch the permission on (and save) before sending a test');
  PERFORM pg_temp.t_eq('an agent with no permission row: no test', pg_temp.t_test(v_pm) LIKE 'switch the permission on%' OR NOT EXISTS (SELECT 1 FROM public.crew_standing_permissions WHERE agent_id = v_pm), true);
  UPDATE public.crew_standing_permissions SET enabled = true, connection_id = v_conn WHERE agent_id = v_ops;
  r := public.crew_cliq_test_reserve(v_ops);
  PERFORM pg_temp.t_eq('allowed', (r ->> 'allowed')::boolean, true);
  PERFORM pg_temp.t_eq('marked as a test', r ->> 'text', 'TEST POST: this only shows how a post from Crew looks here. Nothing is needed from anyone.');
  PERFORM pg_temp.t_eq('kind test, with the channel connection', (r ->> 'kind') || (r ->> 'connection_id'), 'test' || v_conn::text);
  PERFORM pg_temp.t_eq('nobody is tagged', jsonb_array_length(r -> 'mentions'), 0);
  PERFORM pg_temp.t_eq('logged', (SELECT status || kind FROM public.crew_cliq_posts WHERE id = (r ->> 'post_id')::uuid), 'reservedtest');
  PERFORM public.crew_cliq_post_finish((r ->> 'post_id')::uuid, true);
  PERFORM pg_temp.t_eq('a test passes the text rules itself', public.crew_cliq_post_text_error(r ->> 'text'), NULL::text);
  PERFORM pg_temp.t_eq('the second test', pg_temp.t_test(v_ops), 'ALLOWED');
  PERFORM pg_temp.t_eq('the third test', pg_temp.t_test(v_ops), 'ALLOWED');
  PERFORM pg_temp.t_eq('the fourth is refused', pg_temp.t_test(v_ops), 'at most 3 test posts an hour for each agent: try again later');
  UPDATE public.crew_cliq_posts SET created_at = now() - interval '2 hours' WHERE agent_id = v_ops AND kind = 'test';
  PERFORM pg_temp.t_eq('an hour later it works again', pg_temp.t_test(v_ops), 'ALLOWED');
  UPDATE public.crew_agents SET paused = true WHERE id = v_ops;
  PERFORM pg_temp.t_eq('a paused agent cannot test', pg_temp.t_test(v_ops), 'this agent is paused');
  UPDATE public.crew_agents SET paused = false WHERE id = v_ops;
  UPDATE public.crew_cliq_posts SET created_at = now() WHERE agent_id = v_ops AND kind = 'test';
  UPDATE public.crew_standing_permissions SET max_posts_per_day = 1 WHERE agent_id = v_ops;
  PERFORM pg_temp.t_eq('tests sent today do not use the daily limit of real posts', (public.crew_cliq_post_reserve(v_ops, 'announcement', 'Team meeting at 3 today') ->> 'allowed')::boolean, true);
  v_checks := v_checks + 14;

  -- only the server can ask for a test
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_err(format('SELECT public.crew_cliq_test_reserve(%L)', v_ops), 'permission denied');
  PERFORM pg_temp.t_err(format('SELECT public.crew_cliq_post_text_error(%L)', 'hi'), 'permission denied');

  -- the owner picks the connection once: permissions and the owner-alerts setting follow; a webhook or an unknown one is refused
  PERFORM pg_temp.t_err(format('SELECT public.crew_set_cliq_connection(%L)', v_hook), 'signs in with Zoho and has a channel');
  PERFORM pg_temp.t_err(format('SELECT public.crew_set_cliq_connection(%L)', gen_random_uuid()), 'signs in with Zoho and has a channel');
  PERFORM public.crew_set_cliq_connection(v_conn2);
  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.t_eq('every standing permission follows', (SELECT count(*) FROM public.crew_standing_permissions WHERE connection_id IS DISTINCT FROM v_conn2)::int, 0);
  PERFORM pg_temp.t_eq('the owner-alert connection is not touched', (SELECT cliq_connection_id IS NOT DISTINCT FROM v_alert_conn FROM public.crew_settings WHERE id), true);
  PERFORM pg_temp.t_eq('the switches stay as they were (Henry is still on)', (SELECT enabled FROM public.crew_standing_permissions WHERE agent_id = v_ops), true);
  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_err(format('SELECT public.crew_set_cliq_connection(%L)', v_conn), 'only the owner');
  EXECUTE 'RESET ROLE';
  v_checks := v_checks + 7;

  -- the owner's own alerts and approvals stay in KD Ops: the app cannot switch the old Cliq alert settings on, and an agent's message to the owner never reaches Cliq
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_err(format('SELECT public.crew_save_settings(true, %L, NULL, ARRAY[%L])', v_conn, 'alert'), 'stay in KD Ops');
  PERFORM pg_temp.t_err(format('SELECT public.crew_save_settings(false, %L, NULL, ARRAY[%L], true)', v_conn, 'alert'), 'stay in KD Ops');
  PERFORM pg_temp.t_err(format('SELECT public.crew_save_settings(false, %L, NULL, ARRAY[%L], false, NULL, true)', v_conn, 'alert'), 'stay in KD Ops');
  PERFORM public.crew_save_settings(false, v_conn, NULL, ARRAY['alert']);
  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.t_eq('the old alert switches are all off', (SELECT cliq_enabled OR cliq_commands_enabled OR cliq_dm FROM public.crew_settings WHERE id), false);
  -- even with the old gate forced on, a message to the owner is never queued for Cliq
  UPDATE public.crew_settings SET cliq_enabled = true, cliq_connection_id = v_conn2, notify_kinds = ARRAY['message', 'reply', 'report', 'alert', 'challenge', 'reminder', 'brief'] WHERE id;
  INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (v_ops, true, 'alert', 'Something urgent for you') RETURNING id INTO v_msg;
  PERFORM pg_temp.t_eq('no Cliq message for the owner', (SELECT count(*) FROM public.agent_outbox WHERE kind = 'crew' AND ref_id = v_msg)::int, 0);
  v_checks := v_checks + 5;

  -- what Henry and Margaret are told, once
  FOR v_i IN SELECT p.instructions FROM public.crew_agent_private p WHERE p.agent_id IN (v_ops, v_pm) LOOP
    PERFORM pg_temp.t_eq('the sentence appears exactly once', (length(v_i) - length(replace(v_i, 'NEVER FINANCE IN CLIQ', ''))) / length('NEVER FINANCE IN CLIQ'), 1);
    PERFORM pg_temp.t_eq('and says where finance goes', v_i LIKE '%tell the owner in the Crew inbox%', true);
    v_checks := v_checks + 2;
  END LOOP;

  RAISE NOTICE 'crew_cliq_team_hub: all % checks passed', v_checks;
END $$;

ROLLBACK;
