-- The Crew (the AI executives) belongs to ONE person: the owner named in crew_settings.owner_profile_id (King Iyene).
--
-- What was wrong: crew_is_owner() meant "any Super Admin". Every Crew table is readable under that rule (messages, proposals, orders, notes, runs, the
-- ledger, knowledge, the Cliq log), every Crew function that asks it let any Super Admin act, and the Crew's banners and notifications appeared for every
-- Super Admin. So other people with the Super Admin role could read, and be told about, what the agents wrote.
--
-- Now crew_is_owner() is true only for the named owner. If NO owner is named at all (the setting is empty), it falls back to "Super Admin" so a missing
-- setting can never lock the company out of its own Crew. Everything that asks crew_is_owner() follows, because they all call this one function:
-- the table policies, the approve / reject / order / hire / fire / settings functions, the standing permissions and the Cliq settings.
-- Not touched: crew_is_company_owner() (already strict), crew_can_see_agents() and crew_set_office_viewers() (the owner chooses who may SEE the agents and
-- chat with them, and a viewer reads only their own conversation), and the Ops Agent (a different system).
--
-- Rollback: supabase/rollbacks/20261505_crew_owner_only_down.sql
CREATE OR REPLACE FUNCTION public.crew_is_owner() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN (SELECT s.owner_profile_id FROM public.crew_settings s WHERE s.id) IS NOT NULL THEN public.crew_is_company_owner()
    ELSE coalesce(public.current_user_role() = 'super_admin', false)
  END
$$;
REVOKE ALL ON FUNCTION public.crew_is_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_is_owner() TO authenticated, service_role;
