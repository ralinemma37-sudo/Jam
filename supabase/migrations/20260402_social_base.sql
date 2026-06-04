-- Jam — socle réseau (à exécuter dans le SQL Editor Supabase si besoin).
-- Vérifie les noms de schéma / tables avant d’appliquer (posts, auth.users).

-- 1) Unicité follow : un follower ne suit qu’une fois une même personne
CREATE UNIQUE INDEX IF NOT EXISTS follows_follower_following_unique
  ON public.follows (follower_id, following_id);

-- 2) Table notifications (si elle n’existe pas encore)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  type text NOT NULL,
  post_id uuid REFERENCES public.posts (id) ON DELETE CASCADE,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_id_created_at_idx
  ON public.notifications (user_id, created_at DESC);

-- RLS : à activer selon ta politique (ex. user_id = auth.uid() pour SELECT/UPDATE).
