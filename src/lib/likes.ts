import { supabase } from "@/src/lib/supabase";

export async function fetchMyLikedPostIds(postIds: string[]) {
  if (postIds.length === 0) return new Set<string>();

  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return new Set<string>();

  const { data, error } = await supabase
    .from("likes")
    .select("post_id")
    .eq("user_id", user.id)
    .in("post_id", postIds);

  if (error) throw new Error(error.message);

  return new Set((data ?? []).map((r: any) => r.post_id as string));
}

function isDuplicateLikeError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = String(error.message ?? "").toLowerCase();
  return (
    String(error.code) === "23505" || msg.includes("duplicate") || msg.includes("unique")
  );
}

export async function setPostLike(postId: string, like: boolean) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  if (!like) {
    const { error } = await supabase
      .from("likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", user.id);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from("likes").insert({
    post_id: postId,
    user_id: user.id,
  });
  if (error && !isDuplicateLikeError(error)) {
    throw new Error(error.message);
  }
}

/** Bascule like post ; retourne le nouvel état (true = liké). */
export async function togglePostLike(postId: string, currentlyLiked: boolean): Promise<boolean> {
  await setPostLike(postId, !currentlyLiked);
  return !currentlyLiked;
}
