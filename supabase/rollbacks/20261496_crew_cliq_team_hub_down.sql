-- Rolls back 20261496000000_crew_cliq_team_hub.sql: the finance word rule goes (the text rules are those of 20261481 again), the test post and the connection
-- picker functions are dropped, and Henry's and Margaret's instructions lose the one sentence. Test rows in the post log stay.
-- the owner-alert settings work as before
CREATE OR REPLACE FUNCTION public.crew_enqueue_cliq()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s public.crew_settings;
BEGIN
  IF NOT NEW.to_owner OR NEW.from_agent IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO s FROM public.crew_settings WHERE id;
  IF s.cliq_enabled AND s.cliq_connection_id IS NOT NULL AND NEW.kind = ANY (s.notify_kinds) THEN
    INSERT INTO public.agent_outbox (connection_id, kind, ref_id) VALUES (s.cliq_connection_id, 'crew', NEW.id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.crew_save_settings(p_enabled boolean, p_connection uuid, p_profile uuid, p_kinds text[], p_commands boolean DEFAULT NULL, p_owner_id text DEFAULT NULL, p_dm boolean DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s public.crew_settings; v_commands boolean; v_owner text; v_dm boolean; v_restart boolean; v_known boolean;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can change Crew settings'; END IF;
  IF p_enabled AND p_connection IS NULL THEN RAISE EXCEPTION 'choose the Cliq connection first'; END IF;
  IF p_connection IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.agent_connections WHERE id = p_connection AND kind = 'cliq') THEN RAISE EXCEPTION 'that is not a Cliq connection'; END IF;
  IF p_kinds IS NULL OR cardinality(p_kinds) = 0 OR NOT (p_kinds <@ ARRAY['message', 'reply', 'report', 'alert', 'challenge', 'reminder', 'brief']) THEN RAISE EXCEPTION 'bad message kinds'; END IF;
  SELECT * INTO s FROM public.crew_settings WHERE id;
  v_commands := coalesce(p_commands, s.cliq_commands_enabled AND p_enabled);
  v_owner := CASE WHEN p_owner_id IS NULL THEN s.cliq_owner_id ELSE nullif(btrim(p_owner_id), '') END;
  v_dm := coalesce(p_dm, s.cliq_dm);
  IF v_owner IS NOT NULL AND v_owner !~ '^[A-Za-z0-9._@+-]{2,120}$' THEN RAISE EXCEPTION 'the Cliq user id or email may only use letters, digits and . _ @ + - (2 to 120 characters)'; END IF;
  -- his Cliq account is known when he typed one, or his profile is linked in Agent > Settings > Team
  v_known := v_owner IS NOT NULL OR EXISTS (SELECT 1 FROM public.agent_identity_map i WHERE i.person_id = s.owner_profile_id AND btrim(i.cliq_user_id) ~ '^[A-Za-z0-9._@+-]{2,120}$');
  IF v_commands AND NOT p_enabled THEN RAISE EXCEPTION 'turn on Cliq alerts first: commands use the same destination'; END IF;
  IF v_commands AND NOT v_known THEN RAISE EXCEPTION 'type your Cliq user id or email (or link your profile in Agent > Settings > Team): only that account is obeyed'; END IF;
  IF v_dm AND p_enabled THEN
    IF NOT v_known THEN RAISE EXCEPTION 'type your Cliq user id or email (or link your profile in Agent > Settings > Team): a direct message needs to know who it is for'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.agent_connections WHERE id = p_connection AND kind = 'cliq' AND config ->> 'mode' = 'api') THEN
      RAISE EXCEPTION 'a direct message needs the Cliq connection that signs in with Zoho (API): pick another one';
    END IF;
  END IF;
  v_restart := (v_commands AND NOT s.cliq_commands_enabled) OR v_owner IS DISTINCT FROM s.cliq_owner_id OR p_connection IS DISTINCT FROM s.cliq_connection_id OR v_dm IS DISTINCT FROM s.cliq_dm;
  UPDATE public.crew_settings SET cliq_enabled = p_enabled, cliq_connection_id = p_connection, notify_profile_id = p_profile, notify_kinds = p_kinds,
         cliq_commands_enabled = v_commands, cliq_owner_id = v_owner, cliq_dm = v_dm,
         cliq_cursor_ms = CASE WHEN v_restart THEN 0 ELSE cliq_cursor_ms END,
         cliq_dm_chat_id = CASE WHEN v_restart THEN NULL ELSE cliq_dm_chat_id END,
         cliq_error = CASE WHEN v_restart THEN NULL ELSE cliq_error END, cliq_error_at = CASE WHEN v_restart THEN NULL ELSE cliq_error_at END,
         updated_at = now()
   WHERE id;
