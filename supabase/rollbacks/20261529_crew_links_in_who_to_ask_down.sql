-- Removes the paragraph added to who-to-ask (it is always the last paragraph).
UPDATE public.crew_knowledge
   SET body = substr(body, 1, strpos(body, E'\n\nLINKS FROM THE OWNER (2026-12-02)') - 1), updated_at = now()
 WHERE topic = 'who-to-ask' AND body LIKE '%LINKS FROM THE OWNER (2026-12-02)%';
