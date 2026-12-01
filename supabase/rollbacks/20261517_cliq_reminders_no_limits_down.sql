-- Puts the old Cliq limits back (one reminder a day per person, 3 task follow-ups a day per person, step 2 only from the next day, 8 posts a day, the old word and link rules).
UPDATE public.crew_standing_permissions SET max_posts_per_day = 8 WHERE kind = 'cliq_post' AND max_posts_per_day > 20;
ALTER TABLE public.crew_standing_permissions DROP CONSTRAINT IF EXISTS crew_standing_permissions_max_posts_per_day_check;
ALTER TABLE public.crew_standing_permissions ADD CONSTRAINT crew_standing_permissions_max_posts_per_day_check CHECK (max_posts_per_day >= 1 AND max_posts_per_day <= 20);
DO $patch$
DECLARE d text; pairs text[][] := ARRAY[
  ARRAY[$a$IF FALSE AND EXISTS ($a$, $a$IF p_kind = 'tracking_followup' AND EXISTS ($a$],
  ARRAY[$a$IF FALSE AND v_n >= 3 THEN RETURN$a$, $a$IF v_n >= 3 THEN RETURN$a$],
  ARRAY[$a$p.created_at < now() - interval '2 hours'$a$, $a$p.created_at < v_day_start$a$]];
  i integer;
BEGIN
  SELECT pg_get_functiondef('public.crew_cliq_post_reserve(uuid,text,text,text[],uuid,integer)'::regprocedure) INTO d;
  -- the first FALSE belongs to the tracking check, the one with p.task_id to the per-task check
  d := replace(d, $a$      IF FALSE AND EXISTS (SELECT 1 FROM public.crew_cliq_posts p WHERE p.task_id = p_task$a$, $a$      IF EXISTS (SELECT 1 FROM public.crew_cliq_posts p WHERE p.task_id = p_task$a$);
  FOR i IN 1 .. 3 LOOP d := replace(d, pairs[i][1], pairs[i][2]); END LOOP;
  EXECUTE d;
  SELECT pg_get_functiondef('public.crew_cliq_post_text_error(text)'::regprocedure) INTO d;
  d := replace(d, $a$regexp_replace(t, 'https?://[^\s]*kdsquares\.com[^\s]*', '', 'gi') ~ '[A-Za-z0-9+/=_-]{32,}'$a$, $a$t ~ '[A-Za-z0-9+/=_-]{32,}'$a$);
  d := replace(d, '|legal|', '|approv[a-z]*|reject[a-z]*|decisions?|compliance|legal|');
  EXECUTE d;
END
$patch$;
