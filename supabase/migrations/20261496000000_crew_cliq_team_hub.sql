-- Crew in Cliq, built for the TEAM: Henry (ops_head) and Margaret (people_head) post follow-ups and announcements, and never finance.
--   * crew_cliq_post_text_error() (the one authoritative text rule for every team post) now also refuses finance topics by word: payroll, salary, invoice, bank,
--     balance, budget, payment, loan, tax, cash, revenue, profit, expense and the like. Money symbols and amounts, emails, phone and account numbers, links, secrets
--     were already refused. A refused post is logged and the agent is told to send finance matters to the owner in the Crew inbox.
--   * crew_cliq_test_reserve(): "Send a test post" in the card. A clearly marked test line from that agent, through the same rules and the same log as a real post
--     (needs the agent's permission to be ON and a usable channel; 3 tests an hour per agent).
--   * crew_set_cliq_connection(): the owner picks which Zoho Cliq connection the team agents post through, once: every standing permission follows.
--   * The owner's own alerts and approvals stay in KD Ops, never Cliq: a message from an agent to the owner is never turned into a Cliq message, and the old owner-alert
--     settings can no longer be switched on from the app (they stay dormant, with their tables and the crew-cliq function).
--   * Henry's and Margaret's instructions get one sentence: never finance in Cliq (idempotent).
-- The switches stay the owner's: nothing here turns a permission on.
-- Rollback: supabase/rollbacks/20261496_crew_cliq_team_hub_down.sql

-- 1. no finance in a team post ----------------------------------------------------------------------------------------------------------------------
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
  -- finance topics never go in a post, whatever the numbers look like: the owner hears about them in the Crew inbox
  IF t ~* '\m(payroll|salary|salaries|wages?|payslips?|invoices?|invoicing|bank|banking|balances?|budgets?|payments?|loans?|tax|taxes|cash|revenue|profit|profits|expenses?|refunds?|overdraft|bonus|bonuses|reimburse[a-z]*|ledger|account numbers?)\M' THEN
    RETURN 'finance matters never go in a post (money, payroll, invoices, bank details, budgets, tax): tell the owner in the Crew inbox instead';
  END IF;
  RETURN NULL;
END $$;

-- 2. a clearly marked test post ------------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crew_cliq_test_reserve(p_agent uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a public.crew_agents; perm public.crew_standing_permissions; conn public.agent_connections; v_err text; v_id uuid;
  v_text text := 'TEST POST: this only shows how a post from Crew looks here. Nothing is needed from anyone.';
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO perm FROM public.crew_standing_permissions WHERE agent_id = p_agent AND kind = 'cliq_post';
  IF a.paused THEN v_err := 'this agent is paused';
  ELSIF NOT FOUND OR NOT perm.enabled OR perm.connection_id IS NULL THEN v_err := 'switch the permission on (and save) before sending a test';
  ELSE
    SELECT * INTO conn FROM public.agent_connections WHERE id = perm.connection_id AND kind = 'cliq';
    IF NOT FOUND OR conn.config ->> 'mode' <> 'api' OR coalesce(conn.config ->> 'channel', '') !~ '^[a-z0-9_]{1,50}$' THEN v_err := 'the Cliq channel is not usable: choose a connection that signs in with Zoho and has a channel';
    ELSIF (SELECT count(*) FROM public.crew_cliq_posts p WHERE p.agent_id = p_agent AND p.kind = 'test' AND p.status IN ('sent', 'reserved') AND p.created_at > now() - interval '1 hour') >= 3 THEN
      v_err := 'at most 3 test posts an hour for each agent: try again later';
    END IF;
  END IF;
  IF v_err IS NOT NULL THEN RETURN jsonb_build_object('allowed', false, 'error', v_err); END IF;
  INSERT INTO public.crew_cliq_posts (agent_id, permission_id, kind, body, tagged, status) VALUES (p_agent, perm.id, 'test', v_text, '[]'::jsonb, 'reserved') RETURNING id INTO v_id;
  RETURN jsonb_build_object('allowed', true, 'post_id', v_id, 'connection_id', perm.connection_id, 'kind', 'test', 'text', v_text, 'mentions', '[]'::jsonb,
                            'agent_name', a.name, 'agent_title', a.title, 'via', conn.name);
END $$;

-- 2b. the owner's test posts are not real posts: they never use up an agent's daily limit (the only change to crew_cliq_post_reserve is  kind <> 'test'  in that count)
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
   WHERE agent_id = p_agent AND kind <> 'test' AND created_at >= v_day_start AND (status = 'sent' OR (status = 'reserved' AND created_at > now() - interval '10 minutes'));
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

-- 3. one connection for Crew (every standing permission follows) ---------------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crew_set_cliq_connection(p_connection uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can choose the Cliq connection'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agent_connections WHERE id = p_connection AND kind = 'cliq' AND config ->> 'mode' = 'api' AND coalesce(config ->> 'channel', '') ~ '^[a-z0-9_]{1,50}$') THEN
    RAISE EXCEPTION 'choose a Cliq connection that signs in with Zoho and has a channel';
  END IF;
  UPDATE public.crew_standing_permissions SET connection_id = p_connection, updated_at = now() WHERE connection_id IS DISTINCT FROM p_connection;
END $$;

REVOKE ALL ON FUNCTION public.crew_cliq_post_text_error(text), public.crew_cliq_test_reserve(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_cliq_post_text_error(text), public.crew_cliq_test_reserve(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.crew_set_cliq_connection(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_set_cliq_connection(uuid) TO authenticated, service_role;

-- 5. the owner's own alerts and approvals stay in KD Ops ---------------------------------------------------------------------------------------------
-- Cliq is only for the team agents the owner allows (section above). A message from an agent to the owner (crew_messages.to_owner) never becomes a Cliq message,
-- whatever the old owner-alert settings say, and the app can no longer switch those old settings on. The old tables, functions and the crew-cliq edge function stay
-- as they are, dormant (their gate crew_settings.cliq_enabled / cliq_commands_enabled / cliq_dm is held at false).
CREATE OR REPLACE FUNCTION public.crew_enqueue_cliq()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN NEW;  -- the owner hears from his agents in the Command Center and the office, never in Cliq
END $$;

CREATE OR REPLACE FUNCTION public.crew_save_settings(p_enabled boolean, p_connection uuid, p_profile uuid, p_kinds text[], p_commands boolean DEFAULT NULL, p_owner_id text DEFAULT NULL, p_dm boolean DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can change Crew settings'; END IF;
  IF p_enabled OR coalesce(p_commands, false) OR coalesce(p_dm, false) THEN
    RAISE EXCEPTION 'your own alerts and approvals stay in KD Ops (the Command Center and the office): Cliq is only used by the team agents you allow';
  END IF;
  UPDATE public.crew_settings SET cliq_enabled = false, cliq_commands_enabled = false, cliq_dm = false, updated_at = now() WHERE id;
END $$;

UPDATE public.crew_settings SET cliq_enabled = false, cliq_commands_enabled = false, cliq_dm = false WHERE id AND (cliq_enabled OR cliq_commands_enabled OR cliq_dm);

-- 4. what Henry and Margaret are told -------------------------------------------------------------------------------------------------------------------
UPDATE public.crew_agent_private p SET instructions = p.instructions || E'\n\nNEVER FINANCE IN CLIQ: whatever your standing permission lets you post to the team, a post never carries money, payroll, salaries, invoices, bank details, budgets, payments, tax or anything about the company''s finances; the database refuses it. If something financial matters, tell the owner in the Crew inbox.'
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug IN ('ops_head', 'people_head') AND p.instructions NOT LIKE '%NEVER FINANCE IN CLIQ%';
