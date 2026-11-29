-- The unread-message sweep also re-wakes agents whose unread message belongs to a CLOSED meeting (action items), not only plain messages.
CREATE OR REPLACE FUNCTION public.crew_rewake_unread() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN
    SELECT a.id FROM public.crew_agents a
     WHERE a.active AND NOT a.paused
       AND EXISTS (SELECT 1 FROM public.crew_messages m WHERE m.to_agent = a.id AND m.read_at IS NULL AND m.created_at < now() - interval '10 minutes' AND m.created_at > now() - interval '3 days'
                     AND (m.meeting_id IS NULL OR EXISTS (SELECT 1 FROM public.crew_meetings mt WHERE mt.id = m.meeting_id AND mt.status = 'closed')))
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
