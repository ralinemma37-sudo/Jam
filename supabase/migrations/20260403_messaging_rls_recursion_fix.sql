-- Correctif : "infinite recursion detected in policy for relation conversation_participants"
-- À exécuter UNE FOIS si tu as déjà appliqué l’ancienne version de 20260402_messaging.sql (sans la fonction).
-- Recrée la fonction + remplace toutes les policies concernées.

CREATE OR REPLACE FUNCTION public.conv_has_participant(p_conversation_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_participants cp
    WHERE cp.conversation_id = p_conversation_id
      AND cp.user_id = p_user_id
  );
$$;

REVOKE ALL ON FUNCTION public.conv_has_participant(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.conv_has_participant(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "conversations_select_member" ON public.conversations;
CREATE POLICY "conversations_select_member" ON public.conversations
  FOR SELECT TO authenticated
  USING (public.conv_has_participant(conversations.id, auth.uid()));

DROP POLICY IF EXISTS "cp_select_member" ON public.conversation_participants;
CREATE POLICY "cp_select_member" ON public.conversation_participants
  FOR SELECT TO authenticated
  USING (public.conv_has_participant(conversation_participants.conversation_id, auth.uid()));

DROP POLICY IF EXISTS "cp_insert" ON public.conversation_participants;
CREATE POLICY "cp_insert" ON public.conversation_participants
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.conv_has_participant(conversation_participants.conversation_id, auth.uid())
  );

DROP POLICY IF EXISTS "messages_select_member" ON public.messages;
CREATE POLICY "messages_select_member" ON public.messages
  FOR SELECT TO authenticated
  USING (public.conv_has_participant(messages.conversation_id, auth.uid()));

DROP POLICY IF EXISTS "messages_insert_self" ON public.messages;
CREATE POLICY "messages_insert_self" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.conv_has_participant(messages.conversation_id, auth.uid())
  );
