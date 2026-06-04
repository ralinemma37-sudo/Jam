import { supabase } from "@/src/lib/supabase";

export type VibeVoteDir = 1 | -1;

export type PostVibeSnapshot = {
  up: number;
  down: number;
  myVote: VibeVoteDir | null;
};

/**
 * Agrège les votes vibe par post + vote du user courant (si connecté).
 */
export async function fetchVibeSnapshotForPosts(
  postIds: string[],
  userId: string | null
): Promise<Record<string, PostVibeSnapshot>> {
  const out: Record<string, PostVibeSnapshot> = {};
  if (postIds.length === 0) return out;

  for (const id of postIds) {
    out[id] = { up: 0, down: 0, myVote: null };
  }

  try {
    const { data, error } = await supabase
      .from("post_vibe_votes")
      .select("post_id,user_id,vote")
      .in("post_id", postIds);

    if (error) {
      console.warn("[postVibeVotes] fetch:", error.message);
      return out;
    }

    for (const row of data ?? []) {
      const pid = row.post_id as string;
      const v = Number(row.vote);
      if (!out[pid]) continue;
      if (v === 1) out[pid].up += 1;
      else if (v === -1) out[pid].down += 1;
      if (userId && row.user_id === userId) {
        out[pid].myVote = v === 1 ? 1 : -1;
      }
    }
  } catch (e: any) {
    console.warn("[postVibeVotes] fetch exception:", e?.message ?? e);
  }

  return out;
}

export async function upsertPostVibeVote(postId: string, vote: VibeVoteDir): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Non connecté");

  const { error } = await supabase.from("post_vibe_votes").upsert(
    { post_id: postId, user_id: uid, vote },
    { onConflict: "post_id,user_id" }
  );

  if (error) throw new Error(error.message);
}
