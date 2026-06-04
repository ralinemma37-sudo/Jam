-- Titres enregistrés depuis la note sur le feed (≠ playlist_items).

CREATE TABLE IF NOT EXISTS public.user_feed_saved_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  track_id text NOT NULL,
  track_title text NOT NULL DEFAULT '',
  track_artist text NOT NULL DEFAULT '',
  track_preview_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_feed_saved_tracks_user_track_uidx UNIQUE (user_id, track_id)
);

CREATE INDEX IF NOT EXISTS user_feed_saved_tracks_user_id_idx
  ON public.user_feed_saved_tracks (user_id);

ALTER TABLE public.user_feed_saved_tracks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_feed_saved_tracks_select_own" ON public.user_feed_saved_tracks;
CREATE POLICY "user_feed_saved_tracks_select_own"
  ON public.user_feed_saved_tracks FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_feed_saved_tracks_insert_own" ON public.user_feed_saved_tracks;
CREATE POLICY "user_feed_saved_tracks_insert_own"
  ON public.user_feed_saved_tracks FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_feed_saved_tracks_update_own" ON public.user_feed_saved_tracks;
CREATE POLICY "user_feed_saved_tracks_update_own"
  ON public.user_feed_saved_tracks FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_feed_saved_tracks_delete_own" ON public.user_feed_saved_tracks;
CREATE POLICY "user_feed_saved_tracks_delete_own"
  ON public.user_feed_saved_tracks FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
