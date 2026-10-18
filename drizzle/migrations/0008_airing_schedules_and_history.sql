CREATE TABLE public.airing_schedules (
 content_id uuid PRIMARY KEY REFERENCES public.contents(id) ON DELETE CASCADE,
 anilist_id integer,
 metadata_source text,
 titles jsonb NOT NULL DEFAULT '[]',
 release_status text NOT NULL DEFAULT 'UNKNOWN',
 airing_at timestamptz,
 next_episode integer,
 related_releases jsonb NOT NULL DEFAULT '[]',
 research_due_at timestamptz NOT NULL DEFAULT now(),
 researched_at timestamptz,
 next_scan_at timestamptz,
 last_attempt_at timestamptz,
 last_success_at timestamptz,
 last_added integer NOT NULL DEFAULT 0,
 failure_count integer NOT NULL DEFAULT 0,
 last_error text,
 research_error text,
 lease_until timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.airing_schedules TO service_role;
ALTER TABLE public.airing_schedules ENABLE ROW LEVEL SECURITY;
CREATE INDEX airing_schedules_due ON public.airing_schedules(next_scan_at);
CREATE TABLE public.airing_scan_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 content_id uuid REFERENCES public.contents(id) ON DELETE CASCADE,
 trigger_kind text NOT NULL,
 status text NOT NULL,
 added integer NOT NULL DEFAULT 0,
 message text,
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz
);
GRANT ALL ON public.airing_scan_logs TO service_role;
ALTER TABLE public.airing_scan_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX airing_scan_logs_content ON public.airing_scan_logs(content_id, started_at DESC);
CREATE TABLE public.release_research (
 id integer PRIMARY KEY DEFAULT 1,
 next_run_at timestamptz NOT NULL DEFAULT now(),
 last_success_at timestamptz,
 lease_until timestamptz,
 releases jsonb NOT NULL DEFAULT '[]',
 last_error text
);
GRANT ALL ON public.release_research TO service_role;
ALTER TABLE public.release_research ENABLE ROW LEVEL SECURITY;
INSERT INTO public.airing_schedules(content_id) SELECT id FROM public.contents WHERE kind = 'series' ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.claim_airing_scan(p_content_id uuid, p_now timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.airing_schedules SET lease_until = p_now + interval '2 minutes', last_attempt_at = p_now
 WHERE content_id = p_content_id AND (lease_until IS NULL OR lease_until < p_now);
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_airing_scan(uuid,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_airing_scan(uuid,timestamptz) TO service_role;