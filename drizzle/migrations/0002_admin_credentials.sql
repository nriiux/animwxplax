CREATE TABLE public.admin_credentials (id int PRIMARY KEY DEFAULT 1 CHECK (id = 1), email text NOT NULL, password_hash text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.admin_credentials TO service_role;
ALTER TABLE public.admin_credentials ENABLE ROW LEVEL SECURITY;