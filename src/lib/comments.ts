import { supabase } from "@/src/lib/supabase";

export type DbComment = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  parent_id?: string | null;
};

export async function fetchComments(postId: string): Promise<DbComment[]> {
  const { data, error } = await supabase
    .from("comments")
    .select("id,post_id,user_id,content,created_at,parent_id")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as DbComment[];
}

export async function addComment(
  postId: string,
  content: string,
  parentId?: string | null
) {
  const text = content.trim();
  if (!text) throw new Error("Commentaire vide");

  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const row: Record<string, unknown> = {
    post_id: postId,
    user_id: user.id,
    content: text,
  };
  if (parentId) row.parent_id = parentId;

  const { error } = await supabase.from("comments").insert(row);

  if (error) throw new Error(error.message);
}

/** Supprime un commentaire uniquement si `auth.uid()` = `user_id` (RLS). */
export async function deleteMyComment(commentId: string) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error } = await supabase
    .from("comments")
    .delete()
    .eq("id", commentId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
}
