-- Rolled-back test for 20261491_crew_retired_visible: applies the migration body inside a DO block, checks the result and always ends with an exception, so nothing
-- is kept. Expected message: inactive_total=N owner_sees=N other_sees=0 and every retired agent mapped to its successor.
DO $t$
DECLARE v_owner uuid; v_other uuid; n_owner int; n_other int; v_map text; v_before int;
BEGIN
  SELECT owner_profile_id INTO v_owner FROM public.crew_settings WHERE id;
  SELECT id INTO v_other FROM public.profiles WHERE id <> v_owner LIMIT 1;
  SELECT count(*) INTO v_before FROM public.crew_agents WHERE NOT active;
  ALTER TABLE public.crew_agents ADD COLUMN IF NOT EXISTS successor_id uuid REFERENCES public.crew_agents(id) ON DELETE SET NULL;
  DROP POLICY IF EXISTS crew_agents_owner_reads_retired ON public.crew_agents;
  CREATE POLICY crew_agents_owner_reads_retired ON public.crew_agents FOR SELECT TO authenticated USING (NOT active AND public.crew_is_company_owner());
  UPDATE public.crew_agents o SET successor_id = s.id
  FROM (VALUES ('fpa', 'controller'), ('revenue', 'controller'), ('payroll', 'controller'), ('treasury', 'controller'),
               ('tasks_head', 'people_head'), ('product_head', 'people_head'), ('compliance_head', 'finance_head')) AS m(old_slug, new_slug)
  JOIN public.crew_agents s ON s.slug = m.new_slug
  WHERE o.slug = m.old_slug AND o.id <> s.id AND NOT o.active AND o.successor_id IS NULL;
  SELECT string_agg(o.slug || '->' || coalesce(s.slug, 'NONE'), ', ' ORDER BY o.slug) INTO v_map FROM public.crew_agents o LEFT JOIN public.crew_agents s ON s.id = o.successor_id WHERE NOT o.active;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n_owner FROM public.crew_agents WHERE NOT active;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO n_other FROM public.crew_agents WHERE NOT active;
  RAISE EXCEPTION 'RESULT inactive_total=% owner_sees=% other_sees=% map=[%]', v_before, n_owner, n_other, v_map;
END $t$;
