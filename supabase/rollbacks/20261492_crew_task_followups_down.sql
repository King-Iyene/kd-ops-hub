-- Rolls back 20261492000000_crew_task_followups.sql: task follow-ups and channel reading go away; the standing-permission rules are those of 20261481 again.
-- Task follow-up rows in the post log are removed (they cannot be shown by the old card); everything else stays. Posts already made in Cliq stay there.
DELETE FROM public.crew_cliq_posts WHERE kind = 'task_followup';
DELETE FROM public.crew_standing_permissions WHERE allowed_kinds = ARRAY['task_followup'];
UPDATE public.crew_standing_permissions SET allowed_kinds = array_remove(allowed_kinds, 'task_followup') WHERE 'task_followup' = ANY (allowed_kinds);

DROP FUNCTION IF EXISTS public.crew_cliq_read_finish(uuid, integer, boolean, text);
DROP FUNCTION IF EXISTS public.crew_cliq_read_reserve(uuid, integer);
DROP TABLE IF EXISTS public.crew_cliq_reads;
DROP FUNCTION IF EXISTS public.crew_cliq_post_reserve(uuid, text, text, text[], uuid, integer);

CREATE OR REPLACE FUNCTION public.crew_cliq_post_reserve(p_agent uuid, p_kind text, p_text text, p_tag text[] DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a public.crew_agents; perm public.crew_standing_permissions; conn public.agent_connections; v_tz text; v_day_start timestamptz; v_err text;
  v_names text[]; v_name text; v_n integer; v_pid uuid; v_full text; v_cliq text; v_people jsonb := '[]'::jsonb; v_tagged jsonb := '[]'::jsonb; v_id uuid; v_text text := btrim(coalesce(p_text, ''));
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO perm FROM public.crew_standing_permissions WHERE agent_id = p_agent AND kind = 'cliq_post';
  IF a.paused THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, btrim(coalesce(p_text, '')), 'you are paused by the owner: you cannot post'); END IF;

  IF p_kind IS NULL OR p_kind NOT IN ('tracking_followup', 'announcement') THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'kind must be tracking_followup or announcement');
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
  v_day_start := ((now() AT TIME ZONE coalesce(v_tz, 'UTC'))::date::timestamp AT TIME ZONE coalesce(v_tz, 'UTC'));
  SELECT count(*) INTO v_n FROM public.crew_cliq_posts
   WHERE agent_id = p_agent AND created_at >= v_day_start AND (status = 'sent' OR (status = 'reserved' AND created_at > now() - interval '10 minutes'));
  IF v_n >= perm.max_posts_per_day THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('you have used today''s limit of %s posts: leave it for tomorrow or tell the owner', perm.max_posts_per_day));
  END IF;

  -- who is named: people on the Ops Agent's team, by their full name; only a person with a saved Cliq id is really tagged
  IF p_tag IS NOT NULL THEN
    IF cardinality(p_tag) > 8 THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'name at most 8 people in one post'); END IF;
    SELECT array_agg(DISTINCT lower(btrim(x))) INTO v_names FROM unnest(p_tag) x WHERE btrim(x) <> '';
  END IF;
  FOREACH v_name IN ARRAY coalesce(v_names, '{}') LOOP
    SELECT count(*), min(t.person_id::text)::uuid, min(t.full_name) INTO v_n, v_pid, v_full FROM public.agent_team_v t WHERE lower(btrim(t.full_name)) = v_name;
    IF v_n = 0 THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('no one on the team is called "%s": use the full name exactly as in KD Ops', left(v_name, 60))); END IF;
    IF v_n > 1 THEN RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('more than one person is called "%s": tell the owner', left(v_name, 60))); END IF;
    SELECT btrim(i.cliq_user_id) INTO v_cliq FROM public.agent_identity_map i WHERE i.person_id = v_pid AND btrim(i.cliq_user_id) ~ '^[A-Za-z0-9._@+-]{2,120}$';
    -- one reminder a day per person: no repeats, nothing that reads as naming and shaming
    IF p_kind = 'tracking_followup' AND EXISTS (
         SELECT 1 FROM public.crew_cliq_posts p WHERE p.kind = 'tracking_followup' AND p.created_at >= v_day_start
            AND (p.status = 'sent' OR (p.status = 'reserved' AND p.created_at > now() - interval '10 minutes'))
            AND p.tagged @> jsonb_build_array(jsonb_build_object('person_id', v_pid))) THEN
      RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, format('%s was already reminded today: one reminder a day is the limit (tell the owner if it keeps happening)', v_full));
    END IF;
    v_people := v_people || jsonb_build_array(jsonb_build_object('name', v_full, 'id', coalesce(v_cliq, '')));
    v_tagged := v_tagged || jsonb_build_array(jsonb_build_object('person_id', v_pid, 'name', v_full, 'tagged', v_cliq IS NOT NULL));
  END LOOP;
  IF p_kind = 'tracking_followup' AND jsonb_array_length(v_tagged) = 0 THEN
    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, v_text, 'a tracking follow-up must name the person (or people) it is for in the tag list');
  END IF;

  INSERT INTO public.crew_cliq_posts (agent_id, permission_id, kind, body, tagged, status) VALUES (p_agent, perm.id, p_kind, v_text, v_tagged, 'reserved') RETURNING id INTO v_id;
  RETURN jsonb_build_object('allowed', true, 'post_id', v_id, 'connection_id', perm.connection_id, 'kind', p_kind, 'text', v_text, 'mentions', v_people,
                            'agent_name', a.name, 'agent_title', a.title, 'via', conn.name);
