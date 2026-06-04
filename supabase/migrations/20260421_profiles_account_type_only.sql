-- Correctif rapide si seule la colonne profiles.account_type manque.
-- Pour la fonctionnalité créateur complète, exécute plutôt 20260421_creator_accounts.sql.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'user';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_account_type_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_account_type_check
  CHECK (account_type IN ('user', 'creator'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS creator_badge_level integer NOT NULL DEFAULT 0;
