DROP FUNCTION IF EXISTS public.crew_schedules();
DROP FUNCTION IF EXISTS public.crew_decide_access_request(uuid, text, text);
DROP FUNCTION IF EXISTS public.crew_request_access(uuid, text, text);
DROP TABLE IF EXISTS public.crew_access_requests;
DROP FUNCTION IF EXISTS public.crew_get_sheet(uuid, text);
DROP FUNCTION IF EXISTS public.crew_list_sheets(uuid);
DROP FUNCTION IF EXISTS public.crew_save_sheet(uuid, text, text, jsonb, jsonb, text);
DROP TABLE IF EXISTS public.crew_sheets;
UPDATE public.crew_agent_private SET instructions = regexp_replace(instructions, '(DATA SHEETS|ACCESS REQUESTS|OUTSIDE CHANGES) \(owner, 2026-12-03\)[^\n]*\n\n', '', 'g'), updated_at = now()
 WHERE instructions LIKE '%(owner, 2026-12-03)%';
