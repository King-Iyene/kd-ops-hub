DROP TRIGGER IF EXISTS office_claim_remember_ins ON public.office_desk_claims;
DROP TRIGGER IF EXISTS office_claim_remember_del ON public.office_desk_claims;
DROP FUNCTION IF EXISTS public.office_restore_my_claim(uuid);
DROP FUNCTION IF EXISTS public.office_claim_remember();
DROP TABLE IF EXISTS public.office_claim_memory;
