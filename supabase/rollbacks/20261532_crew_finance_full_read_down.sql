-- Takes the new sources back out of every agent and out of the catalogue. (A few sources some agents already had, such as announcements or project_milestones, are left in place.)
UPDATE public.crew_agent_private p
   SET allowed_sources = ARRAY(SELECT s FROM unnest(p.allowed_sources) s WHERE s NOT IN (
         'bank_statements','statement_entries','payroll_run_items','payslips','payslip_adjustments','payroll_run_variance','salary_history','employee_earnings','employee_deductions',
         'staff_loans','staff_loan_repayments','employee_loans','employee_advances','advance_requests','compliance_filings','tax_remittances','fx_rates','approval_limits',
         'pay_schedules','pay_groups','placement_payments','time_invoices','contractors')), updated_at = now();

DELETE FROM public.crew_app_sources WHERE name IN (
  'bank_statements','statement_entries','payroll_run_items','payslips','payslip_adjustments','payroll_run_variance','salary_history','employee_earnings','employee_deductions',
  'staff_loans','staff_loan_repayments','employee_loans','employee_advances','advance_requests','compliance_filings','tax_remittances','fx_rates','approval_limits',
  'pay_schedules','pay_groups','placement_payments','time_invoices','contractors');
