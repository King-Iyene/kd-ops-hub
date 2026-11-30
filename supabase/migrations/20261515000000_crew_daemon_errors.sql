-- The daemon's recent problems, in plain words, and whether the Claude plan limit has been reached, shown in Crew HQ (so a stopped agent is explained, not silent).
-- The daemon sends up to 20 recent events (newest first) with each health report, and, while the limit is the latest thing that happened, the limit with the time it resets.
-- Rollback: supabase/rollbacks/20261515_crew_daemon_errors_down.sql
ALTER TABLE public.crew_daemon_health ADD COLUMN IF NOT EXISTS events jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.crew_daemon_health ADD COLUMN IF NOT EXISTS claude_limit jsonb;
ALTER TABLE public.crew_daemon_health ADD COLUMN IF NOT EXISTS hosts jsonb NOT NULL DEFAULT '{}'::jsonb;   -- the last report time of each PC name, to spot two PCs running the daemon

DROP FUNCTION IF EXISTS public.crew_daemon_report(uuid, text, text, timestamptz, jsonb);
CREATE OR REPLACE FUNCTION public.crew_daemon_report(p_agent uuid, p_commit text, p_host text, p_started timestamptz, p_keys jsonb, p_events jsonb DEFAULT '[]'::jsonb, p_limit jsonb DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active AND role = 'cfo') THEN RAISE EXCEPTION 'only the CFO key can report the daemon''s health'; END IF;
  IF jsonb_typeof(coalesce(p_keys, '{}'::jsonb)) <> 'object' OR length(coalesce(p_keys, '{}'::jsonb)::text) > 4000 THEN RAISE EXCEPTION 'keys must be a small object'; END IF;
  IF jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array' OR length(coalesce(p_events, '[]'::jsonb)::text) > 12000 THEN RAISE EXCEPTION 'events must be a short list'; END IF;
  IF p_limit IS NOT NULL AND (jsonb_typeof(p_limit) <> 'object' OR length(p_limit::text) > 1000) THEN RAISE EXCEPTION 'limit must be a small object'; END IF;
  INSERT INTO public.crew_daemon_health (id, reported_at, commit, host, started_at, keys, events, claude_limit, hosts)
  VALUES (true, now(), left(p_commit, 12), left(p_host, 60), p_started, coalesce(p_keys, '{}'::jsonb), coalesce(p_events, '[]'::jsonb), p_limit, jsonb_build_object(left(coalesce(p_host, 'unknown'), 60), now()))
  ON CONFLICT (id) DO UPDATE SET reported_at = now(), commit = excluded.commit, host = excluded.host, started_at = excluded.started_at, keys = excluded.keys, events = excluded.events, claude_limit = excluded.claude_limit,
    -- keep every PC name seen in the last 30 minutes (two names means the daemon runs on two PCs), drop the older ones
    hosts = (SELECT coalesce(jsonb_object_agg(k, v), '{}'::jsonb) FROM jsonb_each(crew_daemon_health.hosts) AS e(k, v) WHERE (v #>> '{}')::timestamptz > now() - interval '30 minutes' AND k <> left(coalesce(p_host, 'unknown'), 60))
            || jsonb_build_object(left(coalesce(p_host, 'unknown'), 60), now());
END $$;
REVOKE ALL ON FUNCTION public.crew_daemon_report(uuid, text, text, timestamptz, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_daemon_report(uuid, text, text, timestamptz, jsonb, jsonb, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.crew_daemon_health_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE h public.crew_daemon_health;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can see the daemon''s health'; END IF;
  SELECT * INTO h FROM public.crew_daemon_health WHERE id;
  IF NOT FOUND THEN RETURN jsonb_build_object('reported', false); END IF;
  RETURN jsonb_build_object('reported', true, 'seconds_ago', extract(epoch FROM now() - h.reported_at)::integer, 'commit', h.commit, 'host', h.host, 'started_at', h.started_at,
    'events', h.events,
    'pcs', coalesce((SELECT jsonb_agg(k ORDER BY k) FROM jsonb_each(h.hosts) AS e(k, v) WHERE (v #>> '{}')::timestamptz > now() - interval '15 minutes'), '[]'::jsonb),
    'queue', jsonb_build_object(
      'waiting', (SELECT count(*) FROM public.crew_wake_queue WHERE status = 'pending'),
      'oldest_minutes', (SELECT coalesce(round(extract(epoch FROM now() - min(created_at)) / 60), 0)::integer FROM public.crew_wake_queue WHERE status = 'pending'),
      'failed_24h', (SELECT count(*) FROM public.crew_wake_queue WHERE status = 'failed' AND created_at > now() - interval '24 hours')),
    -- the limit only counts while it has not passed: once the reset time is in the past, the limit is over
    'limit', CASE WHEN h.claude_limit IS NULL THEN NULL
                  WHEN h.claude_limit ->> 'resets_at' IS NOT NULL AND (h.claude_limit ->> 'resets_at')::timestamptz < now() THEN NULL
                  ELSE h.claude_limit END,
    'agents', coalesce((SELECT jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name, 'state', coalesce(h.keys ->> a.slug, 'unknown')) ORDER BY a.name)
                          FROM public.crew_agents a WHERE a.active), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.crew_daemon_health_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_daemon_health_status() TO authenticated;
