-- Pochette album sur les titres de playlist (affichage type Spotify).
ALTER TABLE public.playlist_items
  ADD COLUMN IF NOT EXISTS track_cover_url text;
