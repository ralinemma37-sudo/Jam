-- Streak TOD (jours consécutifs avec au moins un post post_kind = tod)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS tod_streak integer NOT NULL DEFAULT 0;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_tod_local_date text;

COMMENT ON COLUMN public.profiles.tod_streak IS 'Jours consécutifs de réponse au TOD (mis à jour côté app après publication TOD).';
COMMENT ON COLUMN public.profiles.last_tod_local_date IS 'Dernière date locale (YYYY-MM-DD) où un TOD a été publié.';