END $$;

DROP FUNCTION IF EXISTS public.crew_set_cliq_connection(uuid);
DROP FUNCTION IF EXISTS public.crew_cliq_test_reserve(uuid);

-- the daily limit counts every kind again (the body of 20261492000000)
CREATE OR REPLACE FUNCTION public.crew_cliq_post_reserve(p_agent uuid, p_kind text, p_text text, p_tag text[] DEFAULT '{}', p_task uuid DEFAULT NULL, p_step integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a public.crew_agents; perm public.crew_standing_permissions; conn public.agent_connections; tk public.tm_tasks; v_tz text; v_day_start timestamptz; v_today date; v_err text;
  v_names text[]; v_name text; v_n integer; v_pid uuid; v_full text; v_cliq text; v_people jsonb := '[]'::jsonb; v_tagged jsonb := '[]'::jsonb; v_id uuid; v_text text := btrim(coalesce(p_text, ''));
  v_ids uuid[] := '{}'; v_mgr uuid; v_step smallint;
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO perm FROM public.crew_standing_permissions WHERE agent_id = p_agent AND kind = 'cliq_post';
  IF a.paused THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, btrim(coalesce(p_text, '')), 'you are paused by the owner: you cannot post'); END IF;

  IF p_kind IS NULL OR p_kind NOT IN ('tracking_followup', 'announcement', 'task_followup') THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'kind must be tracking_followup, announcement or task_followup');
  END IF;
  IF NOT FOUND OR NOT perm.enabled OR perm.connection_id IS NULL THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'you have no standing permission to post in Cliq (the owner has it switched off): tell the owner in the Crew inbox instead');
  END IF;
  IF NOT (p_kind = ANY (perm.allowed_kinds)) THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'your permission does not cover ' || p_kind || ' posts');
  END IF;
  SELECT * INTO conn FROM public.agent_connections WHERE id = perm.connection_id AND kind = 'cliq';
  IF NOT FOUND OR conn.config ->> 'mode' <> 'api' OR coalesce(conn.config ->> 'channel', '') !~ '^[a-z0-9_]{1,50}$' THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'the Cliq channel for your permission is not usable: tell the owner');
  END IF;

  v_err := public.crew_cliq_post_text_error(v_text);
  IF v_err IS NOT NULL THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, v_err); END IF;

  -- the daily cap, counted in the company time zone (posts that failed do not count)
  SELECT timezone INTO v_tz FROM public.agent_settings WHERE id;
  v_today := (now() AT TIME ZONE coalesce(v_tz, 'UTC'))::date;
  v_day_start := (v_today::timestamp AT TIME ZONE coalesce(v_tz, 'UTC'));
  SELECT count(*) INTO v_n FROM public.crew_cliq_posts
   WHERE agent_id = p_agent AND created_at >= v_day_start AND (status = 'sent' OR (status = 'reserved' AND created_at > now() - interval '10 minutes'));
  IF v_n >= perm.max_posts_per_day THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('you have used today''s limit of %s posts: leave it for tomorrow or tell the owner', perm.max_posts_per_day));
  END IF;

  IF p_kind = 'task_followup' THEN
    -- one named, overdue, unfinished task; who is tagged comes from the task (the assignee, and at step 2 their human manager), never from the agent
    IF p_task IS NULL THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'a task follow-up must name the task (task_id)'); END IF;
    IF p_step IS NULL OR p_step NOT IN (1, 2) THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'say which step of the ladder this is: 1 (tag the assignee) or 2 (also their manager)'); END IF;
    v_step := p_step;
    SELECT * INTO tk FROM public.tm_tasks WHERE id = p_task;
    IF NOT FOUND THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'no such task'); END IF;
    IF tk.completed_at IS NOT NULL OR lower(coalesce(tk.status, '')) IN ('done', 'completed', 'complete', 'cancelled', 'canceled', 'closed') THEN
      RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'that task is already finished: no follow-up needed');
    END IF;
    IF tk.assignee_id IS NULL THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'that task has no assignee: tell the owner'); END IF;
    IF tk.due_date IS NULL OR tk.due_date >= v_today THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'that task is not overdue yet'); END IF;
    IF NOT EXISTS (SELECT 1 FROM public.agent_team_v t WHERE t.person_id = tk.assignee_id) THEN
      RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'the assignee is not on the Ops Agent team: tell the owner');
    END IF;
    v_ids := ARRAY[tk.assignee_id];
    IF v_step = 2 THEN
      SELECT p.reporting_manager_id INTO v_mgr FROM public.profiles p WHERE p.id = tk.assignee_id;
      IF v_mgr IS NULL OR v_mgr = tk.assignee_id THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'that person has no manager on file: tell the owner'); END IF;
      IF NOT EXISTS (SELECT 1 FROM public.crew_cliq_posts p WHERE p.task_id = p_task AND p.kind = 'task_followup' AND p.step = 1 AND p.status = 'sent' AND p.created_at < v_day_start) THEN
        RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'step 2 needs a step 1 reminder for this task sent on an earlier day: remind the assignee first and wait for the days the owner set');
      END IF;
      v_ids := v_ids || v_mgr;
    END IF;
  ELSE
    IF p_task IS NOT NULL OR p_step IS NOT NULL THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'task_id and step are only for task follow-ups'); END IF;
    -- who is named: people on the Ops Agent's team, by their full name; only a person with a saved Cliq id is really tagged
    IF p_tag IS NOT NULL THEN
      IF cardinality(p_tag) > 8 THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'name at most 8 people in one post'); END IF;
      SELECT array_agg(DISTINCT lower(btrim(x))) INTO v_names FROM unnest(p_tag) x WHERE btrim(x) <> '';
    END IF;
    FOREACH v_name IN ARRAY coalesce(v_names, '{}') LOOP
      SELECT count(*), min(t.person_id::text)::uuid INTO v_n, v_pid FROM public.agent_team_v t WHERE lower(btrim(t.full_name)) = v_name;
      IF v_n = 0 THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('no one on the team is called "%s": use the full name exactly as in KD Ops', left(v_name, 60))); END IF;
      IF v_n > 1 THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('more than one person is called "%s": tell the owner', left(v_name, 60))); END IF;
      v_ids := v_ids || v_pid;
    END LOOP;
  END IF;

  FOREACH v_pid IN ARRAY v_ids LOOP
    SELECT p.full_name INTO v_full FROM public.profiles p WHERE p.id = v_pid;
    SELECT btrim(i.cliq_user_id) INTO v_cliq FROM public.agent_identity_map i WHERE i.person_id = v_pid AND btrim(i.cliq_user_id) ~ '^[A-Za-z0-9._@+-]{2,120}$';
    -- one reminder a day per person: no repeats, nothing that reads as naming and shaming
    IF p_kind = 'tracking_followup' AND EXISTS (
         SELECT 1 FROM public.crew_cliq_posts p WHERE p.kind = 'tracking_followup' AND p.created_at >= v_day_start
            AND (p.status = 'sent' OR (p.status = 'reserved' AND p.created_at > now() - interval '10 minutes'))
            AND p.tagged @> jsonb_build_array(jsonb_build_object('person_id', v_pid))) THEN
      RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('%s was already reminded today: one reminder a day is the limit (tell the owner if it keeps happening)', v_full));
    END IF;
    IF p_kind = 'task_followup' THEN
      IF EXISTS (SELECT 1 FROM public.crew_cliq_posts p WHERE p.task_id = p_task AND p.kind = 'task_followup' AND p.created_at >= v_day_start
                    AND (p.status = 'sent' OR (p.status = 'reserved' AND p.created_at > now() - interval '10 minutes'))
                    AND p.tagged @> jsonb_build_array(jsonb_build_object('person_id', v_pid))) THEN
        RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('%s was already followed up on this task today: one follow-up per task per person per day', v_full));
      END IF;
      SELECT count(*) INTO v_n FROM public.crew_cliq_posts p WHERE p.kind = 'task_followup' AND p.created_at >= v_day_start
         AND (p.status = 'sent' OR (p.status = 'reserved' AND p.created_at > now() - interval '10 minutes')) AND p.tagged @> jsonb_build_array(jsonb_build_object('person_id', v_pid));
      IF v_n >= 3 THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('%s was already tagged in 3 task follow-ups today: that is the limit for one person (tell the owner)', v_full)); END IF;
    END IF;
    v_people := v_people || jsonb_build_array(jsonb_build_object('name', v_full, 'id', coalesce(v_cliq, '')));
    v_tagged := v_tagged || jsonb_build_array(jsonb_build_object('person_id', v_pid, 'name', v_full, 'tagged', v_cliq IS NOT NULL));
  END LOOP;
  IF p_kind = 'tracking_followup' AND jsonb_array_length(v_tagged) = 0 THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'a tracking follow-up must name the person (or people) it is for in the tag list');
  END IF;

  INSERT INTO public.crew_cliq_posts (agent_id, permission_id, kind, body, tagged, status, task_id, step)
  VALUES (p_agent, perm.id, p_kind, v_text, v_tagged, 'reserved', p_task, v_step) RETURNING id INTO v_id;
  RETURN jsonb_build_object('allowed', true, 'post_id', v_id, 'connection_id', perm.connection_id, 'kind', p_kind, 'text', v_text, 'mentions', v_people,
                            'agent_name', a.name, 'agent_title', a.title, 'via', conn.name);
