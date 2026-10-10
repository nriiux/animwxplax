CREATE TABLE public.api_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  base_url text NOT NULL,
  provider_path text NOT NULL,
  audio text NOT NULL DEFAULT 'sub-es',
  priority integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true,
  last_status text NOT NULL DEFAULT 'unchecked',
  last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.api_providers TO service_role;
ALTER TABLE public.api_providers ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.api_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text,
  endpoint text NOT NULL,
  status integer,
  latency_ms integer,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.api_logs TO service_role;
ALTER TABLE public.api_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX api_logs_created_idx ON public.api_logs (created_at DESC);