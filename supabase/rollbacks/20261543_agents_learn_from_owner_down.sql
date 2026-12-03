-- Undo 20261543. Notes already written stay.
DROP TRIGGER IF EXISTS crew_learn_from_decision ON public.crew_proposals;
DROP FUNCTION IF EXISTS public.crew_learn_from_decision();
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'LEARN FROM THE OWNER \(owner, 2026-12-03\):[^\n]*\n\n', ''), updated_at = now()
 WHERE p.instructions LIKE '%LEARN FROM THE OWNER (owner, 2026-12-03)%';
