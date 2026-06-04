-- Compte créateur : type de compte, créations musicales, liaison cartes (posts), réactions.

-- 1) Type de compte extensible (user | creator ; autres types plus tard)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'user';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_account_type_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_account_type_check
  CHECK (account_type IN ('user', 'creator'));

COMMENT ON COLUMN public.profiles.account_type IS 'Type de compte : user (défaut), creator (artiste). Extensible.';

-- Gamification créateur (badges futurs)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS creator_badge_level integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.profiles.creator_badge_level IS 'Niveau badge créateur (gamification future).';

-- 2) Créations musicales
CREATE TABLE IF NOT EXISTS public.creator_creations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  audio_path text NOT NULL,
  cover_path text,
  status text NOT NULL DEFAULT 'draft',
  total_reactions_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  CONSTRAINT creator_creations_status_check CHECK (status IN ('draft', 'published')),
  CONSTRAINT creator_creations_title_len CHECK (char_length(trim(title)) >= 1 AND char_length(title) <= 200)
);

CREATE INDEX IF NOT EXISTS creator_creations_user_id_idx
  ON public.creator_creations (user_id);

CREATE INDEX IF NOT EXISTS creator_creations_user_status_published_idx
  ON public.creator_creations (user_id, status, published_at DESC NULLS LAST);

COMMENT ON TABLE public.creator_creations IS 'Musiques originales importées par les comptes créateur.';
COMMENT ON COLUMN public.creator_creations.total_reactions_count IS 'Agrégat réactions (likes, etc.) — mis à jour par trigger futur.';

-- 3) Liaison carte (post) ↔ création
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS creation_id uuid REFERENCES public.creator_creations (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS posts_creation_id_idx
  ON public.posts (creation_id)
  WHERE creation_id IS NOT NULL;

-- 4) Réactions sur créations (extensible : like, mood, etc.)
CREATE TABLE IF NOT EXISTS public.creator_creation_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creation_id uuid NOT NULL REFERENCES public.creator_creations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reaction_type text NOT NULL DEFAULT 'like',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT creator_creation_reactions_type_check
    CHECK (reaction_type IN ('like', 'fire', 'chill', 'love', 'sad', 'chaos')),
  CONSTRAINT creator_creation_reactions_unique
    UNIQUE (creation_id, user_id, reaction_type)
);

CREATE INDEX IF NOT EXISTS creator_creation_reactions_creation_idx
  ON public.creator_creation_reactions (creation_id);

-- 5) updated_at automatique
CREATE OR REPLACE FUNCTION public.set_creator_creations_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS creator_creations_set_updated_at ON public.creator_creations;
CREATE TRIGGER creator_creations_set_updated_at
  BEFORE UPDATE ON public.creator_creations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_creator_creations_updated_at();

-- Publier : renseigner published_at
CREATE OR REPLACE FUNCTION public.creator_creations_set_published_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'published' AND (OLD.status IS DISTINCT FROM 'published' OR OLD.published_at IS NULL) THEN
    NEW.published_at = COALESCE(NEW.published_at, now());
  ELSIF NEW.status = 'draft' THEN
    NEW.published_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS creator_creations_published_at ON public.creator_creations;
CREATE TRIGGER creator_creations_published_at
  BEFORE INSERT OR UPDATE OF status ON public.creator_creations
  FOR EACH ROW
  EXECUTE FUNCTION public.creator_creations_set_published_at();

-- 6) RLS creator_creations
ALTER TABLE public.creator_creations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "creator_creations_select" ON public.creator_creations;
CREATE POLICY "creator_creations_select"
  ON public.creator_creations FOR SELECT TO authenticated
  USING (
    status = 'published'
    OR auth.uid() = user_id
  );

DROP POLICY IF EXISTS "creator_creations_insert_own_creator" ON public.creator_creations;
CREATE POLICY "creator_creations_insert_own_creator"
  ON public.creator_creations FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.account_type = 'creator'
    )
  );

DROP POLICY IF EXISTS "creator_creations_update_own" ON public.creator_creations;
CREATE POLICY "creator_creations_update_own"
  ON public.creator_creations FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "creator_creations_delete_own" ON public.creator_creations;
CREATE POLICY "creator_creations_delete_own"
  ON public.creator_creations FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 7) RLS réactions
ALTER TABLE public.creator_creation_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "creator_creation_reactions_select" ON public.creator_creation_reactions;
CREATE POLICY "creator_creation_reactions_select"
  ON public.creator_creation_reactions FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "creator_creation_reactions_insert_own" ON public.creator_creation_reactions;
CREATE POLICY "creator_creation_reactions_insert_own"
  ON public.creator_creation_reactions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "creator_creation_reactions_delete_own" ON public.creator_creation_reactions;
CREATE POLICY "creator_creation_reactions_delete_own"
  ON public.creator_creation_reactions FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 8) posts.creation_id : seules ses créations publiées (ou brouillon si soi)
CREATE OR REPLACE FUNCTION public.posts_creation_belongs_to_user()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.creation_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.creator_creations c
    WHERE c.id = NEW.creation_id
      AND c.user_id = NEW.user_id
      AND (c.status = 'published' OR c.user_id = auth.uid())
  ) THEN
    RAISE EXCEPTION 'creation_id invalide ou non autorisé';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posts_check_creation_id ON public.posts;
CREATE TRIGGER posts_check_creation_id
  BEFORE INSERT OR UPDATE OF creation_id ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.posts_creation_belongs_to_user();

-- 9) Bucket Storage « creations » (audio + covers)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'creations',
  'creations',
  false,
  104857600,
  ARRAY['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/aac', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "creations_storage_select_auth" ON storage.objects;
CREATE POLICY "creations_storage_select_auth"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'creations');

DROP POLICY IF EXISTS "creations_storage_insert_own" ON storage.objects;
CREATE POLICY "creations_storage_insert_own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "creations_storage_update_own" ON storage.objects;
CREATE POLICY "creations_storage_update_own"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "creations_storage_delete_own" ON storage.objects;
CREATE POLICY "creations_storage_delete_own"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'creations'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
