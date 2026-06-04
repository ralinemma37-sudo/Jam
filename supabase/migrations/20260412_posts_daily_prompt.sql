-- Métadonnées optionnelles : réponse à la question musicale du jour
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS daily_prompt_date date NULL,
  ADD COLUMN IF NOT EXISTS daily_prompt_index integer NULL;
