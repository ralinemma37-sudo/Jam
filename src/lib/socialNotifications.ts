import { supabase } from "@/src/lib/supabase";

export type SocialNotificationType = "follow" | "like" | "comment";

/**
 * Insère une notification pour le destinataire (user_id).
 * Ne bloque jamais l’UI : erreurs loguées uniquement.
 */
export async function createSocialNotification(input: {
  type: SocialNotificationType;
  recipientUserId: string;
  actorUserId: string;
  postId?: string | null;
}): Promise<void> {
  const { recipientUserId, actorUserId, type, postId } = input;
  if (!recipientUserId || !actorUserId || recipientUserId === actorUserId) return;

  try {
    const { error } = await supabase.from("notifications").insert({
      user_id: recipientUserId,
      actor_id: actorUserId,
      type,
      post_id: postId ?? null,
      read: false,
    });
    if (error) {
      console.warn("[createSocialNotification]", error.message);
    }
  } catch (e) {
    console.warn("[createSocialNotification]", e);
  }
}
