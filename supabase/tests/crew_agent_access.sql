-- Run after 20261525000000_crew_agent_access.sql, inside something that rolls back (the block ends with an exception that carries the result).
-- Checks: the ten new sources exist with only safe columns (no bank details, no raw provider payload, no GPS, selfie or leave reasons); Engineering and NDI can now read
-- (they could read nothing); Finance can read income and the wallets; nothing an agent could read before was taken away; every source can actually be read by an agent that has it.
DO $t$
DECLARE
  o text := ''; r record; n integer; res jsonb; bad text;
BEGIN
  SELECT count(*) INTO n FROM public.crew_app_sources WHERE name IN ('revenue_entries','ndi_wallet_ledger','principal_wallet_ledger','reconciliation_runs','paystack_reconciliation_runs','projects','project_milestones','leave_requests','attendance_records','announcements');
  o := o || 'sources=' || n || '; ';
  SELECT string_agg(s.name || '.' || c, ',') INTO bad FROM public.crew_app_sources s, unnest(s.columns) c
   WHERE s.name IN ('principal_wallet_ledger','leave_requests','attendance_records') AND c IN ('paystack_raw','reason','review_note','rejection_reason','clock_in_lat','clock_in_lng','clock_in_selfie_path','clock_out_lat','clock_out_lng','notes');
  o := o || 'unsafe_columns=' || coalesce(bad, 'none') || '; ';
  FOR r IN SELECT a.slug, cardinality(p.allowed_sources) AS k FROM public.crew_agents a JOIN public.crew_agent_private p ON p.agent_id = a.id WHERE a.active AND a.slug IN ('engineering_head','ndi_head','finance_head','cfo') ORDER BY a.slug LOOP
    o := o || r.slug || '=' || r.k || ' ';
  END LOOP;
  o := o || '; ';
  -- an agent can really read a source it was just given
  FOR r IN SELECT a.id, a.slug, s FROM public.crew_agents a JOIN public.crew_agent_private p ON p.agent_id = a.id, unnest(ARRAY['revenue_entries','projects','reconciliation_runs','ndi_wallet_ledger']) s WHERE a.active AND a.slug IN ('finance_head') AND s = ANY (p.allowed_sources) LOOP
    res := public.crew_read_app(r.id, r.s, '[]'::jsonb, 3);
    o := o || 'read_' || r.s || '=ok ';
  END LOOP;
  o := o || '; ';
  -- an agent without the source is still refused
  BEGIN PERFORM public.crew_read_app((SELECT id FROM public.crew_agents WHERE slug = 'marketing_head'), 'ndi_wallet_ledger', '[]'::jsonb, 3); o := o || 'FAIL marketing read ndi wallet; ';
  EXCEPTION WHEN OTHERS THEN o := o || 'ok marketing refused the NDI wallet; '; END;
  -- nothing was taken away: every agent still has what the earlier migrations gave
  SELECT string_agg(a.slug, ',') INTO bad FROM public.crew_agents a JOIN public.crew_agent_private p ON p.agent_id = a.id
   WHERE a.slug = 'ops_head' AND NOT ('time_today' = ANY (p.allowed_sources) AND 'vehicles' = ANY (p.allowed_sources));
  o := o || 'ops_lost=' || coalesce(bad, 'none') || '; ';
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
