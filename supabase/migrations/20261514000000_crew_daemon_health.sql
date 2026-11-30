-- Daemon health, so a problem is SEEN in Crew HQ instead of found out from a stale agent message. The daemon on the PC reports every 5 minutes: its version (commit),
-- the PC's name, when it started, and for each agent whether that agent's key works ("ok"), is rejected (401), is missing from the keys file, or could not be checked.
-- One row (the PC that runs the daemon). Owner-only reads; only Hale's key (the daemon's) may report.
-- Rollback: supabase/rollbacks/20261514_crew_daemon_health_down.sql
CREATE TABLE IF NOT EXISTS public.crew_daemon_health (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  reported_at timestamptz NOT NULL DEFAULT now(),
  commit text, host text, started_at timestamptz,
  keys jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE public.crew_daemon_health ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_daemon_health_owner ON public.crew_daemon_health;
CREATE POLICY crew_daemon_health_owner ON public.crew_daemon_health FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_daemon_health FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_daemon_health TO authenticated;
GRANT ALL ON public.crew_daemon_health TO service_role;

CREATE OR REPLACE FUNCTION public.crew_daemon_report(p_agent uuid, p_commit text, p_host text, p_started timestamptz, p_keys jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active AND role = 'cfo') THEN RAISE EXCEPTION 'only the CFO key can report the daemon''s health'; END IF;
  IF jsonb_typeof(coalesce(p_keys, '{}'::jsonb)) <> 'object' OR length(coalesce(p_keys, '{}'::jsonb)::text) > 4000 THEN RAISE EXCEPTION 'keys must be a small object'; END IF;
  INSERT INTO public.crew_daemon_health (id, reported_at, commit, host, started_at, keys)
  VALUES (true, now(), left(p_commit, 12), left(p_host, 60), p_started, coalesce(p_keys, '{}'::jsonb))
  ON CONFLICT (id) DO UPDATE SET reported_at = now(), commit = excluded.commit, host = excluded.host, started_at = excluded.started_at, keys = excluded.keys;
END $$;
REVOKE ALL ON FUNCTION public.crew_daemon_report(uuid, text, text, timestamptz, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_daemon_report(uuid, text, text, timestamptz, jsonb) TO service_role;

-- what the owner sees: the report, how old it is, and a name for each agent
CREATE OR REPLACE FUNCTION public.crew_daemon_health_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE h public.crew_daemon_health;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can see the daemon''s health'; END IF;
  SELECT * INTO h FROM public.crew_daemon_health WHERE id;
  IF NOT FOUND THEN RETURN jsonb_build_object('reported', false); END IF;
  RETURN jsonb_build_object('reported', true, 'seconds_ago', extract(epoch FROM now() - h.reported_at)::integer, 'commit', h.commit, 'host', h.host, 'started_at', h.started_at,
    'agents', coalesce((SELECT jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name, 'state', coalesce(h.keys ->> a.slug, 'unknown')) ORDER BY a.name)
                          FROM public.crew_agents a WHERE a.active), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.crew_daemon_health_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_daemon_health_status() TO authenticated;
