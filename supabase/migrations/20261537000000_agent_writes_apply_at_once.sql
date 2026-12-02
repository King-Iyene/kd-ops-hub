-- Owner decision 2026-12-02: agent writes to the non-money records apply at once, without waiting for his click. He still approves everything that approves or pays.
--
-- Applied the moment the proposal is made (an AFTER INSERT trigger on crew_proposals):
--   * app.create / app.update on tasks, clients and vendors
--   * app.create and app.soft_delete on expenses (the executor still refuses to touch an approved or paid claim; only Hale holds a delete action)
--   * app.create on payment_batches (a batch can only be created as a DRAFT; approving and paying stay the owner's)
--   * record.create / record.update / record.soft_delete in the bases, unless a value being written is a paid / approved / released / sent / processed field
-- Everything else (invoices, budgets, subscriptions, payroll notes, anything with such a field, draft.*, external.*, agent.*, advice.*) waits for the owner exactly as before.
-- Failure is safe: if the write cannot run, nothing is written (the work is rolled back inside a sub-transaction) and the proposal stays pending for the owner with the reason in "error".
-- crew_execute_app keeps its owner check; it now also accepts the one proposal the trigger is applying, named in a transaction-local setting ("crew.auto_apply") that only this function sets.
-- Rollback: supabase/rollbacks/20261537_agent_writes_apply_at_once_down.sql

DO $p$
DECLARE v_def text; v_new text;
  v_old constant text := $q$IF p_by IS NULL OR p_by IS DISTINCT FROM auth.uid() OR NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can apply an agent change'; END IF;$q$;
  v_rep constant text := $q$IF current_setting('crew.auto_apply', true) IS DISTINCT FROM p_proposal::text AND (p_by IS NULL OR p_by IS DISTINCT FROM auth.uid() OR NOT public.crew_is_owner()) THEN RAISE EXCEPTION 'only the owner can apply an agent change'; END IF;$q$;
BEGIN
  v_def := pg_get_functiondef('public.crew_execute_app(uuid,uuid)'::regprocedure);
  IF position(v_old IN v_def) = 0 AND position('crew.auto_apply' IN v_def) = 0 THEN RAISE EXCEPTION 'crew_execute_app changed: the owner check was not found'; END IF;
  v_new := replace(v_def, v_old, v_rep);
  IF v_new <> v_def THEN EXECUTE v_new; END IF;
END $p$;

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
  RETURN NULL;   -- never block the proposal itself
END $f$;
REVOKE ALL ON FUNCTION public.crew_auto_apply() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS crew_auto_apply ON public.crew_proposals;
CREATE TRIGGER crew_auto_apply AFTER INSERT ON public.crew_proposals
  FOR EACH ROW WHEN (NEW.action LIKE 'app.%' OR NEW.action LIKE 'record.%') EXECUTE FUNCTION public.crew_auto_apply();

-- Tell the agents.
CREATE OR REPLACE FUNCTION pg_temp.add_para(p_marker text, p_para text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || p_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE p_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND p.instructions NOT LIKE '%' || p_marker || '%';
END $f$;
SELECT pg_temp.add_para('WRITES APPLY AT ONCE (owner, 2026-12-02)',
$p$WRITES APPLY AT ONCE (owner, 2026-12-02): a task, client or vendor change, a new expense or batch-payment DRAFT, an expense delete (Hale only), and a record in a base are applied the moment you propose them: there is no owner click, so the first one must be right. Check every value against its source before you send it, and tell the owner in one line what you wrote. Anything with a paid, approved, released, sent or processed field, and invoices, budgets, subscriptions and payroll, still wait for his click. If a write could not apply at once, the proposal stays pending and carries the reason: read it and fix it rather than proposing it again.$p$);
