-- Suppression de ses propres commentaires uniquement.
DROP POLICY IF EXISTS "comments_delete_self" ON public.comments;
CREATE POLICY "comments_delete_self"
  ON public.comments FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
