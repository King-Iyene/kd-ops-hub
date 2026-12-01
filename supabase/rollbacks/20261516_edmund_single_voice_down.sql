-- Removes the single-voice rule from the start of Edmund's instructions (everything up to and including the first blank line after "SINGLE VOICE RULE").
UPDATE public.crew_agent_private p
   SET instructions = substr(p.instructions, strpos(p.instructions, E'\n\n') + 2), updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug = 'controller' AND p.instructions LIKE 'SINGLE VOICE RULE%';

-- the memory entries
UPDATE public.crew_knowledge SET body = substr(body, 1, strpos(body, E'\n\nSINGLE VOICE ON FINANCE') - 1), updated_at = now() WHERE topic = 'who-to-ask' AND body LIKE '%SINGLE VOICE ON FINANCE%';
UPDATE public.crew_notes SET status = 'retired', retired_at = now() WHERE status = 'active' AND source = 'owner_feedback' AND body LIKE 'The owner decided on 2026-12-01: %single voice to him on finance%';
