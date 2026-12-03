-- Owner request 2026-12-02: the finance agents build the whole DRAFT themselves (a batch payment, a payroll run) and review expense claims, "not partly".
-- They still cannot approve anything or send money: a draft is a draft, and the owner approves and pays in the app.
--
--   draft.batch_payment  payload {pay_group, employees?, name, payment_date, narration?, expect_total, expect_count}
--       The database builds a DRAFT payment batch from the stored salaries and bank details of the named NDI pay group (everyone, or the people named).
--       The agent never sees an account number. It must state the total and head-count it expects; if the database computes anything else, nothing is created.
--   draft.payroll_run    payload {pay_group, employees?, period 'YYYY-MM', name?, expect_total, expect_count}
--       The database builds a DRAFT payroll run and its lines for NDI (no statutory deductions, like September). Any other company is refused: PAYE is computed in the app.
--   advice.expense_review  payload {expense_id, recommendation 'approve'|'reject'|'query', reason}
--       The database runs the checks itself (duplicate, same receipt, no receipt, anomaly, size against the category) and stores the review beside the claim.
--       It never changes the claim. Approving or rejecting stays with the owner. A recommendation to approve is refused when the checks show a duplicate.
-- All three are applied the moment they are proposed (crew_auto_apply). On any failure nothing is written and the proposal stays pending with the reason in "error".
-- Rollback: supabase/rollbacks/20261539_agents_draft_finance_down.sql

CREATE TABLE IF NOT EXISTS public.crew_expense_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.crew_agents(id) ON DELETE CASCADE,
  proposal_id uuid REFERENCES public.crew_proposals(id) ON DELETE SET NULL,
  recommendation text NOT NULL CHECK (recommendation IN ('approve', 'reject', 'query')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 1000),
  checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (expense_id, agent_id)
);
ALTER TABLE public.crew_expense_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_expense_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_expense_reviews TO authenticated;
DROP POLICY IF EXISTS crew_expense_reviews_owner_read ON public.crew_expense_reviews;
CREATE POLICY crew_expense_reviews_owner_read ON public.crew_expense_reviews FOR SELECT TO authenticated USING (public.crew_is_owner());

