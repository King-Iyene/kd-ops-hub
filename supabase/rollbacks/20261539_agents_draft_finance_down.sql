-- Undo 20261539_agents_draft_finance: the finance agents go back to proposing drafts that wait for the owner, and the claim review table is dropped.
-- Drafts already created (payment batches, payroll runs) are ordinary draft rows and are left alone: cancel them in the app if they are not wanted.

DROP TRIGGER IF EXISTS crew_auto_apply ON public.crew_proposals;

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
  END IF;
  IF NOT v_ok THEN RETURN NULL; END IF;
  BEGIN
    PERFORM set_config('crew.auto_apply', NEW.id::text, true);
    IF NEW.action LIKE 'app.%' THEN v_res := public.crew_execute_app(NEW.id, NULL); ELSE v_res := public.crew_execute(NEW.id, NULL); END IF;
    v_done := true;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
  END;
  PERFORM set_config('crew.auto_apply', '', true);
  IF v_done THEN
    UPDATE public.crew_proposals SET status = 'executed', decided_at = now(), executed_at = now(), result = coalesce(v_res, '{}'::jsonb),
           decision_note = 'Applied at once under the owner''s access rule (2026-12-02): non-money writes do not wait for a click.' WHERE id = NEW.id;
    IF NEW.ledger_key IS NOT NULL THEN UPDATE public.crew_ledger SET state = 'recorded', updated_at = now() WHERE key = NEW.ledger_key; END IF;
  ELSE
    UPDATE public.crew_proposals SET error = left('Could not apply at once, waiting for the owner: ' || coalesce(v_err, 'unknown reason'), 1000) WHERE id = NEW.id;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.crew_auto_apply() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER crew_auto_apply AFTER INSERT ON public.crew_proposals
  FOR EACH ROW WHEN (NEW.action LIKE 'app.%' OR NEW.action LIKE 'record.%') EXECUTE FUNCTION public.crew_auto_apply();

DROP FUNCTION IF EXISTS public.crew_exec_draft(uuid);
DROP TABLE IF EXISTS public.crew_expense_reviews;

-- advice.expense_review was added to the finance team; remove it again (the two draft actions were already there for Charles and Edmund; Hale gets them taken back).
UPDATE public.crew_agent_private p
   SET allowed_actions = array_remove(p.allowed_actions, 'advice.expense_review'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.role IN ('cfo', 'finance_head', 'accountant');
UPDATE public.crew_agent_private p
   SET allowed_actions = array_remove(array_remove(p.allowed_actions, 'draft.batch_payment'), 'draft.payroll_run'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.role = 'cfo';

-- Remove the instruction paragraph.
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'DRAFTS AND CLAIM REVIEWS \(owner, 2026-12-02\):[^\n]*\n\n', ''), updated_at = now()
 WHERE p.instructions LIKE '%DRAFTS AND CLAIM REVIEWS (owner, 2026-12-02)%';
