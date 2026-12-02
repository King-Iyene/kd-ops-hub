UPDATE public.crew_agent_private
   SET instructions = regexp_replace(instructions, 'BATCH RELATED WORK \(owner, 2026-12-02\)[^\n]*\n\n', ''), updated_at = now()
 WHERE instructions LIKE '%BATCH RELATED WORK (owner, 2026-12-02)%';
