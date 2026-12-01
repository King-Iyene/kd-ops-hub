-- The agents' computer now needs to know which Claude account is the active one (the one the owner chose), so that when THAT account runs out of usage it waits and the owner sees a banner and
-- switches by hand, instead of quietly running on another account. crew_claude_sync returns it as "active" (the account key, or null = the PC's normal login).
-- Safe to run twice. Rollback: supabase/rollbacks/20261520_claude_sync_reports_active_down.sql
DO $patch$
DECLARE d text; o text; n text;
BEGIN
  SELECT pg_get_functiondef('public.crew_claude_sync(uuid,jsonb)'::regprocedure) INTO d;
  IF position('''active'', (SELECT' IN d) = 0 THEN
    o := E'  RETURN jsonb_build_object(\n    ''accounts'', coalesce((';
    n := E'  RETURN jsonb_build_object(\n    ''active'', (SELECT a.profile FROM public.crew_settings s JOIN public.crew_claude_accounts a ON a.id = s.active_claude_account WHERE s.id),\n    ''accounts'', coalesce((';
    IF position(o IN d) = 0 THEN RAISE EXCEPTION 'crew_claude_sync: expected text not found'; END IF;
    EXECUTE replace(d, o, n);
  END IF;
END
$patch$;
