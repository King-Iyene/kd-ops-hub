-- Removes the two paragraphs added by 20261535, puts the ledger watch back to twice a day, Hale back to high effort, and the budget back to 10,000,000 at 80 percent.
UPDATE public.crew_agent_private
   SET instructions = replace(regexp_replace(regexp_replace(instructions,
         'WORK LEAN AND FAST \(owner, 2026-12-02\)[^\n]*\n\n', ''),
         'CHALLENGE THE OWNER \(owner, 2026-12-02\)[^\n]*\n\n', ''),
         'once a day (18:00 Lagos)', 'twice a day (08:00 and 18:00 Lagos)'),
       updated_at = now()
 WHERE instructions LIKE '%WORK LEAN AND FAST (owner, 2026-12-02)%' OR instructions LIKE '%CHALLENGE THE OWNER (owner, 2026-12-02)%' OR instructions LIKE '%once a day (18:00 Lagos)%';

DO $c$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-ledger-watch';
    PERFORM cron.schedule('crew-ledger-watch', '0 7,17 * * *', 'select public.crew_ledger_watch()');
  END IF;
END $c$;

UPDATE public.crew_agent_private p SET effort = 'high', updated_at = now() FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'cfo' AND p.effort = 'medium';
UPDATE public.crew_limits SET daily_token_budget = 10000000, warn_percent = 80, updated_at = now() WHERE id AND daily_token_budget = 6000000;
