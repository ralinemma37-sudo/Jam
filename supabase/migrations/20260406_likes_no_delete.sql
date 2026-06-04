-- Les likes ne sont plus retirables côté API (aligné avec l’app).
DROP POLICY IF EXISTS "likes_delete_self" ON public.likes;
