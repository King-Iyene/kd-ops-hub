-- Removes Amelia's paragraph (the first one, one line plus a blank line) and the paragraph at the end of Hale, Charles and Edmund; trims who-to-ask; retires the four notes.
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'FINANCE QUESTIONS FOR THE OWNER \(owner, 2026-12-02\)[^\n]*\n\n', ''), updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug = 'ndi_head' AND p.instructions LIKE '%FINANCE QUESTIONS FOR THE OWNER (owner, 2026-12-02)%';

UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, '\n\nAMELIA MAY ASK ON THE OWNER''S BEHALF[^\n]*', ''), updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug IN ('cfo', 'finance_head', 'controller') AND p.instructions LIKE '%AMELIA MAY ASK ON THE OWNER%';

UPDATE public.crew_knowledge
   SET body = regexp_replace(body, '\n\nNDI HEAD CAN FETCH FINANCE FOR THE OWNER[^\n]*', ''), updated_at = now()
 WHERE topic = 'who-to-ask' AND body LIKE '%NDI HEAD CAN FETCH FINANCE FOR THE OWNER%';

UPDATE public.crew_notes SET status = 'retired', retired_at = now()
 WHERE status = 'active' AND source = 'owner_feedback' AND body LIKE 'Owner decision 2026-12-02: %finance%' AND (body LIKE '%Amelia (NDI head) may fetch finance%' OR body LIKE 'Owner decision 2026-12-02: any finance question he asks me%');
