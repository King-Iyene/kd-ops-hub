-- Offices are claimed per person. This remembers each person's office, so if the claim ever disappears (an admin action, a rebuilt layout...) it is put back
-- when they open the office, as long as nobody else took it. A person who gives their own office up on purpose is forgotten, so it is never forced back on them.
CREATE TABLE IF NOT EXISTS public.office_claim_memory (
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  space_id   uuid NOT NULL REFERENCES public.office_spaces(id) ON DELETE CASCADE,
  office_id  text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, space_id)
);
ALTER TABLE public.office_claim_memory ENABLE ROW LEVEL SECURITY;
-- no policies: only the two functions below (security definer) read or write it

INSERT INTO public.office_claim_memory (user_id, space_id, office_id)
SELECT user_id, space_id, office_id FROM public.office_desk_claims
ON CONFLICT (user_id, space_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.office_claim_remember() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- the person gave it up themself: forget it. Anything else (an admin, a cascade) keeps the memory so it can be restored.
    IF auth.uid() IS NOT NULL AND auth.uid() = OLD.user_id THEN
      DELETE FROM public.office_claim_memory WHERE user_id = OLD.user_id AND space_id = OLD.space_id AND office_id = OLD.office_id;
    END IF;
    RETURN OLD;
  END IF;
  INSERT INTO public.office_claim_memory (user_id, space_id, office_id) VALUES (NEW.user_id, NEW.space_id, NEW.office_id)
  ON CONFLICT (user_id, space_id) DO UPDATE SET office_id = EXCLUDED.office_id, updated_at = now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS office_claim_remember_ins ON public.office_desk_claims;
CREATE TRIGGER office_claim_remember_ins AFTER INSERT OR UPDATE ON public.office_desk_claims FOR EACH ROW EXECUTE FUNCTION public.office_claim_remember();
DROP TRIGGER IF EXISTS office_claim_remember_del ON public.office_desk_claims;
CREATE TRIGGER office_claim_remember_del AFTER DELETE ON public.office_desk_claims FOR EACH ROW EXECUTE FUNCTION public.office_claim_remember();

-- Called when someone opens the office: if they have no office now but had one, and it is still free, give it back. Does nothing otherwise. Returns the office id restored, or null.
CREATE OR REPLACE FUNCTION public.office_restore_my_claim(p_space uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); mem text;
BEGIN
  IF me IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.office_desk_claims WHERE space_id = p_space AND user_id = me) THEN RETURN NULL; END IF;
  SELECT office_id INTO mem FROM public.office_claim_memory WHERE user_id = me AND space_id = p_space;
  IF mem IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.office_desk_claims WHERE space_id = p_space AND office_id = mem) THEN RETURN NULL; END IF;
  INSERT INTO public.office_desk_claims (space_id, office_id, user_id) VALUES (p_space, mem, me) ON CONFLICT DO NOTHING;
  RETURN mem;
END $$;
REVOKE ALL ON FUNCTION public.office_restore_my_claim(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.office_restore_my_claim(uuid) TO authenticated;
