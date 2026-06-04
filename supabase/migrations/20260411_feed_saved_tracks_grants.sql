-- Accès explicite (certains projets self-hostés / restores oublient les grants par défaut).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_feed_saved_tracks TO authenticated;
GRANT ALL ON public.user_feed_saved_tracks TO service_role;
