-- Removes the issue desk: Arthur's first paragraph, the fault paragraph at the end of every other agent, the who-to-ask paragraph, the lesson; and puts the old topic access back.
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'ISSUE DESK \(owner, 2026-12-02\)[^\n]*\n\n', ''), updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug = 'engineering_head' AND p.instructions LIKE '%ISSUE DESK (owner, 2026-12-02)%';

UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, '\n\nSYSTEM FAULTS GO TO ARTHUR \(owner, 2026-12-02\)[^\n]*', ''), updated_at = now()
 WHERE p.instructions LIKE '%SYSTEM FAULTS GO TO ARTHUR (owner, 2026-12-02)%';

UPDATE public.crew_knowledge
   SET body = regexp_replace(body, '\n\nTECHNICAL FAULTS \(2026-12-02\)[^\n]*', ''), updated_at = now()
 WHERE topic = 'who-to-ask' AND body LIKE '%TECHNICAL FAULTS (2026-12-02)%';

UPDATE public.crew_notes SET status = 'retired', retired_at = now()
 WHERE status = 'active' AND source = 'owner_feedback' AND body LIKE 'Owner decision 2026-12-02: every agent reports its technical faults to me%';

CREATE OR REPLACE FUNCTION public.crew_knowledge_allowed(p_topic text, p_slug text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN p_topic LIKE 'finance/%' THEN p_slug IN ('cfo', 'finance_head', 'controller')
    WHEN p_topic LIKE 'ndi/%' THEN p_slug IN ('cfo', 'finance_head', 'controller', 'ndi_head')
    ELSE true END
$function$;