END $$;

CREATE OR REPLACE FUNCTION public.crew_cliq_post_text_error(p_text text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE t text := coalesce(p_text, ''); m text[]; v_host text;
BEGIN
  IF btrim(t) = '' THEN RETURN 'the message is empty'; END IF;
  IF char_length(t) > 700 THEN RETURN 'too long: 700 characters at most'; END IF;
  IF t ~ '\{@' THEN RETURN 'do not write tags yourself: name the people in the tag list and write @Full Name in the text'; END IF;
  IF t ~* '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}' THEN RETURN 'no email addresses in a post'; END IF;
  IF t ~* '\m(sk|pk|rk)[-_][A-Za-z0-9_-]{16,}' OR t ~* 'bearer\s+[A-Za-z0-9._-]{12,}' OR t ~ 'eyJ[A-Za-z0-9_-]{10,}' OR t ~* 'crew_[0-9a-f]{16,}'
     OR t ~* '\m(password|passcode|secret|api[ _-]?key|token|otp|pin|cvv)\M\s*(is|:|=)\s*\S+' OR t ~ '[A-Za-z0-9+/=_-]{32,}' THEN
    RETURN 'that looks like a secret or a key: never put one in a post';
  END IF;
  FOR m IN SELECT regexp_matches(t, '(https?://[^\s]+|www\.[^\s]+|\m[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|co|app|dev|ng|uk|us|info|biz|me|ly|xyz|ai|tv|gov|edu)\M[^\s]*)', 'gi') LOOP
    v_host := lower(split_part(split_part(split_part(regexp_replace(m[1], '^https?://', '', 'i'), '/', 1), '?', 1), ':', 1));
    v_host := regexp_replace(v_host, '^www\.', '');
    IF v_host <> 'kdsquares.com' AND v_host NOT LIKE '%.kdsquares.com' THEN RETURN 'no links except kdsquares.com'; END IF;
  END LOOP;
  IF t ~ '[$€£₦¥]' OR t ~* '\m(ngn|usd|eur|gbp|naira|dollars?|euros?|pounds?|kobo)\M' OR t ~ '\mN\s?\d' OR t ~ '\d{1,3}(,\d{3})+' THEN
    RETURN 'no money amounts in a post';
  END IF;
  IF t ~ '\d{8,}' OR t ~ '\+\d[\d\s().-]{7,}\d' OR t ~ '\m\d{3}[\s.-]\d{3,4}[\s.-]\d{4}\M' THEN RETURN 'no phone or account numbers in a post'; END IF;
  RETURN NULL;
END $$;

UPDATE public.crew_agent_private p SET instructions = left(p.instructions, position(E'\n\nNEVER FINANCE IN CLIQ' IN p.instructions) - 1)
 WHERE position(E'\n\nNEVER FINANCE IN CLIQ' IN p.instructions) > 0;
