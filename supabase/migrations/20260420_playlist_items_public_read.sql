-- Les playlists (user_playlists) sont déjà lisibles par tous les comptes connectés.
-- Les titres (playlist_items) doivent l’être aussi pour qu’un visiteur voie le contenu.

ALTER TABLE public.playlist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "playlist_items_select_auth" ON public.playlist_items;
CREATE POLICY "playlist_items_select_auth"
  ON public.playlist_items FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "playlist_items_insert_own" ON public.playlist_items;
CREATE POLICY "playlist_items_insert_own"
  ON public.playlist_items FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "playlist_items_update_own" ON public.playlist_items;
CREATE POLICY "playlist_items_update_own"
  ON public.playlist_items FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "playlist_items_delete_own" ON public.playlist_items;
CREATE POLICY "playlist_items_delete_own"
  ON public.playlist_items FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.playlist_items TO authenticated;
GRANT ALL ON public.playlist_items TO service_role;
