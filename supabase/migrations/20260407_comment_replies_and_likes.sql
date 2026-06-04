-- Réponses aux commentaires + j’aime sur commentaire.
-- Applique sur Supabase (SQL Editor ou `supabase db push`).
-- Prérequis : table public.comments (id, post_id, user_id, content, created_at).

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.comments (id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS public.comment_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES public.comments (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comment_likes_comment_user_unique UNIQUE (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS comment_likes_comment_id_idx ON public.comment_likes (comment_id);
CREATE INDEX IF NOT EXISTS comment_likes_user_id_idx ON public.comment_likes (user_id);

ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comment_likes_select_auth" ON public.comment_likes;
CREATE POLICY "comment_likes_select_auth"
  ON public.comment_likes FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "comment_likes_insert_self" ON public.comment_likes;
CREATE POLICY "comment_likes_insert_self"
  ON public.comment_likes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "comment_likes_delete_self" ON public.comment_likes;
CREATE POLICY "comment_likes_delete_self"
  ON public.comment_likes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
