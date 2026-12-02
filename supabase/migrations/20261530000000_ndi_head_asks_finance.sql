-- The owner (2026-12-02): "anything finance I ask the NDI agent, she can go and meet them (the finance team) to get it and report back."
-- So when the owner asks Amelia (ndi_head) a finance question she cannot answer from the ndi/ topics, she gets the answer from Hale, Charles and Edmund herself (a meeting, or a message to
-- Charles for a small question) and reports it back to the OWNER only. The finance team is told this is the owner asking, so the rule "private finance stays with the finance team" does not
-- make them refuse her. Safe to run twice (each part is added once).
-- Rollback: supabase/rollbacks/20261530_ndi_head_asks_finance_down.sql

-- Amelia: the paragraph goes at the very start of her instructions.
UPDATE public.crew_agent_private p
   SET instructions = 'FINANCE QUESTIONS FOR THE OWNER (owner, 2026-12-02): when the owner asks you a finance question you cannot answer from the ndi/ topics (cash, payroll, banks, tax, the KDS books, any private finance), do NOT say you lack access and do NOT ask him for the data: get it from the finance team yourself and report back. For a small question, message Charles first (op message, to finance_head, 3 short lines). For anything bigger or needing more than one of them, call a meeting: {"op":"call_meeting","members":["cfo","finance_head","controller"],"topic":"<the question in a few words>","decision":"Give the owner a verified answer to: <the question>","opening":"<what he asked, what you already know from the NDI data with numbers, and exactly which figures you need from whom>","rounds":1}. When the minutes are written, report back to the owner in the same conversation: the answer first, the figures with their source and as-of date, and what is uncertain. What the finance team tells you is for the owner only: never pass it to Cliq, the team channel or any other agent, and keep it to what his question needs.' || E'\n\n' || p.instructions,
       updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug = 'ndi_head' AND p.instructions NOT LIKE '%FINANCE QUESTIONS FOR THE OWNER (owner, 2026-12-02)%';

-- Hale, Charles, Edmund: the paragraph goes at the end of their instructions.
UPDATE public.crew_agent_private p
   SET instructions = p.instructions || E'\n\n' || 'AMELIA MAY ASK ON THE OWNER''S BEHALF (owner, 2026-12-02): when the owner asks the NDI head (Amelia, ndi_head) a finance question, she may message Charles or call a meeting with you to get the answer and then report it back to the owner. Treat it as the owner asking: join, answer with the exact figures, their source and as-of date, and say what is uncertain. Share only what the question needs: no account numbers beyond the last 4 digits and no per-person pay unless the question is about it. She reports to the owner only; if she is about to pass finance details on to anyone else, tell her once to stop.',
       updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug IN ('cfo', 'finance_head', 'controller') AND p.instructions NOT LIKE '%AMELIA MAY ASK ON THE OWNER%';

-- The shared routing knowledge, so every agent knows the exception to "private finance stays with the finance team".
UPDATE public.crew_knowledge
   SET body = body || E'\n\nNDI HEAD CAN FETCH FINANCE FOR THE OWNER (2026-12-02): when the owner asks Amelia (ndi_head) a finance question, she may get the answer from Hale, Charles and Edmund (a message to Charles, or a meeting) and report it back to the owner only. That is the one exception to "private finance stays with the finance team": the finance team answers her as if the owner asked; nobody else hears it.',
       updated_at = now()
 WHERE topic = 'who-to-ask' AND body NOT LIKE '%NDI HEAD CAN FETCH FINANCE FOR THE OWNER%';

-- A lesson in each of the four agents' own memory.
INSERT INTO public.crew_notes (agent_id, kind, body, source, confidence)
SELECT a.id, 'lesson', v.body, 'owner_feedback', 5
  FROM public.crew_agents a
  JOIN (VALUES
    ('ndi_head', 'Owner decision 2026-12-02: any finance question he asks me, I get from the finance team myself (message Charles, or call a meeting with Hale, Charles and Edmund) and report back to him. I never say I lack access and never ask him for the data. The answer is for the owner only.'),
    ('cfo', 'Owner decision 2026-12-02: Amelia (NDI head) may fetch finance answers for the owner from the team (a message or a meeting). Answer her as if the owner asked, with figures, source and as-of date, only what the question needs. She reports to the owner only.'),
    ('finance_head', 'Owner decision 2026-12-02: Amelia (NDI head) may fetch finance answers for the owner from me or from a meeting. Answer her as if the owner asked, with figures, source and as-of date, only what the question needs. She reports to the owner only.'),
    ('controller', 'Owner decision 2026-12-02: Amelia (NDI head) may fetch finance answers for the owner from the team. If she writes to me or calls a meeting, answer with exact figures, source and as-of date, only what the question needs, and tell Charles in one line.')
  ) AS v(slug, body) ON v.slug = a.slug
 WHERE a.active AND NOT EXISTS (SELECT 1 FROM public.crew_notes n WHERE n.agent_id = a.id AND n.status = 'active' AND n.body = v.body);
