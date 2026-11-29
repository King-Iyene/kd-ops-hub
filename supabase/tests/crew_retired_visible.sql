-- Run inside a transaction and ROLL BACK (nothing is kept). Checks that the owner can read retired agents, that nobody else can, and that
-- successor_id is set for the merged agents. Usage: BEGIN; \i this file; ... ROLLBACK;
BEGIN;
-- apply the migration body here (copy of 20261491000000_crew_retired_visible.sql)
-- then:
-- SELECT slug, active, (SELECT slug FROM public.crew_agents s WHERE s.id = o.successor_id) AS successor FROM public.crew_agents o WHERE NOT active ORDER BY slug;
-- SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"<owner profile id>"}'; SELECT count(*) FROM public.crew_agents WHERE NOT active;  -- > 0
-- SET LOCAL request.jwt.claims = '{"sub":"<anyone else>"}';  SELECT count(*) FROM public.crew_agents WHERE NOT active;  -- 0
ROLLBACK;
