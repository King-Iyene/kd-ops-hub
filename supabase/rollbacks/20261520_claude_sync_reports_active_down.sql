DO $patch$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.crew_claude_sync(uuid,jsonb)'::regprocedure) INTO d;
  d := replace(d, E'    ''active'', (SELECT a.profile FROM public.crew_settings s JOIN public.crew_claude_accounts a ON a.id = s.active_claude_account WHERE s.id),\n', '');
  EXECUTE d;
END
$patch$;
