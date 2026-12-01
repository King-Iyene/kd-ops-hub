DO $patch$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.crew_cliq_post_text_error(text)'::regprocedure) INTO d;
  d := replace(d, $a$regexp_replace(t, 'https?://[^\s]*kdsquares\.com[^\s]*', '', 'gi') ~ '[A-Za-z0-9+/=_-]{32,}'$a$, $a$t ~ '[A-Za-z0-9+/=_-]{32,}'$a$);
  d := replace(d, '|legal|', '|approv[a-z]*|reject[a-z]*|decisions?|compliance|legal|');
  EXECUTE d;
END
$patch$;
