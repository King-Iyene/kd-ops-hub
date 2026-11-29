-- A wake that is refused (10-minute cooldown, hourly cap) used to be dropped silently, so a colleague's message could wait for hours.
-- This sweep re-wakes any agent that still has an unread message older than 10 minutes and no wake waiting.
CREATE OR REPLACE FUNCTION public.crew_rewake_unread() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN
    SELECT a.id FROM public.crew_agents a
     WHERE a.active AND NOT a.paused
       AND EXISTS (SELECT 1 FROM public.crew_messages m WHERE m.to_agent = a.id AND m.read_at IS NULL AND m.meeting_id IS NULL AND m.created_at < now() - interval '10 minutes' AND m.created_at > now() - interval '3 days')
       AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue w WHERE w.agent_id = a.id AND w.status = 'pending')
       AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue w WHERE w.agent_id = a.id AND w.created_at > now() - interval '10 minutes')
  LOOP
    BEGIN
      PERFORM public.crew_enqueue_wake(r.id, 'Unread messages are waiting for you: read your inbox and answer.', 'owner', NULL, 1);
      n := n + 1;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END LOOP;
  RETURN n;
END $f$;
REVOKE ALL ON FUNCTION public.crew_rewake_unread() FROM PUBLIC, anon, authenticated;
DO $c$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-rewake-unread';
    PERFORM cron.schedule('crew-rewake-unread', '*/5 * * * *', 'select public.crew_rewake_unread()');
  END IF;
END $c$;
