-- Pictures in the chat with the executives. The owner attaches up to 4 pictures to a message; the browser makes them small first.
-- The pictures live in a PRIVATE bucket (only the owner can upload or see them from the app; the Crew gateway, which uses the service
-- role, hands each one to the executive it was sent to as a short-lived link, so the executive can look at it).

ALTER TABLE public.crew_messages ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.crew_messages DROP CONSTRAINT IF EXISTS crew_messages_attachments_shape;
ALTER TABLE public.crew_messages ADD CONSTRAINT crew_messages_attachments_shape CHECK (jsonb_typeof(attachments) = 'array' AND jsonb_array_length(attachments) <= 4);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('crew-attachments', 'crew-attachments', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880, allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

-- each person writes only into their own folder (<user id>/...); the owner can read every picture sent to the team
DROP POLICY IF EXISTS crew_attachments_insert ON storage.objects;
CREATE POLICY crew_attachments_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'crew-attachments' AND public.crew_is_owner() AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS crew_attachments_select ON storage.objects;
CREATE POLICY crew_attachments_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'crew-attachments' AND public.crew_is_owner());

-- crew_say now takes the pictures too. The two-argument call (Cliq, the old screens) keeps working through the default.
DROP FUNCTION IF EXISTS public.crew_say(uuid, text);
CREATE OR REPLACE FUNCTION public.crew_say(p_agent uuid, p_body text, p_attachments jsonb DEFAULT '[]'::jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid; v_att jsonb := coalesce(p_attachments, '[]'::jsonb); v_body text := btrim(coalesce(p_body, '')); a jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.crew_can_prompt(auth.uid()) THEN RAISE EXCEPTION 'only the owner (or a person he has allowed) can message the agents'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active) THEN RAISE EXCEPTION 'unknown agent'; END IF;
  IF jsonb_typeof(v_att) <> 'array' OR jsonb_array_length(v_att) > 4 THEN RAISE EXCEPTION 'up to 4 pictures per message'; END IF;
  FOR a IN SELECT * FROM jsonb_array_elements(v_att) LOOP
    IF jsonb_typeof(a) <> 'object' OR coalesce(a->>'path', '') = '' OR char_length(a->>'path') > 200 OR split_part(a->>'path', '/', 1) <> auth.uid()::text OR a->>'path' LIKE '%..%' THEN
      RAISE EXCEPTION 'that picture does not belong to you';
    END IF;
  END LOOP;
  -- keep only the fields we use, so nothing else can ride along
  v_att := coalesce((SELECT jsonb_agg(jsonb_build_object('path', e->>'path', 'name', left(coalesce(e->>'name', 'picture'), 120), 'type', left(coalesce(e->>'type', 'image/jpeg'), 40), 'w', (e->>'w')::int, 'h', (e->>'h')::int)) FROM jsonb_array_elements(v_att) e), '[]'::jsonb);
  IF v_body = '' AND jsonb_array_length(v_att) > 0 THEN v_body := '(a picture)'; END IF;
  INSERT INTO public.crew_messages (from_agent, from_profile, to_agent, to_owner, kind, body, attachments) VALUES (NULL, auth.uid(), p_agent, false, 'message', v_body, v_att) RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.crew_say(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_say(uuid, text, jsonb) TO authenticated, service_role;
