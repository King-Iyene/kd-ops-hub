-- The owner (2026-12-02): "each agent has the necessary access to KDOps (all the detail, expenses, etc.)". The finance team (Hale, Charles, Edmund) could read the
-- main books but not the bank statement lines, payroll lines, payslips, loans, advances, tax remittances, compliance filings, FX rates or approval limits,
-- which is what a CFO and a controller need to reconcile, audit payroll and prepare filings. This adds those as READ sources. Safe to run twice.
-- What is never exposed: bank account numbers (only the bank name and period of a statement), the file paths of statements and payslips, e-mail addresses, phone numbers,
-- identity numbers, tax ids, recipient codes, and anything credential-like on contractors. Agents still cannot write to any of these: writes stay proposals the owner approves.
-- Rollback: supabase/rollbacks/20261532_crew_finance_full_read_down.sql

INSERT INTO public.crew_app_sources (name, relation, columns, description) VALUES
  ('bank_statements', 'public.bank_statements', ARRAY['id','bank_name','period_start','period_end','created_at'],
   'Bank statements that were uploaded: which bank and which period (never the account number or the file)'),
  ('statement_entries', 'public.statement_entries', ARRAY['id','statement_id','entry_date','description','amount_ngn','reference','direction','matched_type','matched_id','matched_at','matched_by','created_at'],
   'The lines of the uploaded bank statements, and what each was matched to. The bank statement is the source of truth over every internal record'),
  ('payroll_run_items', 'public.payroll_run_items', ARRAY['id','payroll_run_id','employee_id','employee_name','gross_ngn','paye_ngn','pension_ngn','nhf_ngn','nhis_ngn','avc_ngn','net_ngn','excluded','created_at','updated_at'],
   'One line per person in each payroll run: gross, PAYE, pension, NHF, net. Finance team only; for payroll audit and reconciliation, never to be repeated outside finance'),
  ('payslips', 'public.payslips', ARRAY['id','payroll_run_id','employee_id','employee_name','period','gross_ngn','paye_ngn','pension_ngn','nhf_ngn','nhis_ngn','avc_ngn','net_ngn','deductions_ngn','deductions_json','earnings_json','rent_relief_ngn','life_assurance_relief_ngn','batch_item_id','excluded','created_at','updated_at'],
   'Payslips: the figures per person per period (no e-mail address, no file). Finance team only'),
  ('payslip_adjustments', 'public.payslip_adjustments', ARRAY['id','payroll_run_id','employee_id','kind','description','amount_ngn','taxable','created_by','created_at'],
   'One-off adjustments added to a payslip in a payroll run'),
  ('payroll_run_variance', 'public.payroll_run_variance', ARRAY['payroll_run_id','prior_period','prior_burn_ngn','current_burn_ngn','variance_pct','severity','reason','computed_at'],
   'How each payroll run differs from the one before it, and how serious the system rates it'),
  ('salary_history', 'public.salary_history', ARRAY['id','employee_id','effective_date','old_salary_ngn','new_salary_ngn','old_basic_ngn','new_basic_ngn','old_housing_ngn','new_housing_ngn','old_transport_ngn','new_transport_ngn','old_other_ngn','new_other_ngn','change_type','reason','changed_by','changed_at'],
   'Salary changes over time per person. Finance team only'),
  ('employee_earnings', 'public.employee_earnings', ARRAY['id','entity_id','entity_type','description','amount_ngn','currency','frequency','earning_type','is_taxable','start_date','end_date','status','created_by','created_at'],
   'Recurring earnings and allowances set up for staff and contractors'),
  ('employee_deductions', 'public.employee_deductions', ARRAY['id','entity_id','entity_type','description','amount_ngn','frequency','start_date','end_date','total_deductible_amount','amount_deducted_to_date','status','created_by','created_at','staff_loan_id'],
   'Recurring deductions taken from pay, with how much has been deducted so far'),
  ('staff_loans', 'public.staff_loans', ARRAY['id','employee_id','loan_type','principal_ngn','interest_rate_pct','tenure_months','monthly_deduction_ngn','outstanding_ngn','status','approved_by','approved_at','disbursed_at','purpose','notes','repayment_method','created_at','updated_at'],
   'Staff loans: principal, what is still outstanding and the monthly deduction'),
  ('staff_loan_repayments', 'public.staff_loan_repayments', ARRAY['id','loan_id','amount_ngn','repayment_type','payroll_run_id','period','notes','created_at'],
   'Each repayment of a staff loan'),
  ('employee_loans', 'public.employee_loans', ARRAY['id','employee_id','amount_ngn','interest_rate_pct','tenure_months','monthly_installment_ngn','disbursement_date','first_repayment_date','purpose','deduct_from_payroll','status','approved_by','approved_at','notes','created_at','updated_at'],
   'Employee loans (the older loan record)'),
  ('employee_advances', 'public.employee_advances', ARRAY['id','employee_id','source_batch_id','source_batch_item_id','amount_ngn','outstanding_ngn','repayment_months','deduction_per_month','start_period','status','notes','created_at'],
   'Salary advances paid out and what is still outstanding'),
  ('advance_requests', 'public.advance_requests', ARRAY['id','employee_id','amount_ngn','repayment_months','reason','status','reviewed_by','reviewed_at','rejection_reason','advance_id','created_at'],
   'Requests for a salary advance and the decision'),
  ('compliance_filings', 'public.compliance_filings', ARRAY['id','kind','period','due_date','filed_at','filed_by','amount_ngn','reference','notes','status','payroll_run_id','breakdown_json','auto_calculated_at','company_id','created_at','updated_at'],
   'Tax, pension and other compliance filings: what is due, when, and whether it is filed'),
  ('tax_remittances', 'public.tax_remittances', ARRAY['id','company_id','remittance_type','period_month','amount_ngn','due_date','remitted_at','status','receipt_url','provider_reference','payroll_run_id','notes','created_by','remitted_by','confirmed_by','confirmed_at','created_at','updated_at'],
   'Payroll tax and pension remittances: due, paid, confirmed'),
  ('fx_rates', 'public.fx_rates', ARRAY['id','base','quote','rate','source','status','prev_rate','deviation_pct','note','fetched_at','valid_from','created_by','reviewed_by','reviewed_at','created_at'],
   'FX rates the system holds, with their source and review status. Never mix rate types'),
  ('approval_limits', 'public.approval_limits', ARRAY['role','max_approve_ngn','updated_at'],
   'The most each role may approve on its own'),
  ('pay_schedules', 'public.pay_schedules', ARRAY['id','name','frequency','anchor_day','second_anchor_day','day_adjustment','processing_lead_days','cutoff_lead_days','auto_approve','is_active','auto_disburse_hour_local','auto_schedule_disbursement','schedule_kind','linked_schedule_id','allowance_context','auto_pay','created_at','updated_at'],
   'How and when each group is paid'),
  ('pay_groups', 'public.pay_groups', ARRAY['id','name','description','pay_schedule_id','role_filter','is_active','company_id','created_at','updated_at'],
   'Pay groups and the schedule each follows'),
  ('placement_payments', 'public.placement_payments', ARRAY['id','placement_id','month','gross_amount_ngn','commission_ngn','net_employee_ngn','gross_amount_usd','fx_rate_used','status','auto_verified','paid_at','verified_at','period_start','period_end','hours_worked','days_worked','client_paid','client_paid_at','client_paid_ref','operator_paid','operator_paid_at','operator_paid_ref','fx_rate_locked','notes','created_at'],
   'Placement (staffing) payments per month: what the client paid, what the operator was paid, the commission and the FX rate used'),
  ('time_invoices', 'public.time_invoices', ARRAY['id','client_id','invoice_number','issue_date','due_date','status','subtotal','total','created_at'],
   'Invoices raised from tracked time'),
  ('contractors', 'public.contractors', ARRAY['id','full_name','status','default_amount_ngn','pay_amount_usd_minor','service_type','wht_rate','tags','onboarding_complete','agreement_signed','onboarded_at','kyc_document_uploaded','bvn_verified','created_at','deleted_at','is_anonymised'],
   'Contractors: who they are, what they are paid by default and their onboarding state (no bank, contact or identity details, no credentials)')
