-- Part 2 of 20261517 (that part was skipped there: its "already patched?" test looked for the word kdsquares, which the original rule already contains).
--   * a link to the company's own site (kdsquares.com) with a long task id is no longer mistaken for a secret;
--   * the words approval, rejection, decision and compliance no longer block a post (they are ordinary task names). Hiring, firing, legal, finance, personal details and secrets are still never posted.
-- Safe to run twice: it checks for the exact patched text.
-- Rollback: supabase/rollbacks/20261518_cliq_text_rules_patch_down.sql
DO $patch$
DECLARE d text; o text; n text;
BEGIN
  SELECT pg_get_functiondef('public.crew_cliq_post_text_error(text)'::regprocedure) INTO d;
  IF position('regexp_replace(t, ''https?://[^\s]*kdsquares' IN d) = 0 THEN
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
