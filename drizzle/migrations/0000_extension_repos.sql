CREATE TABLE public.extension_repos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL UNIQUE,
  name text NOT NULL,
  format text,
  index_url text,
  extension_count int NOT NULL DEFAULT 0,
  source_count int NOT NULL DEFAULT 0,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.extension_repos TO service_role;
ALTER TABLE public.extension_repos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sources ADD COLUMN repo_id uuid REFERENCES public.extension_repos(id) ON DELETE SET NULL;
ALTER TABLE public.sources ADD COLUMN ext_meta jsonb;