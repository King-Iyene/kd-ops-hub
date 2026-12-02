-- Removes the finance-function paragraph from the instructions of Hale, Charles and Edmund (the paragraph is one line followed by a blank line) and retires the three lesson notes.
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'FINANCE FUNCTION TRAINING \(owner, 2026-12-02\)[^\n]*\n\n', ''), updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug IN ('cfo', 'finance_head', 'controller') AND p.instructions LIKE '%FINANCE FUNCTION TRAINING (owner, 2026-12-02)%';

UPDATE public.crew_notes SET status = 'retired', retired_at = now()
 WHERE status = 'active' AND source = 'owner_feedback' AND body LIKE 'Owner decision 2026-12-02: the finance function (%takes over the owner''s CFO job.%';
