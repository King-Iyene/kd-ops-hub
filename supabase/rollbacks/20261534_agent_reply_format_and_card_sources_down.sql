-- Removes the three paragraphs added by 20261534 (each is one line followed by a blank line), the two lesson notes, the ledger watch job, and puts the unread sweep back to its 10-minute rhythm.
UPDATE public.crew_agent_private
   SET instructions = regexp_replace(regexp_replace(regexp_replace(instructions,
         'HOW TO WRITE TO THE OWNER \(owner, 2026-12-02\)[^\n]*\n\n', ''),
         'EVERY MONEY CARD NAMES ITS SOURCE \(owner, 2026-12-02[^\n]*\n\n', ''),
         'LEDGER WATCH \(owner, 2026-12-02\)[^\n]*\n\n', ''),
       updated_at = now()
 WHERE instructions LIKE '%HOW TO WRITE TO THE OWNER (owner, 2026-12-02)%'
    OR instructions LIKE '%EVERY MONEY CARD NAMES ITS SOURCE (owner, 2026-12-02%'
    OR instructions LIKE '%LEDGER WATCH (owner, 2026-12-02)%';

UPDATE public.crew_notes SET status = 'retired', retired_at = now()
 WHERE status = 'active' AND source = 'owner_feedback' AND body LIKE 'Owner correction 2026-12-02: every money card names Paid from, Paid to and Seen in;%';

DO $c$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-ledger-watch';
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-rewake-unread';
    PERFORM cron.schedule('crew-rewake-unread', '*/5 * * * *', 'select public.crew_rewake_unread()');
  END IF;
END $c$;
DROP FUNCTION IF EXISTS public.crew_ledger_watch();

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
