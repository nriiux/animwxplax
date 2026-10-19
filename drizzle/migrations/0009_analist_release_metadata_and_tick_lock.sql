ALTER TABLE public.airing_schedules ADD COLUMN IF NOT EXISTS total_episodes integer;
ALTER TABLE public.release_research ADD COLUMN IF NOT EXISTS scan_lease_until timestamptz;
CREATE OR REPLACE FUNCTION public.claim_airing_tick(p_now timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.release_research SET scan_lease_until = p_now + interval '2 minutes' WHERE id = 1 AND (scan_lease_until IS NULL OR scan_lease_until < p_now);
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_airing_tick(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_airing_tick(timestamptz) TO service_role;