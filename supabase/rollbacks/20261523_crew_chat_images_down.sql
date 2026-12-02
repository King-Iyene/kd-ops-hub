DROP FUNCTION IF EXISTS public.crew_say(uuid, text, jsonb);
CREATE OR REPLACE FUNCTION public.crew_say(p_agent uuid, p_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.crew_can_prompt(auth.uid()) THEN RAISE EXCEPTION 'only the owner (or a person he has allowed) can message the agents'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active) THEN RAISE EXCEPTION 'unknown agent'; END IF;
  INSERT INTO public.crew_messages (from_agent, from_profile, to_agent, to_owner, kind, body) VALUES (NULL, auth.uid(), p_agent, false, 'message', p_body) RETURNING id INTO v_id;
  RETURN v_id;
END $$;
DROP POLICY IF EXISTS crew_attachments_insert ON storage.objects;
DROP POLICY IF EXISTS crew_attachments_select ON storage.objects;
ALTER TABLE public.crew_messages DROP CONSTRAINT IF EXISTS crew_messages_attachments_shape;
ALTER TABLE public.crew_messages DROP COLUMN IF EXISTS attachments;
