DROP TRIGGER IF EXISTS crew_check_engineer_task ON public.crew_proposals;
DROP FUNCTION IF EXISTS public.crew_check_engineer_task();
CREATE OR REPLACE FUNCTION public.crew_my_approved(p_agent uuid)
RETURNS SETOF public.crew_proposals LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
  SELECT * FROM public.crew_proposals WHERE agent_id = p_agent AND status = 'approved' AND (action LIKE 'draft.%' OR action LIKE 'drive.%') ORDER BY decided_at
$f$;
CREATE OR REPLACE FUNCTION public.crew_report_done(p_agent uuid, p_proposal uuid, p_result jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
BEGIN
  UPDATE public.crew_proposals SET status = 'executed', executed_at = now(), result = coalesce(p_result, '{}'::jsonb)
   WHERE id = p_proposal AND agent_id = p_agent AND status = 'approved' AND (action LIKE 'draft.%' OR action LIKE 'drive.%');
  IF NOT FOUND THEN RAISE EXCEPTION 'that is not an approved draft or Drive action of yours'; END IF;
END $f$;
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, E'\n\nENGINEER TASKS:.*$', '', 's')
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'engineering_head';
