import { supabase } from "@/src/lib/supabase";

export type DbNotification = {
  id: string;
  user_id: string;
  type: "like" | "comment" | "follow" | string;
  post_id: string | null;
  actor_id: string | null;
  read: boolean;
  created_at: string;

  actor_username?: string | null;
  actor_display_name?: string | null;
  actor_avatar_url?: string | null;
  /** Aperçu visuel du post lié (like / comment). */
  post_thumb_url?: string | null;
  /** Sous-ligne : « Titre – Artiste » ou extrait de légende. */
  post_subline?: string | null;
};

const DEFAULT_AVATAR =
  "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414";

async function resolveAvatarUrl(raw: string | null | undefined) {
  try {
    if (!raw) return DEFAULT_AVATAR;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;

    const { data, error } = await supabase.storage
      .from("avatars")
      .createSignedUrl(raw, 60 * 60 * 24 * 365);

    if (error) return DEFAULT_AVATAR;
    return data?.signedUrl ?? DEFAULT_AVATAR;
  } catch {
    return DEFAULT_AVATAR;
  }
}

async function signPostThumb(path: string | null | undefined): Promise<string | null> {
  if (!path?.trim()) return null;
  const { data, error } = await supabase.storage.from("posts").createSignedUrl(path.trim(), 60 * 60);
  if (error) return null;
  return data?.signedUrl ?? null;
}

export async function fetchMyNotifications(): Promise<DbNotification[]> {
  const { data: auth } = await supabase.auth.getUser();
  const myId = auth.user?.id;
  if (!myId) return [];

  // 1) Notifications du compte connecté uniquement
  const { data, error } = await supabase
    .from("notifications")
    .select("id,user_id,type,post_id,actor_id,read,created_at")
    .eq("user_id", myId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as any[];

  // 2) On récupère TOUS les actor_id uniques
  const actorIds = Array.from(
    new Set(rows.map((n) => n.actor_id).filter(Boolean))
  ) as string[];

  // 3) On fetch les profils des acteurs en batch
  let profilesMap: Record<
    string,
    { username: string | null; display_name: string | null; avatar_url: string | null }
  > = {};

  if (actorIds.length > 0) {
    const { data: profs, error: profErr } = await supabase
      .from("profiles")
      .select("id,username,display_name,avatar_url")
      .in("id", actorIds);

    if (!profErr && profs) {
      for (const p of profs as any[]) {
        profilesMap[p.id] = {
          username: p.username ?? null,
          display_name: p.display_name ?? null,
          avatar_url: p.avatar_url ?? null,
        };
      }
    }
  }

  const postIds = Array.from(
    new Set(rows.map((n) => n.post_id).filter((x: string | null) => !!x))
  ) as string[];

  const postMeta = new Map<string, { thumb: string | null; subline: string | null }>();
  if (postIds.length > 0) {
    const { data: posts, error: pe } = await supabase
      .from("posts")
      .select("id,image_path,caption,track_title,track_artist")
      .in("id", postIds);
    if (!pe && posts) {
      for (const row of posts as any[]) {
        const thumb = await signPostThumb(row.image_path);
        let subline: string | null = null;
        if (row.track_title) {
          subline = `${row.track_title}${row.track_artist ? ` – ${row.track_artist}` : ""}`.trim();
        } else if (row.caption && String(row.caption).trim()) {
          const c = String(row.caption).trim();
          subline = c.length > 56 ? `${c.slice(0, 54)}…` : c;
        }
        postMeta.set(row.id, { thumb, subline });
      }
    }
  }

  // 4) Map final + signed avatar
  const out: DbNotification[] = [];
  for (const n of rows) {
    const p = n.actor_id ? profilesMap[n.actor_id] : null;
    const avatar = await resolveAvatarUrl(p?.avatar_url);
    const pm = n.post_id ? postMeta.get(n.post_id) : undefined;

    out.push({
      id: n.id,
      user_id: n.user_id,
      type: n.type,
      post_id: n.post_id ?? null,
      actor_id: n.actor_id ?? null,
      read: !!n.read,
      created_at: n.created_at,

      actor_username: p?.username ?? null,
      actor_display_name: p?.display_name ?? null,
      actor_avatar_url: avatar ?? DEFAULT_AVATAR,
      post_thumb_url: pm?.thumb ?? null,
      post_subline: pm?.subline ?? null,
    });
  }

  return out;
}

export async function markNotificationRead(id: string) {
  const { data: auth } = await supabase.auth.getUser();
  const myId = auth.user?.id;
  if (!myId) throw new Error("Non connecté");

  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("id", id)
    .eq("user_id", myId);
  if (error) throw new Error(error.message);
}
