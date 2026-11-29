-- Role-restricted company knowledge: finance/ topics only for cfo, finance_head, controller;
-- ndi/ topics for those plus ndi_head. Everything else is shared. Mirrors what is already applied live.
CREATE OR REPLACE FUNCTION public.crew_knowledge_allowed(p_topic text, p_slug text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN p_topic LIKE 'finance/%' THEN p_slug IN ('cfo', 'finance_head', 'controller')
    WHEN p_topic LIKE 'ndi/%' THEN p_slug IN ('cfo', 'finance_head', 'controller', 'ndi_head')
    ELSE true END
$function$;

CREATE OR REPLACE FUNCTION public.crew_get_knowledge(p_agent uuid, p_topic text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_slug text;
BEGIN
  SELECT slug INTO v_slug FROM public.crew_agents WHERE id = p_agent AND active;
  IF v_slug IS NULL THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  IF p_topic IS NULL THEN
    RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('topic', topic, 'chars', char_length(body), 'updated_at', updated_at) ORDER BY topic)
                       FROM public.crew_knowledge WHERE public.crew_knowledge_allowed(topic, v_slug)), '[]'::jsonb);
  END IF;
  IF NOT public.crew_knowledge_allowed(p_topic, v_slug) THEN
    RETURN jsonb_build_object('topic', p_topic, 'body', NULL, 'note', 'restricted: this topic is not for your role. Ask the finance team through your manager if you need something from it.');
  END IF;
  RETURN coalesce((SELECT jsonb_build_object('topic', topic, 'body', body, 'updated_at', updated_at) FROM public.crew_knowledge WHERE topic = p_topic), jsonb_build_object('topic', p_topic, 'body', NULL));
END $function$;
