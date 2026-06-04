import { supabase } from "@/src/lib/supabase";

// Type minimal local (évite l'import DbPost qui peut casser selon ton projet)
export type SavedDbPost = {
  id: string;
  user_id?: string;
  image_path?: string;
  image_url?: string;
  caption?: string | null;
  track_title?: string | null;
  created_at?: string;
  expires_at?: string;
};

export async function fetchMySavedPostIds(postIds: string[]) {
  if (postIds.length === 0) return new Set<string>();

  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return new Set<string>();

  const { data, error } = await supabase
    .from("saved_posts")
    .select("post_id")
    .eq("user_id", user.id)
    .in("post_id", postIds);

  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r: any) => r.post_id as string));
}

export async function setSaved(postId: string, saved: boolean) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  if (saved) {
    const { error } = await supabase.from("saved_posts").insert({
      post_id: postId,
      user_id: user.id,
    });

    // tolère les doublons (si index unique côté DB)
    if (error && !String(error.message).toLowerCase().includes("duplicate")) {
      throw new Error(error.message);
    }
    return;
  }

  const { error } = await supabase
    .from("saved_posts")
    .delete()
    .eq("post_id", postId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
}

export async function fetchMySavedPosts(): Promise<SavedDbPost[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  // 1) liste des posts sauvegardés (ordre le plus récent => le plus ancien)
  const { data: saved, error: sErr } = await supabase
    .from("saved_posts")
    .select("post_id, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (sErr) throw new Error(sErr.message);

  const ids = (saved ?? []).map((r: any) => r.post_id as string);
  if (ids.length === 0) return [];

  // 2) récupérer les posts correspondants
  const { data: posts, error: pErr } = await supabase
    .from("posts")
    .select("id,user_id,image_path,caption,track_title,created_at,expires_at")
    .in("id", ids);

  if (pErr) throw new Error(pErr.message);

  // 3) garder l’ordre de saved_posts
  const byId = new Map((posts ?? []).map((p: any) => [p.id, p]));
  const ordered: SavedDbPost[] = ids.map((id) => byId.get(id)).filter(Boolean) as SavedDbPost[];

  // 4) signed URLs pour afficher les images privées
  const out: SavedDbPost[] = [];
  for (const p of ordered) {
    const path = p.image_path;
    if (!path) {
      out.push({ ...p, image_url: undefined });
      continue;
    }

    const { data: signed, error: signErr } = await supabase.storage
      .from("posts")
      .createSignedUrl(path, 60 * 60);

    if (signErr) {
      out.push({ ...p, image_url: undefined });
      continue;
    }

    out.push({ ...p, image_url: signed?.signedUrl });
  }

  return out;
}

/** Publications enregistrées d’un utilisateur (pour son profil public). */
export async function fetchSavedPostsForUser(profileUserId: string): Promise<SavedDbPost[]> {
  const { data: saved, error: sErr } = await supabase
    .from("saved_posts")
    .select("post_id, created_at")
    .eq("user_id", profileUserId)
    .order("created_at", { ascending: false });

  if (sErr) throw new Error(sErr.message);

  const ids = (saved ?? []).map((r: any) => r.post_id as string);
  if (ids.length === 0) return [];

  const { data: posts, error: pErr } = await supabase
    .from("posts")
    .select("id,user_id,image_path,caption,track_title,created_at,expires_at")
    .in("id", ids);

  if (pErr) throw new Error(pErr.message);

  const byId = new Map((posts ?? []).map((p: any) => [p.id, p]));
  const ordered: SavedDbPost[] = ids.map((id) => byId.get(id)).filter(Boolean) as SavedDbPost[];

  const out: SavedDbPost[] = [];
  for (const p of ordered) {
    const path = p.image_path;
    if (!path) {
      out.push({ ...p, image_url: undefined });
      continue;
    }

    const { data: signed, error: signErr } = await supabase.storage
      .from("posts")
      .createSignedUrl(path, 60 * 60);

    if (signErr) {
      out.push({ ...p, image_url: undefined });
      continue;
    }

    out.push({ ...p, image_url: signed?.signedUrl });
  }

  return out;
}
