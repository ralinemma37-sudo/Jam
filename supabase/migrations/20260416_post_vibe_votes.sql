-- Votes « vibe positive / moins positive » sur les posts (dos de carte fil).
CREATE TABLE IF NOT EXISTS public.post_vibe_votes (
  post_id uuid NOT NULL REFERENCES public.posts (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  vote smallint NOT NULL CHECK (vote IN (1, -1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS post_vibe_votes_post_id_idx ON public.post_vibe_votes (post_id);

ALTER TABLE public.post_vibe_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "post_vibe_votes_select_auth" ON public.post_vibe_votes;
CREATE POLICY "post_vibe_votes_select_auth"
  ON public.post_vibe_votes FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "post_vibe_votes_insert_self" ON public.post_vibe_votes;
CREATE POLICY "post_vibe_votes_insert_self"
  ON public.post_vibe_votes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "post_vibe_votes_update_self" ON public.post_vibe_votes;
CREATE POLICY "post_vibe_votes_update_self"
  ON public.post_vibe_votes FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE ON public.post_vibe_votes TO authenticated;
