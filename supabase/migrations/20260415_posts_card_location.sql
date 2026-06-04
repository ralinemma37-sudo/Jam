-- Localisation affichée sur la carte (optionnelle, choisie à la publication).
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS card_location_city text;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS card_location_region text;

COMMENT ON COLUMN public.posts.card_location_city IS 'Ville / libellé principal affiché sur le dos de carte (optionnel).';
COMMENT ON COLUMN public.posts.card_location_region IS 'Sous-ligne région / département (optionnel).';
