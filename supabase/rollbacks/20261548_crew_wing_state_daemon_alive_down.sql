CREATE OR REPLACE FUNCTION public.crew_wing_state() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE active AND last_seen_at > now() - interval '10 minutes') THEN 'offline'
    WHEN EXISTS (SELECT 1 FROM public.crew_agents WHERE active AND last_seen_at > now() - interval '10 minutes' AND status IN ('working','thinking')) THEN 'working'
    WHEN EXISTS (SELECT 1 FROM public.crew_agents WHERE active AND last_seen_at > now() - interval '10 minutes' AND status = 'waiting_approval') THEN 'needs'
    ELSE 'idle' END;
$$;
REVOKE ALL ON FUNCTION public.crew_wing_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crew_wing_state() TO authenticated;