CREATE OR REPLACE FUNCTION public.crew_exec_draft(p_proposal uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE
  r public.crew_proposals; ag public.crew_agents; perm public.crew_agent_private; pl jsonb;
  v_ndi constant uuid := 'bfe9838a-52f0-4f52-8279-07edd87774ed';
  v_group public.pay_groups; v_names text[]; v_missing text; v_nobank text; v_n integer; v_tot numeric; v_exp_tot numeric; v_exp_n integer;
  v_batch uuid; v_run uuid; v_seg uuid; v_period text; v_name text; v_date date; v_narr text; v_status text;
  e public.expenses; v_rec text; v_reason text; v_dup integer; v_same integer; v_med numeric; v_checks jsonb;
BEGIN
  IF current_setting('crew.auto_apply', true) IS DISTINCT FROM p_proposal::text THEN RAISE EXCEPTION 'only the proposal trigger may run this'; END IF;
  SELECT * INTO r FROM public.crew_proposals WHERE id = p_proposal;
  IF NOT FOUND OR r.status <> 'pending' THEN RAISE EXCEPTION 'this proposal is not waiting'; END IF;
  SELECT * INTO ag FROM public.crew_agents WHERE id = r.agent_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'the agent is no longer active'; END IF;
  IF ag.role NOT IN ('cfo', 'finance_head', 'accountant') THEN RAISE EXCEPTION 'only the finance team prepares drafts and reviews claims'; END IF;
  perm := public.crew_agent_perms(r.agent_id);
  IF NOT (r.action = ANY (perm.allowed_actions)) THEN RAISE EXCEPTION 'this agent may no longer propose %', r.action; END IF;
  pl := coalesce(r.payload, '{}'::jsonb);

  IF r.action IN ('draft.batch_payment', 'draft.payroll_run') THEN
    SELECT * INTO v_group FROM public.pay_groups WHERE lower(btrim(name)) = lower(btrim(pl ->> 'pay_group'));
    IF NOT FOUND THEN RAISE EXCEPTION 'no pay group called "%"', coalesce(pl ->> 'pay_group', '(none given)'); END IF;
    IF v_group.company_id <> v_ndi THEN RAISE EXCEPTION 'agents draft only NDI pay: the other companies have PAYE and pension that are worked out in the app. Tell the owner and he drafts it there.'; END IF;
    IF jsonb_typeof(pl -> 'expect_total') IS DISTINCT FROM 'number' OR jsonb_typeof(pl -> 'expect_count') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'state expect_total and expect_count: the total and head-count you worked out, so the database can check them';
    END IF;
    v_exp_tot := (pl ->> 'expect_total')::numeric; v_exp_n := (pl ->> 'expect_count')::integer;
    IF jsonb_typeof(pl -> 'employees') = 'array' AND jsonb_array_length(pl -> 'employees') > 0 THEN
      SELECT array_agg(lower(regexp_replace(btrim(x), '\s+', ' ', 'g'))) INTO v_names FROM jsonb_array_elements_text(pl -> 'employees') x;
    END IF;

    CREATE TEMP TABLE IF NOT EXISTS pg_temp.crew_draft_people (id uuid, full_name text, amount numeric, bank_ok boolean) ON COMMIT DROP;
    TRUNCATE pg_temp.crew_draft_people;
    INSERT INTO pg_temp.crew_draft_people
      SELECT p.id, p.full_name, p.salary_ngn,
             (coalesce(p.bank_account_number, p.account_number) IS NOT NULL AND p.bank_name IS NOT NULL AND coalesce(p.bank_account_name, p.account_name) IS NOT NULL)
        FROM public.profiles p
       WHERE p.deleted_at IS NULL AND p.status = 'active' AND p.pay_group_id = v_group.id AND coalesce(p.salary_ngn, 0) > 0
         AND (v_names IS NULL OR lower(regexp_replace(btrim(p.full_name), '\s+', ' ', 'g')) = ANY (v_names));
    IF v_names IS NOT NULL THEN
      SELECT string_agg(n, '; ') INTO v_missing FROM unnest(v_names) n
       WHERE NOT EXISTS (SELECT 1 FROM pg_temp.crew_draft_people d WHERE lower(regexp_replace(btrim(d.full_name), '\s+', ' ', 'g')) = n);
      IF v_missing IS NOT NULL THEN RAISE EXCEPTION 'not active with a salary in %: %', v_group.name, v_missing; END IF;
    END IF;
    SELECT count(*), coalesce(sum(amount), 0), string_agg(full_name, '; ') FILTER (WHERE NOT bank_ok) INTO v_n, v_tot, v_nobank FROM pg_temp.crew_draft_people;
    IF v_n = 0 THEN RAISE EXCEPTION 'nobody to pay in %', v_group.name; END IF;
    IF v_tot <> v_exp_tot OR v_n <> v_exp_n THEN
      RAISE EXCEPTION 'the numbers do not match: the database has % people totalling NGN %, you stated % people totalling NGN %. Nothing was created.', v_n, v_tot, v_exp_n, v_exp_tot;
    END IF;
    v_name := nullif(btrim(coalesce(pl ->> 'name', '')), '');

    IF r.action = 'draft.batch_payment' THEN
      IF v_nobank IS NOT NULL THEN RAISE EXCEPTION 'no complete bank details on file for: %', v_nobank; END IF;
      IF v_name IS NULL THEN RAISE EXCEPTION 'the batch needs a name'; END IF;
      v_date := (pl ->> 'payment_date')::date;
      IF v_date IS NULL THEN RAISE EXCEPTION 'the batch needs a payment_date (YYYY-MM-DD)'; END IF;
      IF EXISTS (SELECT 1 FROM public.payment_batches WHERE lower(name) = lower(v_name) AND deleted_at IS NULL AND status <> 'cancelled') THEN RAISE EXCEPTION 'a batch called "%" already exists', v_name; END IF;
      v_narr := left(coalesce(nullif(btrim(pl ->> 'narration'), ''), 'KDOps · ' || v_name), 200);
      INSERT INTO public.payment_batches (name, status, batch_type, payment_category, provider, payment_date, total_amount, beneficiary_count, payment_narration_at_dispatch, notes, is_quick_pay)
      VALUES (left(v_name, 160), 'draft', 'contractor', 'contractor_payment', 'paystack', v_date, v_tot, v_n, v_narr,
              'Draft prepared by agent ' || ag.name || ' (proposal ' || left(r.id::text, 8) || '). Not approved, not sent.', false) RETURNING id INTO v_batch;
      INSERT INTO public.batch_items (batch_id, employee_id, item_type, full_name, account_number, bank_name, account_name, amount_ngn, status, provider, paystack_recipient_code)
      SELECT v_batch, p.id, 'contractor', p.full_name, coalesce(p.bank_account_number, p.account_number), p.bank_name, coalesce(p.bank_account_name, p.account_name), p.salary_ngn, 'pending', 'paystack', p.paystack_recipient_code
        FROM public.profiles p JOIN pg_temp.crew_draft_people d ON d.id = p.id;
      SELECT status INTO v_status FROM public.payment_batches WHERE id = v_batch;
      IF v_status <> 'draft' THEN RAISE EXCEPTION 'the batch did not stay a draft'; END IF;
      PERFORM public.log_audit('crew_draft_batch', format('Draft batch %s (%s people, NGN %s) by %s', v_name, v_n, v_tot, ag.name), jsonb_build_object('proposal', r.id, 'batch', v_batch));
      RETURN jsonb_build_object('kind', 'batch', 'batch_id', v_batch, 'name', v_name, 'status', 'draft', 'people', v_n, 'total_ngn', v_tot);
    END IF;

    -- draft.payroll_run
    v_period := pl ->> 'period';
    IF v_period IS NULL OR v_period !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'the payroll run needs period as YYYY-MM'; END IF;
    SELECT payroll_segment_id INTO v_seg FROM public.payroll_runs WHERE company_id = v_ndi AND payroll_segment_id IS NOT NULL ORDER BY created_at DESC LIMIT 1;
    IF v_seg IS NULL THEN RAISE EXCEPTION 'no NDI payroll segment found: draft the first run in the app'; END IF;
    v_name := left(coalesce(v_name, 'NDI ' || to_char(to_date(v_period || '-01', 'YYYY-MM-DD'), 'FMMonth YYYY') || ' Payroll'), 120);
    SELECT id, status INTO v_run, v_status FROM public.payroll_runs WHERE company_id = v_ndi AND period = v_period AND payroll_segment_id = v_seg AND status <> 'paid' AND status <> 'cancelled' FOR UPDATE;
    IF v_run IS NOT NULL AND v_status <> 'draft' THEN RAISE EXCEPTION 'the % run for % is already % (it is not a draft any more): leave it to the owner', 'NDI', v_period, v_status; END IF;
    IF v_run IS NULL THEN
      INSERT INTO public.payroll_runs (period, payroll_segment_id, company_id, total_contractor_ngn, total_employee_ngn, total_expenses_ngn, paye_ngn, pension_ngn, nhf_ngn, employer_pension_ngn, total_burn_ngn, status, run_options, period_type, employee_count, custom_name, notes)
      VALUES (v_period, v_seg, v_ndi, 0, v_tot, 0, 0, 0, 0, 0, v_tot, 'draft', '{"include_ewa": false, "include_advances": false, "include_deductions": false}'::jsonb, 'monthly', v_n, v_name,
              'Draft prepared by agent ' || ag.name || ' (proposal ' || left(r.id::text, 8) || '). Not approved, not paid.') RETURNING id INTO v_run;
    ELSE
      UPDATE public.payroll_runs SET total_employee_ngn = v_tot, total_burn_ngn = v_tot, employee_count = v_n, custom_name = v_name WHERE id = v_run;
      DELETE FROM public.payroll_run_items WHERE payroll_run_id = v_run;
    END IF;
    INSERT INTO public.payroll_run_items (payroll_run_id, employee_id, employee_name, gross_ngn, paye_ngn, pension_ngn, nhf_ngn, nhis_ngn, avc_ngn, net_ngn, excluded)
    SELECT v_run, d.id, d.full_name, d.amount, 0, 0, 0, 0, 0, d.amount, false FROM pg_temp.crew_draft_people d;
    SELECT status INTO v_status FROM public.payroll_runs WHERE id = v_run;
    IF v_status <> 'draft' THEN RAISE EXCEPTION 'the payroll run did not stay a draft'; END IF;
    PERFORM public.log_audit('crew_draft_payroll', format('Draft payroll %s (%s people, NGN %s) by %s', v_name, v_n, v_tot, ag.name), jsonb_build_object('proposal', r.id, 'run', v_run));
    RETURN jsonb_build_object('kind', 'payroll_run', 'run_id', v_run, 'name', v_name, 'status', 'draft', 'people', v_n, 'total_ngn', v_tot, 'bank_details_missing', v_nobank);

  ELSIF r.action = 'advice.expense_review' THEN
    v_rec := pl ->> 'recommendation'; v_reason := btrim(coalesce(pl ->> 'reason', ''));
    IF v_rec NOT IN ('approve', 'reject', 'query') THEN RAISE EXCEPTION 'recommendation must be approve, reject or query'; END IF;
    IF char_length(v_reason) < 10 THEN RAISE EXCEPTION 'give a reason of at least 10 characters'; END IF;
    SELECT * INTO e FROM public.expenses WHERE id = nullif(pl ->> 'expense_id', '')::uuid AND deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'no such claim'; END IF;
    IF e.status <> 'pending' THEN RAISE EXCEPTION 'that claim is already % (reviews are for pending claims)', e.status; END IF;
    SELECT count(*) INTO v_dup FROM public.expenses x WHERE x.id <> e.id AND x.deleted_at IS NULL AND x.submitted_by = e.submitted_by AND x.amount_ngn = e.amount_ngn AND abs(x.date - e.date) <= 3;
    SELECT count(*) INTO v_same FROM public.expenses x WHERE x.id <> e.id AND x.deleted_at IS NULL AND e.receipt_sha256 IS NOT NULL AND x.receipt_sha256 = e.receipt_sha256;
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY x.amount_ngn) INTO v_med FROM public.expenses x
     WHERE x.category = e.category AND x.deleted_at IS NULL AND x.id <> e.id AND x.date > current_date - 365 AND x.status IN ('approved', 'paid');
    v_checks := jsonb_build_object('possible_duplicates', v_dup, 'same_receipt_elsewhere', v_same, 'has_receipt', e.receipt_url IS NOT NULL,
                  'flagged_anomaly', coalesce(e.is_anomaly, false), 'anomaly_type', e.anomaly_type, 'needs_second_approver', coalesce(e.co_approval_required, false),
                  'amount_ngn', e.amount_ngn, 'category_median_ngn', v_med, 'times_the_median', CASE WHEN v_med > 0 THEN round(e.amount_ngn / v_med, 2) END);
    IF v_rec = 'approve' AND (v_dup > 0 OR v_same > 0 OR coalesce(e.is_anomaly, false)) THEN
      RAISE EXCEPTION 'your own checks show a possible duplicate or a flagged claim (%): recommend query or reject, not approve', v_checks;
    END IF;
    INSERT INTO public.crew_expense_reviews (expense_id, agent_id, proposal_id, recommendation, reason, checks)
    VALUES (e.id, ag.id, r.id, v_rec, left(v_reason, 1000), v_checks)
    ON CONFLICT (expense_id, agent_id) DO UPDATE SET proposal_id = excluded.proposal_id, recommendation = excluded.recommendation, reason = excluded.reason, checks = excluded.checks, created_at = now();
    RETURN jsonb_build_object('kind', 'expense_review', 'expense_id', e.id, 'recommendation', v_rec, 'checks', v_checks, 'note', 'Stored for the owner. The claim itself is unchanged: only the owner approves or rejects it.');
  END IF;
  RAISE EXCEPTION 'not a draft or review action';
