-- Ordre personnalisé des playlists et des titres dans une playlist.

ALTER TABLE public.user_playlists
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

ALTER TABLE public.playlist_items
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

WITH numbered AS (
  SELECT
    id,
    row_number() OVER (PARTITION BY user_id ORDER BY created_at ASC) - 1 AS rn
  FROM public.user_playlists
)
UPDATE public.user_playlists u
SET sort_order = numbered.rn
FROM numbered
WHERE u.id = numbered.id;

WITH numbered AS (
  SELECT
    id,
    row_number() OVER (PARTITION BY playlist_id ORDER BY created_at DESC) - 1 AS rn
  FROM public.playlist_items
  WHERE playlist_id IS NOT NULL
)
UPDATE public.playlist_items pi
SET sort_order = numbered.rn
FROM numbered
WHERE pi.id = numbered.id;

CREATE INDEX IF NOT EXISTS user_playlists_user_sort_idx
  ON public.user_playlists (user_id, sort_order);

CREATE INDEX IF NOT EXISTS playlist_items_playlist_sort_idx
  ON public.playlist_items (playlist_id, sort_order);