END $$;

CREATE OR REPLACE FUNCTION public.crew_set_standing_permission(p_agent uuid, p_connection uuid, p_enabled boolean, p_max integer DEFAULT 6, p_kinds text[] DEFAULT ARRAY['tracking_followup', 'announcement'])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can change standing permissions'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active) THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  IF p_connection IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.agent_connections WHERE id = p_connection AND kind = 'cliq' AND config ->> 'mode' = 'api' AND coalesce(config ->> 'channel', '') ~ '^[a-z0-9_]{1,50}$') THEN
    RAISE EXCEPTION 'choose a Cliq connection that signs in with Zoho and has a channel';
  END IF;
  IF p_enabled AND p_connection IS NULL THEN RAISE EXCEPTION 'choose the channel first'; END IF;
  IF p_max IS NULL OR p_max < 1 OR p_max > 20 THEN RAISE EXCEPTION 'the daily limit is between 1 and 20'; END IF;
  IF p_kinds IS NULL OR cardinality(p_kinds) = 0 OR NOT (p_kinds <@ ARRAY['tracking_followup', 'announcement']) THEN RAISE EXCEPTION 'choose which kinds of post are allowed'; END IF;
  INSERT INTO public.crew_standing_permissions (agent_id, kind, connection_id, enabled, max_posts_per_day, allowed_kinds, created_by)
  VALUES (p_agent, 'cliq_post', p_connection, p_enabled, p_max, p_kinds, auth.uid())
  ON CONFLICT (agent_id, kind) DO UPDATE SET connection_id = EXCLUDED.connection_id, enabled = EXCLUDED.enabled, max_posts_per_day = EXCLUDED.max_posts_per_day,
    allowed_kinds = EXCLUDED.allowed_kinds, created_by = coalesce(public.crew_standing_permissions.created_by, EXCLUDED.created_by), updated_at = now();
END $$;

REVOKE ALL ON FUNCTION public.crew_cliq_post_reserve(uuid, text, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_cliq_post_reserve(uuid, text, text, text[]) TO service_role;

DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'public.crew_standing_permissions'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%allowed_kinds%' LOOP
    EXECUTE format('ALTER TABLE public.crew_standing_permissions DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE public.crew_standing_permissions ADD CONSTRAINT crew_standing_permissions_kinds_check
  CHECK (cardinality(allowed_kinds) > 0 AND allowed_kinds <@ ARRAY['tracking_followup', 'announcement']);

DROP INDEX IF EXISTS public.crew_cliq_posts_task_idx;
ALTER TABLE public.crew_cliq_posts DROP COLUMN IF EXISTS step, DROP COLUMN IF EXISTS task_id;

UPDATE public.crew_agent_private p SET instructions = left(p.instructions, position(E'\n\nTASK FOLLOW-UPS IN CLIQ' IN p.instructions) - 1)
 WHERE position(E'\n\nTASK FOLLOW-UPS IN CLIQ' IN p.instructions) > 0;
