-- TOD vs Jam + type de média (image / vidéo courte)
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS post_kind text NOT NULL DEFAULT 'jam';

ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_post_kind_check;

ALTER TABLE public.posts
  ADD CONSTRAINT posts_post_kind_check CHECK (post_kind IN ('tod', 'jam'));

ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'image';

ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_media_type_check;

ALTER TABLE public.posts
  ADD CONSTRAINT posts_media_type_check CHECK (media_type IN ('image', 'video'));
