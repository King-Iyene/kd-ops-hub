-- The right people get the right (read-only) access. Agents kept saying "I do not have access to X" because the Engineering and NDI heads could read nothing at all and
-- Finance could not see income, the wallets or reconciliation. This adds read-only sources and gives each role what its job needs.
--   * every source is read-only and column-limited (no bank details, no raw payment-provider payloads, no GPS or selfies, no leave reasons or review notes)
--   * grants are only ever ADDED to allowed_sources, never removed: whatever an agent could read before it still can
--   * money still moves only through proposals the owner approves; this gives eyes, not hands
INSERT INTO public.crew_app_sources (name, relation, columns, description) VALUES
  ('revenue_entries', 'public.revenue_entries', ARRAY['id','amount_ngn','category','month','notes','created_at'], 'Income the company recorded, per month and category'),
  ('ndi_wallet_ledger', 'public.ndi_wallet_ledger', ARRAY['id','company_id','direction','amount_ngn','category','description','reference','created_at'], 'The NDI wallet: every credit and debit with its reference'),
  ('principal_wallet_ledger', 'public.principal_wallet_ledger', ARRAY['id','direction','amount_ngn','source','reference','related_batch_item_id','related_personal_transfer_id','created_at','company_id'], 'The main wallet: every credit and debit with its reference (no raw provider payload)'),
  ('reconciliation_runs', 'public.reconciliation_runs', ARRAY['id','provider','trigger_type','started_at','completed_at','items_checked','succeeded','failed','unchanged','error_message','created_at'], 'Reconciliation runs against the payment provider: how many checked, matched, failed'),
  ('paystack_reconciliation_runs', 'public.paystack_reconciliation_runs', ARRAY['id','started_at','completed_at','items_checked','items_succeeded','items_failed','items_unchanged','status','error_message','notes'], 'Paystack reconciliation runs: how many checked, matched, failed'),
  ('projects', 'public.projects', ARRAY['id','name','description','client_id','owner_id','department_id','status','priority','budget_ngn','start_date','end_date','completed_at','notes','created_at','updated_at','deleted_at'], 'Projects, owners, budgets and dates'),
  ('project_milestones', 'public.project_milestones', ARRAY['id','project_id','title','due_date','status','completed_at','sort_order','created_at'], 'Project milestones and whether they are done'),
  ('leave_requests', 'public.leave_requests', ARRAY['id','employee_id','leave_type','start_date','end_date','days_requested','status','created_at','updated_at','deleted_at','is_half_day','reviewed_at'], 'Leave requests and decisions (no reasons or review notes)'),
  ('attendance_records', 'public.attendance_records', ARRAY['id','employee_id','work_date','clock_in','clock_out','status','overtime_minutes','clock_in_via','clock_out_via'], 'Attendance per person per day (no location, selfie or notes)'),
  ('announcements', 'public.announcements', ARRAY['id','title','body','tone','expires_at','created_at'], 'Company announcements')
ON CONFLICT (name) DO UPDATE SET relation = EXCLUDED.relation, columns = EXCLUDED.columns, description = EXCLUDED.description;

WITH m(slug, srcs) AS (VALUES
  ('cfo',              ARRAY['revenue_entries','ndi_wallet_ledger','principal_wallet_ledger','reconciliation_runs','paystack_reconciliation_runs','projects','project_milestones','announcements']),
  ('finance_head',     ARRAY['revenue_entries','ndi_wallet_ledger','principal_wallet_ledger','reconciliation_runs','paystack_reconciliation_runs','projects','project_milestones']),
  ('controller',       ARRAY['revenue_entries','ndi_wallet_ledger','principal_wallet_ledger','reconciliation_runs','paystack_reconciliation_runs','projects']),
  ('ndi_head',         ARRAY['ndi_wallet_ledger','projects','project_milestones','tasks','people','clients','invoices','expenses','budgets','budget_items','revenue_entries','vendors','payment_batches']),
  ('engineering_head', ARRAY['tasks','people','projects','project_milestones','payment_anomalies','reconciliation_runs','paystack_reconciliation_runs']),
  ('people_head',      ARRAY['time_today','leave_requests','attendance_records','announcements','projects','project_milestones']),
  ('ops_head',         ARRAY['leave_requests','attendance_records','projects','project_milestones','announcements']),
  ('marketing_head',   ARRAY['invoices','revenue_entries','projects','announcements'])
)
UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT array(SELECT DISTINCT unnest(coalesce(p.allowed_sources, '{}'::text[]) || m.srcs) ORDER BY 1))
  FROM m JOIN public.crew_agents a ON a.slug = m.slug
 WHERE p.agent_id = a.id;
