CREATE TABLE public.episode_reactions (
  slug text NOT NULL CHECK (char_length(slug) BETWEEN 1 AND 200),
  episode integer NOT NULL CHECK (episode >= 0),
  device_id uuid NOT NULL,
  value smallint NOT NULL CHECK (value IN (1, -1)),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (slug, episode, device_id)
);
GRANT ALL ON public.episode_reactions TO service_role;
ALTER TABLE public.episode_reactions ENABLE ROW LEVEL SECURITY;