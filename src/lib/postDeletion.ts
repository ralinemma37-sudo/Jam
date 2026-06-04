import { supabase } from "@/src/lib/supabase";

const POSTS_BUCKET = "posts";

/**
 * Supprime un post dont l’utilisateur courant est l’auteur (nettoyage des tables liées + storage).
 */
export async function deleteMyPost(postId: string, imagePath: string | null | undefined): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error: nErr } = await supabase.from("notifications").delete().eq("post_id", postId);
  if (nErr) console.warn("[deleteMyPost] notifications:", nErr.message);
  await supabase.from("likes").delete().eq("post_id", postId);
  await supabase.from("comments").delete().eq("post_id", postId);
  await supabase.from("saved_posts").delete().eq("post_id", postId);

  const { error: delErr } = await supabase
    .from("posts")
    .delete()
    .eq("id", postId)
    .eq("user_id", user.id);

  if (delErr) throw new Error(delErr.message);

  if (imagePath) {
    await supabase.storage.from(POSTS_BUCKET).remove([imagePath]);
  }
}
