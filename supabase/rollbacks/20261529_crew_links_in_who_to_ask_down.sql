-- Removes the paragraph added to who-to-ask (one line, wherever it sits).
UPDATE public.crew_knowledge
   SET body = regexp_replace(body, '\n\nLINKS FROM THE OWNER \(2026-12-02\)[^\n]*', ''), updated_at = now()
 WHERE topic = 'who-to-ask' AND body LIKE '%LINKS FROM THE OWNER (2026-12-02)%';
