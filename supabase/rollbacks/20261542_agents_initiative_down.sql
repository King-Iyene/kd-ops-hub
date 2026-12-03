-- Undo 20261542: remove the standing paragraph.
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'INITIATIVE AND JUDGEMENT \(owner, 2026-12-03\):[^\n]*\n\n', ''), updated_at = now()
 WHERE p.instructions LIKE '%INITIATIVE AND JUDGEMENT (owner, 2026-12-03)%';
