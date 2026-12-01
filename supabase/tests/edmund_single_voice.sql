-- Run against a scratch database with crew_agents and crew_agent_private: applies the migration twice, checks the rule is there once, then the rollback restores the original text.
BEGIN;
CREATE TEMP TABLE _before AS SELECT p.instructions AS i FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.slug = 'controller';
\i supabase/migrations/20261516000000_edmund_single_voice.sql
\i supabase/migrations/20261516000000_edmund_single_voice.sql
DO $$ DECLARE n int; s text; BEGIN
  SELECT p.instructions INTO s FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.slug = 'controller';
  n := (length(s) - length(replace(s, 'SINGLE VOICE RULE', ''))) / length('SINGLE VOICE RULE');
  IF n <> 1 THEN RAISE EXCEPTION 'rule present % times, expected 1', n; END IF;
  IF s NOT LIKE 'SINGLE VOICE RULE%' THEN RAISE EXCEPTION 'rule is not at the start'; END IF;
END $$;
\i supabase/rollbacks/20261516_edmund_single_voice_down.sql
DO $$ BEGIN
  IF (SELECT p.instructions FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.slug = 'controller') IS DISTINCT FROM (SELECT i FROM _before) THEN RAISE EXCEPTION 'rollback did not restore the original text'; END IF;
END $$;
ROLLBACK;
SELECT 'edmund_single_voice: ok' AS result;