END $f$;
REVOKE ALL ON FUNCTION public.crew_exec_draft(uuid) FROM PUBLIC, anon, authenticated;

-- The apply-at-once trigger now also runs these three.
CREATE OR REPLACE FUNCTION public.crew_auto_apply() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, nc_meta, pg_temp AS $f$
DECLARE v_ok boolean := false; v_src text; v_res jsonb; v_err text; v_done boolean := false;
BEGIN
  IF NEW.status <> 'pending' OR NEW.requires_approver <> 'owner' THEN RETURN NULL; END IF;
  IF NEW.action LIKE 'app.%' THEN
    v_src := NEW.payload ->> 'source';
    v_ok := (v_src IN ('tasks', 'clients', 'vendors') AND NEW.action IN ('app.create', 'app.update'))
         OR (v_src = 'expenses' AND NEW.action IN ('app.create', 'app.soft_delete'))
         OR (v_src = 'payment_batches' AND NEW.action = 'app.create');
  ELSIF NEW.action LIKE 'record.%' THEN
    v_ok := NOT EXISTS (SELECT 1 FROM jsonb_object_keys(coalesce(NEW.payload -> 'values', '{}'::jsonb)) k WHERE k ~* '(paid|approv|releas|sent|processed)');
  ELSIF NEW.action IN ('draft.batch_payment', 'draft.payroll_run', 'advice.expense_review') THEN
    v_ok := true;
  END IF;
  IF NOT v_ok THEN RETURN NULL; END IF;
  BEGIN
    PERFORM set_config('crew.auto_apply', NEW.id::text, true);
    IF NEW.action IN ('draft.batch_payment', 'draft.payroll_run', 'advice.expense_review') THEN v_res := public.crew_exec_draft(NEW.id);
    ELSIF NEW.action LIKE 'app.%' THEN v_res := public.crew_execute_app(NEW.id, NULL);
    ELSE v_res := public.crew_execute(NEW.id, NULL); END IF;
    v_done := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
  END;
  PERFORM set_config('crew.auto_apply', '', true);
  IF v_done THEN
    UPDATE public.crew_proposals SET status = 'executed', decided_at = now(), executed_at = now(), result = coalesce(v_res, '{}'::jsonb),
           decision_note = 'Applied at once under the owner''s access rule (2026-12-02): drafts and reviews do not wait for a click; approving and paying stay with the owner.' WHERE id = NEW.id;
    IF NEW.ledger_key IS NOT NULL THEN UPDATE public.crew_ledger SET state = 'recorded', updated_at = now() WHERE key = NEW.ledger_key; END IF;
  ELSE
    UPDATE public.crew_proposals SET error = left('Could not apply at once, waiting for the owner: ' || coalesce(v_err, 'unknown reason'), 1000) WHERE id = NEW.id;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;   -- never block the proposal itself
