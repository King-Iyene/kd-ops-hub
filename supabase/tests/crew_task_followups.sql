-- Crew: Margaret's task follow-ups (the ladder rules in the database) and the read-only channel reads (permission, connection, hourly limit, log).
-- Replay: with the Crew migrations (through 20261492) applied, run  psql -v ON_ERROR_STOP=1 < supabase/tests/crew_task_followups.sql   (everything is rolled back).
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
-- the refusal text of a task follow-up (or 'ALLOWED')
CREATE FUNCTION pg_temp.t_task(p_agent uuid, p_text text, p_task uuid, p_step integer, p_tag text[] DEFAULT '{}') RETURNS text LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN r := public.crew_cliq_post_reserve(p_agent, 'task_followup', p_text, p_tag, p_task, p_step); RETURN CASE WHEN (r ->> 'allowed')::boolean THEN 'ALLOWED' ELSE r ->> 'error' END; END $$;
CREATE FUNCTION pg_temp.t_read(p_agent uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN r := public.crew_cliq_read_reserve(p_agent, 20); RETURN CASE WHEN (r ->> 'allowed')::boolean THEN 'ALLOWED' ELSE r ->> 'error' END; END $$;

DO $$
DECLARE
  v_owner uuid; v_pm uuid; v_ops uuid; v_cfo uuid; v_conn uuid := gen_random_uuid(); v_list uuid; v_checks integer := 0; v_tz text; v_today date;
  v_as uuid; v_asname text; v_mgr uuid; v_mgrname text; v_old_mgr uuid;
  t_over uuid := gen_random_uuid(); t_over2 uuid := gen_random_uuid(); t_over3 uuid := gen_random_uuid(); t_over4 uuid := gen_random_uuid();
  t_future uuid := gen_random_uuid(); t_done uuid := gen_random_uuid(); t_noas uuid := gen_random_uuid();
  r jsonb; v_post1 uuid; v_n integer; v_instr text; v_marker text := 'TASK FOLLOW-UPS IN CLIQ';
BEGIN
  SELECT owner_profile_id INTO v_owner FROM public.crew_settings WHERE id;
  IF v_owner IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_owner AND role = 'super_admin') THEN
    v_owner := gen_random_uuid();
    INSERT INTO auth.users (id, email) VALUES (v_owner, 'owner@t.local');
    INSERT INTO public.profiles (id, email, full_name, role, status) VALUES (v_owner, 'owner@t.local', 'Test Owner', 'super_admin', 'active');
    UPDATE public.crew_settings SET owner_profile_id = v_owner WHERE id;
  END IF;
  SELECT id INTO v_pm FROM public.crew_agents WHERE slug = 'people_head' AND active;
  SELECT id INTO v_ops FROM public.crew_agents WHERE slug = 'ops_head' AND active;
  SELECT id INTO v_cfo FROM public.crew_agents WHERE slug = 'cfo' AND active;
  IF v_pm IS NULL OR v_ops IS NULL THEN RAISE EXCEPTION 'FAIL: this test needs the people_head and ops_head agents'; END IF;
  INSERT INTO public.agent_connections (id, kind, name, status, config) VALUES (v_conn, 'cliq', 'Zoho Cliq Test Operations', 'connected', '{"mode":"api","dc":"com","channel":"test_ops"}');
  SELECT timezone INTO v_tz FROM public.agent_settings WHERE id;
  v_today := (now() AT TIME ZONE v_tz)::date;

  -- an assignee on the Ops Agent team who has a human manager (names are never printed)
  SELECT t.person_id, t.full_name, p.reporting_manager_id INTO v_as, v_asname, v_mgr
    FROM public.agent_team_v t JOIN public.profiles p ON p.id = t.person_id WHERE p.reporting_manager_id IS NOT NULL AND p.reporting_manager_id <> t.person_id ORDER BY t.full_name LIMIT 1;
  IF v_as IS NULL THEN RAISE EXCEPTION 'FAIL: this test needs a team member who has a manager'; END IF;
  v_old_mgr := v_mgr;
  SELECT full_name INTO v_mgrname FROM public.profiles WHERE id = v_mgr;
  INSERT INTO public.agent_identity_map (person_id, cliq_user_id, matched_by) VALUES (v_as, '5500110011', 'manual') ON CONFLICT (person_id) DO UPDATE SET cliq_user_id = '5500110011';
  INSERT INTO public.agent_identity_map (person_id, cliq_user_id, matched_by) VALUES (v_mgr, '5500220022', 'manual') ON CONFLICT (person_id) DO UPDATE SET cliq_user_id = '5500220022';
  SELECT list_id INTO v_list FROM public.tm_tasks LIMIT 1;
  IF v_list IS NULL THEN RAISE EXCEPTION 'FAIL: this test needs at least one task list'; END IF;
  INSERT INTO public.tm_tasks (id, list_id, title, status, assignee_id, due_date, completed_at) VALUES
    (t_over, v_list, 'Test overdue 1', 'in_progress', v_as, v_today - 2, NULL), (t_over2, v_list, 'Test overdue 2', 'to_do', v_as, v_today - 3, NULL),
    (t_over3, v_list, 'Test overdue 3', 'to_do', v_as, v_today - 4, NULL), (t_over4, v_list, 'Test overdue 4', 'to_do', v_as, v_today - 5, NULL),
    (t_future, v_list, 'Test future', 'to_do', v_as, v_today + 5, NULL), (t_done, v_list, 'Test done', 'done', v_as, v_today - 2, now()),
    (t_noas, v_list, 'Test unassigned', 'to_do', NULL, v_today - 2, NULL);

  -- Margaret ships prepared but off, for task follow-ups only
  PERFORM pg_temp.t_eq('Margaret ships off', (SELECT enabled FROM public.crew_standing_permissions WHERE agent_id = v_pm AND kind = 'cliq_post'), false);
  PERFORM pg_temp.t_eq('for task follow-ups only', (SELECT allowed_kinds FROM public.crew_standing_permissions WHERE agent_id = v_pm AND kind = 'cliq_post'), ARRAY['task_followup']);
  UPDATE public.crew_standing_permissions SET connection_id = NULL, enabled = false WHERE agent_id = v_pm;
  DELETE FROM public.crew_cliq_posts WHERE agent_id IN (v_pm, v_ops);
  DELETE FROM public.crew_cliq_reads WHERE agent_id IN (v_pm, v_ops);
  PERFORM pg_temp.t_eq('off = refused', pg_temp.t_task(v_pm, '@' || v_asname || ' where does this stand?', t_over, 1), 'you have no standing permission to post in Cliq (the owner has it switched off): tell the owner in the Crew inbox instead');
  v_checks := v_checks + 3;

  -- the owner switches it on: the new kind is accepted (and a made-up one is not)
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_err(format('SELECT public.crew_set_standing_permission(%L, %L, true, 10, ARRAY[%L])', v_pm, v_conn, 'payment'), 'which kinds');
  PERFORM public.crew_set_standing_permission(v_pm, v_conn, true, 10, ARRAY['task_followup']);
  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.t_eq('on', (SELECT enabled AND allowed_kinds = ARRAY['task_followup'] FROM public.crew_standing_permissions WHERE agent_id = v_pm), true);
  v_checks := v_checks + 2;

  -- what a task follow-up needs
  PERFORM pg_temp.t_eq('a task is needed', pg_temp.t_task(v_pm, 'Where does this stand?', NULL, 1), 'a task follow-up must name the task (task_id)');
  PERFORM pg_temp.t_eq('a step is needed', pg_temp.t_task(v_pm, 'Where does this stand?', t_over, NULL), 'say which step of the ladder this is: 1 (tag the assignee) or 2 (also their manager)');
  PERFORM pg_temp.t_eq('step 3 does not exist', pg_temp.t_task(v_pm, 'Where does this stand?', t_over, 3), 'say which step of the ladder this is: 1 (tag the assignee) or 2 (also their manager)');
  PERFORM pg_temp.t_eq('an unknown task', pg_temp.t_task(v_pm, 'Where does this stand?', gen_random_uuid(), 1), 'no such task');
  PERFORM pg_temp.t_eq('not overdue yet', pg_temp.t_task(v_pm, 'Where does this stand?', t_future, 1), 'that task is not overdue yet');
  PERFORM pg_temp.t_eq('already finished', pg_temp.t_task(v_pm, 'Where does this stand?', t_done, 1), 'that task is already finished: no follow-up needed');
  PERFORM pg_temp.t_eq('no assignee', pg_temp.t_task(v_pm, 'Where does this stand?', t_noas, 1), 'that task has no assignee: tell the owner');
  PERFORM pg_temp.t_eq('the text rules still apply', pg_temp.t_task(v_pm, 'This costs $500, where does it stand?', t_over, 1), 'no money amounts in a post');
  PERFORM pg_temp.t_eq('a task id belongs only to task follow-ups', (public.crew_cliq_post_reserve(v_pm, 'announcement', 'hi', '{}', t_over, NULL) ->> 'error'), 'your permission does not cover announcement posts');
  v_checks := v_checks + 9;

  -- the manager is never tagged first: step 2 needs a step 1 sent on an EARLIER day
  PERFORM pg_temp.t_eq('step 2 before step 1', pg_temp.t_task(v_pm, '@' || v_asname || ' still no answer', t_over, 2), 'step 2 needs a step 1 reminder for this task sent on an earlier day: remind the assignee first and wait for the days the owner set');

  -- step 1 tags only the assignee, whatever names the agent passes
  r := public.crew_cliq_post_reserve(v_pm, 'task_followup', '@' || v_asname || ' where does this task stand?', ARRAY['Somebody Else Entirely'], t_over, 1);
  PERFORM pg_temp.t_eq('step 1 allowed', (r ->> 'allowed')::boolean, true);
  PERFORM pg_temp.t_eq('only the assignee is tagged', jsonb_array_length(r -> 'mentions'), 1);
  PERFORM pg_temp.t_eq('by their saved Cliq id', r -> 'mentions' -> 0 ->> 'id', '5500110011');
  v_post1 := (r ->> 'post_id')::uuid;
  PERFORM pg_temp.t_eq('logged with the task and the step', (SELECT task_id = t_over AND step = 1 AND kind = 'task_followup' FROM public.crew_cliq_posts WHERE id = v_post1), true);
  PERFORM public.crew_cliq_post_finish(v_post1, true);
  PERFORM pg_temp.t_eq('one follow-up per task per person per day', pg_temp.t_task(v_pm, '@' || v_asname || ' again?', t_over, 1) LIKE '% was already followed up on this task today%', true);
  PERFORM pg_temp.t_eq('step 2 the same day is still too early', pg_temp.t_task(v_pm, '@' || v_asname || ' again?', t_over, 2), 'step 2 needs a step 1 reminder for this task sent on an earlier day: remind the assignee first and wait for the days the owner set');
  v_checks := v_checks + 7;

  -- days later: step 2 tags the assignee AND the human manager, and needs a manager on file
  UPDATE public.crew_cliq_posts SET created_at = now() - interval '2 days' WHERE id = v_post1;
  UPDATE public.profiles SET reporting_manager_id = NULL WHERE id = v_as;
  PERFORM pg_temp.t_eq('no manager on file', pg_temp.t_task(v_pm, '@' || v_asname || ' still no answer', t_over, 2), 'that person has no manager on file: tell the owner');
  UPDATE public.profiles SET reporting_manager_id = v_old_mgr WHERE id = v_as;
  r := public.crew_cliq_post_reserve(v_pm, 'task_followup', '@' || v_asname || ' and @' || v_mgrname || ' there has been no answer on this task', '{}', t_over, 2);
  PERFORM pg_temp.t_eq('step 2 allowed', (r ->> 'allowed')::boolean, true);
  PERFORM pg_temp.t_eq('two people are tagged', jsonb_array_length(r -> 'mentions'), 2);
  PERFORM pg_temp.t_eq('the assignee first', r -> 'mentions' -> 0 ->> 'id', '5500110011');
  PERFORM pg_temp.t_eq('then the manager', r -> 'mentions' -> 1 ->> 'id', '5500220022');
  PERFORM public.crew_cliq_post_finish((r ->> 'post_id')::uuid, true);
  v_checks := v_checks + 6;

  -- at most 3 task follow-ups a day for one person
  PERFORM pg_temp.t_eq('a second task today (2nd tag)', pg_temp.t_task(v_pm, '@' || v_asname || ' where is this one?', t_over2, 1), 'ALLOWED');
  PERFORM pg_temp.t_eq('a third task today (3rd tag)', pg_temp.t_task(v_pm, '@' || v_asname || ' and this one?', t_over3, 1), 'ALLOWED');
  PERFORM pg_temp.t_eq('a fourth is too many for one person', pg_temp.t_task(v_pm, '@' || v_asname || ' and this one too?', t_over4, 1) LIKE '% was already tagged in 3 task follow-ups today%', true);
  v_checks := v_checks + 3;

  -- Henry's permission does not cover task follow-ups
  UPDATE public.crew_standing_permissions SET connection_id = v_conn, enabled = true WHERE agent_id = v_ops;
  PERFORM pg_temp.t_eq('another agent without that kind is refused', pg_temp.t_task(v_ops, '@' || v_asname || ' where?', t_over4, 1), 'your permission does not cover task_followup posts');
  v_checks := v_checks + 1;

  -- reading the channel ----------------------------------------------------------------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_err(format('SELECT public.crew_cliq_read_reserve(%L, 5)', v_pm), 'permission denied');
  PERFORM pg_temp.t_err(format('SELECT public.crew_cliq_read_finish(%L, 1, true)', gen_random_uuid()), 'permission denied');
  EXECUTE 'RESET ROLE';
  v_checks := v_checks + 2;

  -- the connection must be connected: the owner is told to reconnect
  UPDATE public.agent_connections SET status = 'disconnected' WHERE id = v_conn;
  PERFORM pg_temp.t_eq('disconnected: reconnect first', pg_temp.t_read(v_pm), 'the Cliq connection "Zoho Cliq Test Operations" is disconnected: the owner must press Reconnect to Zoho in Agent > Connections, then you can read the channel');
  UPDATE public.agent_connections SET status = 'connected' WHERE id = v_conn;
  -- the permission must be on
  UPDATE public.crew_standing_permissions SET enabled = false WHERE agent_id = v_pm;
  PERFORM pg_temp.t_eq('permission off: no reading', pg_temp.t_read(v_pm), 'you may only read the channel while you hold an enabled standing permission for it (the owner has it switched off)');
  UPDATE public.crew_standing_permissions SET enabled = true WHERE agent_id = v_pm;
  IF v_cfo IS NOT NULL THEN PERFORM pg_temp.t_eq('an agent with no permission cannot read', pg_temp.t_read(v_cfo) LIKE 'you may only read the channel while you hold an enabled standing permission%', true); END IF;
  UPDATE public.crew_agents SET paused = true WHERE id = v_pm;
  PERFORM pg_temp.t_eq('a paused agent cannot read', pg_temp.t_read(v_pm), 'you are paused by the owner: you cannot read the channel');
  UPDATE public.crew_agents SET paused = false WHERE id = v_pm;
  PERFORM pg_temp.t_eq('refusals are logged', (SELECT count(*) FROM public.crew_cliq_reads WHERE agent_id = v_pm AND status = 'refused')::int, 3);
  v_checks := v_checks + 5 + CASE WHEN v_cfo IS NULL THEN 0 ELSE 1 END;

  -- an allowed read: logged, the limit is clamped to 40, the result is recorded
  r := public.crew_cliq_read_reserve(v_pm, 500);
  PERFORM pg_temp.t_eq('allowed', (r ->> 'allowed')::boolean, true);
  PERFORM pg_temp.t_eq('the permitted channel', r ->> 'channel', 'test_ops');
  PERFORM pg_temp.t_eq('never more than 40 messages', (r ->> 'limit')::int, 40);
  PERFORM public.crew_cliq_read_finish((r ->> 'read_id')::uuid, 7, true);
  PERFORM pg_temp.t_eq('logged with the count', (SELECT status || message_count::text FROM public.crew_cliq_reads WHERE id = (r ->> 'read_id')::uuid), 'ok7');
  PERFORM public.crew_cliq_read_finish((r ->> 'read_id')::uuid, 99, false, 'late');
  PERFORM pg_temp.t_eq('a finished read stays as it was', (SELECT status FROM public.crew_cliq_reads WHERE id = (r ->> 'read_id')::uuid), 'ok');
  r := public.crew_cliq_read_reserve(v_pm, 5);
  PERFORM public.crew_cliq_read_finish((r ->> 'read_id')::uuid, 0, false, 'Zoho said no');
  PERFORM pg_temp.t_eq('a failed read is logged with the reason', (SELECT status || error FROM public.crew_cliq_reads WHERE id = (r ->> 'read_id')::uuid), 'failedZoho said no');
  v_checks := v_checks + 6;

  -- at most 6 reads an hour per agent (1 so far; a read that failed does not use one up)
  v_n := 0;
  WHILE v_n < 5 LOOP PERFORM pg_temp.t_eq('read ' || (v_n + 2), pg_temp.t_read(v_pm), 'ALLOWED'); v_n := v_n + 1; END LOOP;
  PERFORM pg_temp.t_eq('the seventh is refused', pg_temp.t_read(v_pm), 'you may read the channel 6 times an hour: you have used them, wait a while');
  UPDATE public.crew_cliq_reads SET created_at = now() - interval '2 hours' WHERE agent_id = v_pm;
  PERFORM pg_temp.t_eq('an hour later it works again', pg_temp.t_read(v_pm), 'ALLOWED');
  v_checks := v_checks + 6;

  -- the owner sees every read and every post; nobody else does
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_eq('the owner sees the reads', (SELECT count(*) FROM public.crew_cliq_reads) > 0, true);
  PERFORM pg_temp.t_eq('and the posts', (SELECT count(*) FROM public.crew_cliq_posts WHERE kind = 'task_followup') > 0, true);
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.t_eq('someone else sees no reads', (SELECT count(*) FROM public.crew_cliq_reads)::int, 0);
  EXECUTE 'RESET ROLE';
  v_checks := v_checks + 3;

  -- what Margaret is told: once (idempotent), with the ladder, the defaults, reading before escalating and never changing a date
  SELECT p.instructions INTO v_instr FROM public.crew_agent_private p WHERE p.agent_id = v_pm;
  PERFORM pg_temp.t_eq('her instructions carry the paragraph exactly once', (length(v_instr) - length(replace(v_instr, v_marker, ''))) / length(v_marker), 1);
  PERFORM pg_temp.t_eq('with the ladder and the defaults', v_instr LIKE '%THE LADDER:%' AND v_instr LIKE '%1 day late: tag the person; 3 days late: tag their manager%', true);
  PERFORM pg_temp.t_eq('reading before escalating, and never changing a due date', v_instr LIKE '%op cliq_read%' AND v_instr LIKE '%NEVER change a due date%', true);
  v_checks := v_checks + 3;

  RAISE NOTICE 'crew_task_followups: all % checks passed', v_checks;
END $$;

ROLLBACK;
