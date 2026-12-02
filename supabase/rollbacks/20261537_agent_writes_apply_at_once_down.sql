-- Agent writes wait for the owner's click again: drops the trigger and function, restores the strict owner check in crew_execute_app, removes the paragraph.
DROP TRIGGER IF EXISTS crew_auto_apply ON public.crew_proposals;
DROP FUNCTION IF EXISTS public.crew_auto_apply();
DO $p$
DECLARE v_def text;
  v_old constant text := $q$IF p_by IS NULL OR p_by IS DISTINCT FROM auth.uid() OR NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can apply an agent change'; END IF;$q$;
  v_rep constant text := $q$IF current_setting('crew.auto_apply', true) IS DISTINCT FROM p_proposal::text AND (p_by IS NULL OR p_by IS DISTINCT FROM auth.uid() OR NOT public.crew_is_owner()) THEN RAISE EXCEPTION 'only the owner can apply an agent change'; END IF;$q$;
BEGIN
  v_def := pg_get_functiondef('public.crew_execute_app(uuid,uuid)'::regprocedure);
  IF replace(v_def, v_rep, v_old) <> v_def THEN EXECUTE replace(v_def, v_rep, v_old); END IF;
END $p$;
UPDATE public.crew_agent_private
   SET instructions = regexp_replace(instructions, 'WRITES APPLY AT ONCE \(owner, 2026-12-02\)[^\n]*\n\n', ''), updated_at = now()
 WHERE instructions LIKE '%WRITES APPLY AT ONCE (owner, 2026-12-02)%';
