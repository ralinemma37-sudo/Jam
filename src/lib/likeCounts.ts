import { supabase } from "@/src/lib/supabase";

export async function fetchLikeCounts(postIds: string[]) {
  if (postIds.length === 0) return {};

  const { data, error } = await supabase
    .from("likes")
    .select("post_id", { count: "exact", head: false })
    .in("post_id", postIds);

  if (error) throw new Error(error.message);

  const map: Record<string, number> = {};
  for (const r of data ?? []) {
    map[r.post_id] = (map[r.post_id] ?? 0) + 1;
  }
  return map;
}
