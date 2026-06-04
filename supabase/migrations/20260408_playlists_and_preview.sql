-- Playlists nommées par utilisateur + aperçu audio sur les titres.
-- Réactive la suppression de ses propres likes (retirer un titre des « titres likés »).

CREATE TABLE IF NOT EXISTS public.user_playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_playlists_user_name_unique UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS user_playlists_user_id_idx ON public.user_playlists (user_id);

ALTER TABLE public.playlist_items
  ADD COLUMN IF NOT EXISTS playlist_id uuid REFERENCES public.user_playlists (id) ON DELETE CASCADE;

ALTER TABLE public.playlist_items
  ADD COLUMN IF NOT EXISTS track_preview_url text;

-- Une playlist « Principal » par profil, puis rattachement des lignes existantes.
INSERT INTO public.user_playlists (user_id, name)
SELECT p.id, 'Principal'
FROM public.profiles p
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_playlists u WHERE u.user_id = p.id AND u.name = 'Principal'
);

UPDATE public.playlist_items pi
SET playlist_id = up.id
FROM public.user_playlists up
WHERE up.user_id = pi.user_id
  AND up.name = 'Principal'
  AND pi.playlist_id IS NULL;

INSERT INTO public.user_playlists (user_id, name)
SELECT DISTINCT pi.user_id, 'Principal'
FROM public.playlist_items pi
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_playlists u WHERE u.user_id = pi.user_id AND u.name = 'Principal'
);

UPDATE public.playlist_items pi
SET playlist_id = up.id
FROM public.user_playlists up
WHERE up.user_id = pi.user_id
  AND up.name = 'Principal'
  AND pi.playlist_id IS NULL;

DELETE FROM public.playlist_items a
USING public.playlist_items b
WHERE a.playlist_id IS NOT NULL
  AND b.playlist_id IS NOT NULL
  AND a.playlist_id = b.playlist_id
  AND a.track_id = b.track_id
  AND a.created_at < b.created_at;

CREATE UNIQUE INDEX IF NOT EXISTS playlist_items_playlist_track_uidx
  ON public.playlist_items (playlist_id, track_id)
  WHERE playlist_id IS NOT NULL;

ALTER TABLE public.user_playlists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_playlists_select_auth" ON public.user_playlists;
CREATE POLICY "user_playlists_select_auth"
  ON public.user_playlists FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "user_playlists_insert_own" ON public.user_playlists;
CREATE POLICY "user_playlists_insert_own"
  ON public.user_playlists FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_playlists_update_own" ON public.user_playlists;
CREATE POLICY "user_playlists_update_own"
  ON public.user_playlists FOR UPDATE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_playlists_delete_own" ON public.user_playlists;
CREATE POLICY "user_playlists_delete_own"
  ON public.user_playlists FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "likes_delete_self" ON public.likes;
CREATE POLICY "likes_delete_self"
  ON public.likes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
