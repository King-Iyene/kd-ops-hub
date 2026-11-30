-- Rolls back 20261505000000_crew_owner_only.sql: any Super Admin is the Crew's owner again (the rule of 20261453).
CREATE OR REPLACE FUNCTION public.crew_is_owner() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(public.current_user_role() = 'super_admin', false)
$$;