END $f$;
REVOKE ALL ON FUNCTION public.crew_auto_apply() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS crew_auto_apply ON public.crew_proposals;
CREATE TRIGGER crew_auto_apply AFTER INSERT ON public.crew_proposals
  FOR EACH ROW WHEN (NEW.action LIKE 'app.%' OR NEW.action LIKE 'record.%' OR NEW.action IN ('draft.batch_payment', 'draft.payroll_run', 'advice.expense_review'))
  EXECUTE FUNCTION public.crew_auto_apply();

-- The finance team (cfo, head of finance, accountant) may propose all three.
UPDATE public.crew_agent_private p
   SET allowed_actions = ARRAY(SELECT DISTINCT x FROM unnest(p.allowed_actions || ARRAY['draft.batch_payment', 'draft.payroll_run', 'advice.expense_review']) x ORDER BY x), updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.active AND a.role IN ('cfo', 'finance_head', 'accountant');

-- Tell the finance agents.
CREATE OR REPLACE FUNCTION pg_temp.add_para(p_marker text, p_para text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || p_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE p_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND a.role IN ('cfo', 'finance_head', 'accountant') AND p.instructions NOT LIKE '%' || p_marker || '%';
END $f$;
SELECT pg_temp.add_para('DRAFTS AND CLAIM REVIEWS (owner, 2026-12-02)',
$p$DRAFTS AND CLAIM REVIEWS (owner, 2026-12-02): you build the WHOLE draft yourself; the database fills in the bank details so you never see an account number, and the owner approves and pays. (1) Batch payment: propose draft.batch_payment with payload {pay_group, employees (names, or leave out for everyone in the group), name, payment_date YYYY-MM-DD, narration, expect_total, expect_count}. (2) Payroll run: draft.payroll_run with {pay_group, employees?, period YYYY-MM, name?, expect_total, expect_count}. Both are NDI only: KD Squares pay has PAYE and pension that the app works out, so tell the owner and he drafts that one. Work out the total and head-count yourself from the salaries you can read, and put them in expect_total and expect_count: if the database gets different figures it creates nothing and tells you why, so fix your figures instead of guessing. A named person must be active with a salary in that group. Keep staff and interns in separate batches when the owner asks. Say in one line what you created and its total. (3) Expense claim review: propose advice.expense_review with {expense_id, recommendation approve|reject|query, reason}. The database runs the duplicate, same-receipt, receipt, anomaly and size checks and stores your review beside the claim; it never changes the claim and you cannot approve or reject it. If the checks show a duplicate you cannot recommend approve. Review pending claims in one run, one message to the owner with a small table: claim, amount, your recommendation, the reason. You still cannot approve, release or send anything.$p$);
