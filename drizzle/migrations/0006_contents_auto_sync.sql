ALTER TABLE public.contents ADD COLUMN IF NOT EXISTS auto_sync boolean NOT NULL DEFAULT false;
ALTER TABLE public.contents ADD COLUMN IF NOT EXISTS auto_synced_at timestamptz;