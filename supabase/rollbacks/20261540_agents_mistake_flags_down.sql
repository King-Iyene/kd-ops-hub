-- Undo 20261540_agents_mistake_flags. Mistakes already logged from confirmed flags stay in crew_mistakes.
DROP TRIGGER IF EXISTS crew_flag_from_proposal ON public.crew_proposals;
DROP FUNCTION IF EXISTS public.crew_flag_from_proposal();
DROP FUNCTION IF EXISTS public.crew_my_mistake_flags(uuid);
DROP FUNCTION IF EXISTS public.crew_decide_mistake_flag(uuid, uuid, text, text);
DROP FUNCTION IF EXISTS public.crew_owner_rule_flag(uuid, text, text);
DROP TABLE IF EXISTS public.crew_mistake_flags;
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'MISTAKE FLAGS \(owner, 2026-12-03\):[^\n]*\n\n', ''), updated_at = now()
 WHERE p.instructions LIKE '%MISTAKE FLAGS (owner, 2026-12-03)%';
