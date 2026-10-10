CREATE TABLE public.series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  source text NOT NULL DEFAULT 'animeav1',
  title text NOT NULL,
  image text,
  content_id uuid,
  season int,
  last_episode_seen numeric,
  added_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slug, source)
);
GRANT ALL ON public.series TO service_role;
ALTER TABLE public.series ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.api_rejections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_key text NOT NULL UNIQUE,
  title text NOT NULL,
  slugs text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.api_rejections TO service_role;
ALTER TABLE public.api_rejections ENABLE ROW LEVEL SECURITY;