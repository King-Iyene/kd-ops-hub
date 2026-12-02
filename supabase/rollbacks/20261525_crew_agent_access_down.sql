-- Undo 20261525000000_crew_agent_access.sql: take the ten added sources away from every agent and remove them.
UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT coalesce(array_agg(s ORDER BY s), '{}'::text[]) FROM unnest(p.allowed_sources) s
                           WHERE s NOT IN ('revenue_entries','ndi_wallet_ledger','principal_wallet_ledger','reconciliation_runs','paystack_reconciliation_runs','projects','project_milestones','leave_requests','attendance_records','announcements'));
-- note: this also removes a grant that existed before the migration for these names; none of them was granted to anyone before it.
DELETE FROM public.crew_app_sources WHERE name IN ('revenue_entries','ndi_wallet_ledger','principal_wallet_ledger','reconciliation_runs','paystack_reconciliation_runs','projects','project_milestones','leave_requests','attendance_records','announcements');
