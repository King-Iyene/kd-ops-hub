-- Trial: low-risk, reversible actions run without the owner's click. Only creating NEW Drive files, a daily cap per agent, owner can switch off.
CREATE TABLE IF NOT EXISTS public.crew_auto_policy (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT true,
  actions text[] NOT NULL DEFAULT ARRAY['drive.create'],
  max_per_agent_day integer NOT NULL DEFAULT 3 CHECK (max_per_agent_day BETWEEN 1 AND 20),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.crew_auto_policy (id) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.crew_auto_policy ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_auto_policy_owner ON public.crew_auto_policy;
CREATE POLICY crew_auto_policy_owner ON public.crew_auto_policy FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_auto_policy FROM PUBLIC, anon; GRANT SELECT ON public.crew_auto_policy TO authenticated;

CREATE OR REPLACE FUNCTION public.crew_auto_approve() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $f$
DECLARE pol public.crew_auto_policy;
BEGIN
  SELECT * INTO pol FROM public.crew_auto_policy WHERE id;
  IF NOT FOUND OR NOT pol.enabled OR NEW.status <> 'pending' OR NOT (NEW.action = ANY (pol.actions)) THEN RETURN NULL; END IF;
  IF NEW.action = 'drive.create' AND (coalesce(NEW.payload ->> 'title','') = '' OR char_length(coalesce(NEW.payload ->> 'content','')) > 50000) THEN RETURN NULL; END IF;
  IF (SELECT count(*) FROM public.crew_proposals p WHERE p.agent_id = NEW.agent_id AND p.action = NEW.action AND p.decision_note LIKE 'Auto-approved%' AND p.created_at > now() - interval '24 hours') >= pol.max_per_agent_day THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.crew_agents a WHERE a.id = NEW.agent_id AND a.paused) THEN RETURN NULL; END IF;
  UPDATE public.crew_proposals SET status = 'approved', decided_at = now(), decision_note = 'Auto-approved (trial: new file only, daily cap, owner can switch it off)' WHERE id = NEW.id AND status = 'pending';
  RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS crew_auto_approve ON public.crew_proposals;
CREATE TRIGGER crew_auto_approve AFTER INSERT ON public.crew_proposals FOR EACH ROW EXECUTE FUNCTION public.crew_auto_approve();
