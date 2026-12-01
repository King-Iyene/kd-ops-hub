-- The team must track time, be in the virtual office and keep tasks up to date, and Hale's follow-ups in Cliq must be able to say so as often as it takes. The owner: "there should be no limit;
-- if there is no response they know to tag the manager". So:
--   1. no "one reminder a day per person" on tracking follow-ups, no "one per task per person per day" and no "3 a day per person" on task follow-ups;
--   2. the step 2 follow-up (also tags the person's manager) is allowed once the step 1 reminder is 2 hours old (it used to wait for the next day): no response means the manager is told;
--   3. the daily number of posts is no longer 8 (the table now allows up to 500, Hale is set to 200: a safety stop against a runaway loop, not a working limit);
--   4. a link to the company's own site (kdsquares.com) with a long task id is no longer mistaken for a secret;
--   5. the words approval, rejection, decision and compliance no longer block a post: they are ordinary task names ("Compliance monitoring"). Hiring, firing, legal, finance, money, personal details
--      and secrets are still never posted.
-- Everything else about a post is unchanged (who may post, the channel, no emails or phone numbers, who gets tagged).
-- Rollback: supabase/rollbacks/20261517_cliq_reminders_no_limits_down.sql

ALTER TABLE public.crew_standing_permissions DROP CONSTRAINT IF EXISTS crew_standing_permissions_max_posts_per_day_check;
ALTER TABLE public.crew_standing_permissions ADD CONSTRAINT crew_standing_permissions_max_posts_per_day_check CHECK (max_posts_per_day >= 1 AND max_posts_per_day <= 500);
UPDATE public.crew_standing_permissions SET max_posts_per_day = 200 WHERE kind = 'cliq_post' AND max_posts_per_day < 200;

DO $patch$
DECLARE d text; o text; n text; i integer;
  reserve_old text[] := ARRAY[
    $a$IF p_kind = 'tracking_followup' AND EXISTS ($a$,
    $a$      IF EXISTS (SELECT 1 FROM public.crew_cliq_posts p WHERE p.task_id = p_task AND p.kind = 'task_followup' AND p.created_at >= v_day_start$a$,
    $a$IF v_n >= 3 THEN RETURN public.crew_cliq_post_refuse$a$,
    $a$p.step = 1 AND p.status = 'sent' AND p.created_at < v_day_start$a$];
  reserve_new text[] := ARRAY[
    $a$IF FALSE AND EXISTS ($a$,
    $a$      IF FALSE AND EXISTS (SELECT 1 FROM public.crew_cliq_posts p WHERE p.task_id = p_task AND p.kind = 'task_followup' AND p.created_at >= v_day_start$a$,
    $a$IF FALSE AND v_n >= 3 THEN RETURN public.crew_cliq_post_refuse$a$,
    $a$p.step = 1 AND p.status = 'sent' AND p.created_at < now() - interval '2 hours'$a$];
BEGIN
  SELECT pg_get_functiondef('public.crew_cliq_post_reserve(uuid,text,text,text[],uuid,integer)'::regprocedure) INTO d;
  IF d NOT LIKE '%IF FALSE AND EXISTS (%' THEN   -- not patched yet
    FOR i IN 1 .. array_length(reserve_old, 1) LOOP
      IF position(reserve_old[i] IN d) = 0 THEN RAISE EXCEPTION 'cliq reserve: expected text % not found', i; END IF;
      d := replace(d, reserve_old[i], reserve_new[i]);
    END LOOP;
    EXECUTE d;
  END IF;

  SELECT pg_get_functiondef('public.crew_cliq_post_text_error(text)'::regprocedure) INTO d;
  IF position('kdsquares' IN d) = 0 THEN
    o := $a$t ~ '[A-Za-z0-9+/=_-]{32,}'$a$;
    n := $a$regexp_replace(t, 'https?://[^\s]*kdsquares\.com[^\s]*', '', 'gi') ~ '[A-Za-z0-9+/=_-]{32,}'$a$;
    IF position(o IN d) = 0 THEN RAISE EXCEPTION 'cliq text rules: secret rule not found'; END IF;
    d := replace(d, o, n);
    o := '|approv[a-z]*|reject[a-z]*|decisions?|compliance|legal';
    IF position(o IN d) = 0 THEN RAISE EXCEPTION 'cliq text rules: critical list not found'; END IF;
    d := replace(d, o, '|legal');
    EXECUTE d;
  END IF;
END
$patch$;