ON CONFLICT (name) DO UPDATE SET relation = EXCLUDED.relation, columns = EXCLUDED.columns, description = EXCLUDED.description;

-- Hale, Charles, Edmund: all of the above.
UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT array(SELECT DISTINCT unnest(coalesce(p.allowed_sources, '{}'::text[]) || ARRAY[
         'bank_statements','statement_entries','payroll_run_items','payslips','payslip_adjustments','payroll_run_variance','salary_history','employee_earnings','employee_deductions',
         'staff_loans','staff_loan_repayments','employee_loans','employee_advances','advance_requests','compliance_filings','tax_remittances','fx_rates','approval_limits',
         'pay_schedules','pay_groups','placement_payments','time_invoices','contractors','announcements','project_milestones']) ORDER BY 1)),
       updated_at = now()
  FROM public.crew_agents a
 WHERE p.agent_id = a.id AND a.slug IN ('cfo', 'finance_head', 'controller');

-- Arthur (engineering head) must be able to see what an agent reports as broken, so he reads the money and operations data too, but NOT the per-person pay, bank statement or loan data.
UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT array(SELECT DISTINCT unnest(coalesce(p.allowed_sources, '{}'::text[]) || ARRAY[
         'announcements','budgets','budget_items','clients','expenses','invoices','payment_batches','payment_items','payroll_runs','principal_wallet_ledger','ndi_wallet_ledger','revenue_entries',
         'subscriptions','subscription_payments','vendors','vehicles','people','recurring_schedules','loan_repayments','compliance_filings','tax_remittances','fx_rates','approval_limits','pay_schedules','pay_groups',
         'daily_reports','daily_report_status','attendance_records','leave_requests','time_today']) ORDER BY 1)),
       updated_at = now()
  FROM public.crew_agents a
 WHERE p.agent_id = a.id AND a.slug = 'engineering_head';

-- The other executives get what their own role needs and no money detail: Charlotte (marketing) the clients, projects, tasks and people; Henry (operations) the clients, vendors and invoices.
UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT array(SELECT DISTINCT unnest(coalesce(p.allowed_sources, '{}'::text[]) || ARRAY['clients','projects','tasks','people','announcements']) ORDER BY 1)), updated_at = now()
  FROM public.crew_agents a WHERE p.agent_id = a.id AND a.slug = 'marketing_head';
UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT array(SELECT DISTINCT unnest(coalesce(p.allowed_sources, '{}'::text[]) || ARRAY['clients','vendors','invoices']) ORDER BY 1)), updated_at = now()
  FROM public.crew_agents a WHERE p.agent_id = a.id AND a.slug = 'ops_head';
