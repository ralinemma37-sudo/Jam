-- Fix : "new row violates row-level security policy for table conversations"
-- Cause : INSERT ... RETURNING (.select()) applique la policy SELECT, qui exige déjà un
--         participant — impossible avant d’insérer les lignes dans conversation_participants.
--
-- À exécuter une fois dans le SQL Editor Supabase (projet déjà migré sans created_by).

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL;

DROP POLICY IF EXISTS "conversations_select_member" ON public.conversations;
CREATE POLICY "conversations_select_member" ON public.conversations
  FOR SELECT TO authenticated
  USING (
    public.conv_has_participant(conversations.id, auth.uid())
    OR conversations.created_by = auth.uid()
  );

DROP POLICY IF EXISTS "conversations_insert_auth" ON public.conversations;
CREATE POLICY "conversations_insert_auth" ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());
