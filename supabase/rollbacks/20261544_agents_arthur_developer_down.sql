-- Undo 20261544_agents_arthur_developer.
DELETE FROM public.crew_app_write_sources WHERE source = 'people';
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(regexp_replace(regexp_replace(p.instructions,
         'TECHNICAL PROBLEMS GO TO ARTHUR FIRST \(owner, 2026-12-03\):[^\n]*\n\n', ''),
         'YOU ARE THE OWNER''S DEVELOPER \(owner, 2026-12-03\):[^\n]*\n\n', ''),
         'CHANGING A PERSON IN KDOPS \(owner, 2026-12-03\):[^\n]*\n\n', ''), updated_at = now()
 WHERE p.instructions LIKE '%(owner, 2026-12-03)%';
