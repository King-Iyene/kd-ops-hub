-- The agents' wing showed "offline" whenever no agent had RUN for 10 minutes, even though the agents' program on the PC was up and waiting (agents only
-- stamp last_seen_at when they run). The program reports its own health every 5 minutes, so it now counts as alive while that report is under 12 minutes old.
-- 'offline' only when the program is silent AND no agent has been seen. 'working' / 'needs' still need an agent seen in the last 10 minutes, so a stuck status cannot glow forever.
-- Rollback: supabase/rollbacks/20261548_crew_wing_state_daemon_alive_down.sql
CREATE OR REPLACE FUNCTION public.crew_wing_state() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM public.crew_daemon_health WHERE reported_at > now() - interval '12 minutes')
         AND NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE active AND last_seen_at > now() - interval '10 minutes') THEN 'offline'
    WHEN EXISTS (SELECT 1 FROM public.crew_agents WHERE active AND last_seen_at > now() - interval '10 minutes' AND status IN ('working','thinking')) THEN 'working'
    WHEN EXISTS (SELECT 1 FROM public.crew_agents WHERE active AND last_seen_at > now() - interval '10 minutes' AND status = 'waiting_approval') THEN 'needs'
    ELSE 'idle' END;
$$;
REVOKE ALL ON FUNCTION public.crew_wing_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crew_wing_state() TO authenticated;
