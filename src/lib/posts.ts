import type { MediaType, PostKind } from "@/src/lib/jam/constants";
import { MEDIA_TYPE_VIDEO, POST_KIND_JAM, POST_KIND_TOD } from "@/src/lib/jam/constants";
import { DEFAULT_JAM_AVATAR } from "@/src/lib/jamCardData";
import { supabase } from "@/src/lib/supabase";

export type MyTodaysJamRow = {
  id: string;
  image_path: string | null;
  image_url: string | null;
  caption: string | null;
  track_title: string | null;
  track_artist: string | null;
  created_at: string | null;
  post_kind?: string | null;
  media_type?: string | null;
};

function localDayStartEndIso(): { startIso: string; endIso: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

/** Au moins un post aujourd’hui (TOD ou Jam). */
export async function hasMyJamPostedToday(): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return false;

  const { startIso, endIso } = localDayStartEndIso();

  const { count, error } = await supabase
    .from("posts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", startIso)
    .lt("created_at", endIso);

  if (error) {
    console.warn("[hasMyJamPostedToday]", error.message);
    return false;
  }
  return (count ?? 0) > 0;
}

/** Réponse TOD du jour calendaire local (débloque le fil). */
export async function hasMyTodCompletedToday(): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return false;

  const { startIso, endIso } = localDayStartEndIso();

  const { count, error } = await supabase
    .from("posts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("post_kind", POST_KIND_TOD)
    .gte("created_at", startIso)
    .lt("created_at", endIso);

  if (error) {
    console.warn("[hasMyTodCompletedToday]", error.message);
    return false;
  }
  return (count ?? 0) > 0;
}

async function signPostImage(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data: signed, error: signErr } = await supabase.storage.from("posts").createSignedUrl(path, 60 * 60);
  if (signErr) return null;
  return signed?.signedUrl ?? null;
}

/** Dernier post du jour (tout type), pour aperçu profil. */
export async function fetchMyTodaysJamPost(): Promise<MyTodaysJamRow | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;

  const { startIso, endIso } = localDayStartEndIso();

  const { data, error } = await supabase
    .from("posts")
    .select("id,image_path,caption,track_title,track_artist,created_at,post_kind,media_type")
    .eq("user_id", user.id)
    .gte("created_at", startIso)
    .lt("created_at", endIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const row = data as {
    id?: string;
    image_path?: string | null;
    caption?: string | null;
    track_title?: string | null;
    track_artist?: string | null;
    created_at?: string | null;
    post_kind?: string | null;
    media_type?: string | null;
  } | null;
  if (!row?.id) return null;

  const image_url = await signPostImage(row.image_path);

  return {
    id: row.id,
    image_path: row.image_path ?? null,
    image_url,
    caption: row.caption ?? null,
    track_title: row.track_title ?? null,
    track_artist: row.track_artist ?? null,
    created_at: row.created_at ?? null,
    post_kind: row.post_kind ?? null,
    media_type: row.media_type ?? null,
  };
}

/** TOD du jour calendaire local pour un utilisateur (lecture publique des posts actifs). */
export async function fetchUserTodPostToday(userId: string): Promise<MyTodaysJamRow | null> {
  if (!userId) return null;

  const { startIso, endIso } = localDayStartEndIso();

  const { data, error } = await supabase
    .from("posts")
    .select("id,image_path,caption,track_title,track_artist,created_at,post_kind,media_type")
    .eq("user_id", userId)
    .eq("post_kind", POST_KIND_TOD)
    .gte("created_at", startIso)
    .lt("created_at", endIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn("[fetchUserTodPostToday]", error.message);
    return null;
  }

  const row = data as {
    id?: string;
    image_path?: string | null;
    caption?: string | null;
    track_title?: string | null;
    track_artist?: string | null;
    created_at?: string | null;
    post_kind?: string | null;
    media_type?: string | null;
  } | null;
  if (!row?.id) return null;

  const image_url = await signPostImage(row.image_path);

  return {
    id: row.id,
    image_path: row.image_path ?? null,
    image_url,
    caption: row.caption ?? null,
    track_title: row.track_title ?? null,
    track_artist: row.track_artist ?? null,
    created_at: row.created_at ?? null,
    post_kind: row.post_kind ?? null,
    media_type: row.media_type ?? null,
  };
}

/** IDs des utilisateurs ayant publié un TOD aujourd’hui (parmi la liste fournie). */
export async function fetchUserIdsWithTodToday(userIds: string[]): Promise<Set<string>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return new Set();

  const { startIso, endIso } = localDayStartEndIso();

  const { data, error } = await supabase
    .from("posts")
    .select("user_id")
    .in("user_id", unique)
    .eq("post_kind", POST_KIND_TOD)
    .gte("created_at", startIso)
    .lt("created_at", endIso);

  if (error) {
    console.warn("[fetchUserIdsWithTodToday]", error.message);
    return new Set();
  }

  const out = new Set<string>();
  for (const row of data ?? []) {
    const uid = (row as { user_id?: string }).user_id;
    if (uid) out.add(uid);
  }
  return out;
}

/** Dernier TOD publié aujourd’hui (si présent). */
export async function fetchMyTodaysTodPost(): Promise<MyTodaysJamRow | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;

  const { startIso, endIso } = localDayStartEndIso();

  const { data, error } = await supabase
    .from("posts")
    .select("id,image_path,caption,track_title,track_artist,created_at,post_kind,media_type")
    .eq("user_id", user.id)
    .eq("post_kind", POST_KIND_TOD)
    .gte("created_at", startIso)
    .lt("created_at", endIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn("[fetchMyTodaysTodPost]", error.message);
    return null;
  }
  const row = data as {
    id?: string;
    image_path?: string | null;
    caption?: string | null;
    track_title?: string | null;
    track_artist?: string | null;
    created_at?: string | null;
    post_kind?: string | null;
    media_type?: string | null;
  } | null;
  if (!row?.id) return null;

  const image_url = await signPostImage(row.image_path);

  return {
    id: row.id,
    image_path: row.image_path ?? null,
    image_url,
    caption: row.caption ?? null,
    track_title: row.track_title ?? null,
    track_artist: row.track_artist ?? null,
    created_at: row.created_at ?? null,
    post_kind: row.post_kind ?? null,
    media_type: row.media_type ?? null,
  };
}

/** Dernier Jam (hors TOD) publié aujourd’hui. */
export async function fetchMyTodaysClassicJamPost(): Promise<MyTodaysJamRow | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;

  const { startIso, endIso } = localDayStartEndIso();

  const { data, error } = await supabase
    .from("posts")
    .select("id,image_path,caption,track_title,track_artist,created_at,post_kind,media_type")
    .eq("user_id", user.id)
    .eq("post_kind", POST_KIND_JAM)
    .gte("created_at", startIso)
    .lt("created_at", endIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn("[fetchMyTodaysClassicJamPost]", error.message);
    return null;
  }
  const row = data as {
    id?: string;
    image_path?: string | null;
    caption?: string | null;
    track_title?: string | null;
    track_artist?: string | null;
    created_at?: string | null;
    post_kind?: string | null;
    media_type?: string | null;
  } | null;
  if (!row?.id) return null;

  const image_url = await signPostImage(row.image_path);

  return {
    id: row.id,
    image_path: row.image_path ?? null,
    image_url,
    caption: row.caption ?? null,
    track_title: row.track_title ?? null,
    track_artist: row.track_artist ?? null,
    created_at: row.created_at ?? null,
    post_kind: row.post_kind ?? null,
    media_type: row.media_type ?? null,
  };
}

export async function createPost(input: {
  userId: string;
  imagePath: string;
  caption: string | null;
  expiresAt: string;

  trackId: string | null;
  trackTitle: string | null;
  trackArtist: string | null;

  trackPreviewUrl: string | null;
  trackCoverUrl: string | null;

  postKind: PostKind;
  mediaType: MediaType;

  /** Métadonnées TOD (question du jour). */
  dailyPromptDate?: string | null;
  dailyPromptIndex?: number | null;

  /** Localisation affichée sur le dos de carte (optionnel). */
  cardLocationCity?: string | null;
  cardLocationRegion?: string | null;

  /** Création originale du créateur liée à la carte (optionnel). */
  creationId?: string | null;
}): Promise<{ id: string }> {
  const insert: Record<string, unknown> = {
    user_id: input.userId,
    image_path: input.imagePath,
    caption: input.caption,
    expires_at: input.expiresAt,

    track_id: input.trackId,
    track_title: input.trackTitle,
    track_artist: input.trackArtist,

    track_preview_url: input.trackPreviewUrl,
    track_cover_url: input.trackCoverUrl,

    post_kind: input.postKind,
    media_type: input.mediaType,
  };

  const city = input.cardLocationCity?.trim();
  const region = input.cardLocationRegion?.trim();
  if (city) insert.card_location_city = city;
  if (region) insert.card_location_region = region;

  const d = input.dailyPromptDate?.trim();
  const idx = input.dailyPromptIndex;
  if (input.postKind === POST_KIND_TOD && d && typeof idx === "number" && Number.isFinite(idx) && idx >= 0) {
    insert.daily_prompt_date = d;
    insert.daily_prompt_index = idx;
  }

  if (input.creationId?.trim()) {
    insert.creation_id = input.creationId.trim();
  }

  const missingCardLocation = (msg: string) =>
    msg.includes("card_location_city") || msg.includes("card_location_region");
  const missingCreationId = (msg: string) => msg.includes("creation_id");

  let { data, error } = await supabase.from("posts").insert(insert).select("id").single();

  if (error?.message && missingCardLocation(error.message)) {
    console.warn(
      "[createPost] Colonnes carte lieu absentes en base — exécute supabase/migrations/20260415_posts_card_location.sql (ou `supabase db push`). Publication sans lieu sur la carte."
    );
    delete insert.card_location_city;
    delete insert.card_location_region;
    const retry = await supabase.from("posts").insert(insert).select("id").single();
    data = retry.data;
    error = retry.error;
  }

  if (error?.message && missingCreationId(error.message)) {
    console.warn(
      "[createPost] Colonne creation_id absente — exécute supabase/migrations/20260421_creator_accounts.sql. Publication sans création liée."
    );
    delete insert.creation_id;
    const retry = await supabase.from("posts").insert(insert).select("id").single();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw error;
  const id = (data as { id?: string } | null)?.id;
  if (!id) throw new Error("Publication créée mais identifiant introuvable.");
  return { id };
}

/** Carte Jam/TOD visible sur la grille profil (éphémère tant que non expiré, ou conservée si enregistrée). */
export type ProfileGridPost = {
  id: string;
  user_id: string;
  image_path: string | null;
  image_url: string | null;
  caption: string | null;
  track_id: string | null;
  track_title: string | null;
  track_artist: string | null;
  track_preview_url: string | null;
  track_cover_url: string | null;
  card_location_city: string | null;
  card_location_region: string | null;
  creation_id: string | null;
  created_at: string | null;
  expires_at: string | null;
  post_kind: string | null;
  media_type: string | null;
};

/**
 * Mes posts Jam/TOD avec image : visibles sur le profil tant qu’ils ne sont pas expirés,
 * ou s’ils sont dans `saved_posts` (enregistrés) même après expiration.
 */
export async function fetchMyVisibleProfileJamPosts(): Promise<ProfileGridPost[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { data: savedRows, error: sErr } = await supabase
    .from("saved_posts")
    .select("post_id")
    .eq("user_id", user.id);
  if (sErr) throw new Error(sErr.message);
  const savedIds = new Set((savedRows ?? []).map((r: { post_id: string }) => r.post_id));

  const { data: rows, error } = await supabase
    .from("posts")
    .select(
      "id,user_id,image_path,caption,track_id,track_title,track_artist,track_preview_url,track_cover_url,card_location_city,card_location_region,creation_id,created_at,expires_at,post_kind,media_type"
    )
    .eq("user_id", user.id)
    .or(`post_kind.eq.${POST_KIND_JAM},post_kind.eq.${POST_KIND_TOD},post_kind.is.null`)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const now = Date.now();
  const raw = (rows ?? []) as Array<{
    id: string;
    user_id: string;
    image_path: string | null;
    caption: string | null;
    track_id: string | null;
    track_title: string | null;
    track_artist: string | null;
    track_preview_url: string | null;
    track_cover_url: string | null;
    card_location_city: string | null;
    card_location_region: string | null;
    creation_id: string | null;
    created_at: string | null;
    expires_at: string | null;
    post_kind: string | null;
    media_type: string | null;
  }>;

  const filtered = raw.filter((r) => {
    if (!r.image_path) return false;
    if (r.media_type === MEDIA_TYPE_VIDEO) return false;
    const kind = r.post_kind ?? POST_KIND_JAM;
    if (kind !== POST_KIND_JAM && kind !== POST_KIND_TOD) return false;
    if (savedIds.has(r.id)) return true;
    if (!r.expires_at) return true;
    return new Date(r.expires_at).getTime() > now;
  });

  const out: ProfileGridPost[] = [];
  for (const r of filtered) {
    const image_url = await signPostImage(r.image_path);
    out.push({
      id: r.id,
      user_id: r.user_id,
      image_path: r.image_path,
      image_url,
      caption: r.caption ?? null,
      track_id: r.track_id ?? null,
      track_title: r.track_title ?? null,
      track_artist: r.track_artist ?? null,
      track_preview_url: r.track_preview_url ?? null,
      track_cover_url: r.track_cover_url ?? null,
      card_location_city: r.card_location_city ?? null,
      card_location_region: r.card_location_region ?? null,
      creation_id: r.creation_id ?? null,
      created_at: r.created_at ?? null,
      expires_at: r.expires_at ?? null,
      post_kind: r.post_kind ?? null,
      media_type: r.media_type ?? null,
    });
  }
  return out;
}

async function signAvatarForFeed(raw: string | null | undefined): Promise<string> {
  if (!raw) return DEFAULT_JAM_AVATAR;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const { data, error } = await supabase.storage.from("avatars").createSignedUrl(raw, 60 * 60 * 24);
  if (error) return DEFAULT_JAM_AVATAR;
  return data?.signedUrl ?? DEFAULT_JAM_AVATAR;
}

/** Post Jam/TOD enrichi (fil vertical profil) : mêmes champs que la grille + auteur. */
export type JamProfileFeedPost = ProfileGridPost & {
  author_display_name: string | null;
  author_username: string | null;
  author_avatar_url: string;
  author_account_type?: string | null;
  author_creator_badge_level?: number;
};

/**
 * Mes cartes visibles sur le profil, format fil (image signée + auteur), même ordre que la grille.
 */
export async function fetchMyProfileJamFeedPosts(): Promise<JamProfileFeedPost[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { data: savedRows, error: sErr } = await supabase
    .from("saved_posts")
    .select("post_id")
    .eq("user_id", user.id);
  if (sErr) throw new Error(sErr.message);
  const savedIds = new Set((savedRows ?? []).map((r: { post_id: string }) => r.post_id));

  const { data: rows, error } = await supabase
    .from("posts")
    .select(
      "id,user_id,image_path,caption,track_id,track_title,track_artist,track_preview_url,track_cover_url,card_location_city,card_location_region,creation_id,created_at,expires_at,post_kind,media_type"
    )
    .eq("user_id", user.id)
    .or(`post_kind.eq.${POST_KIND_JAM},post_kind.eq.${POST_KIND_TOD},post_kind.is.null`)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const now = Date.now();
  const raw = (rows ?? []) as Array<{
    id: string;
    user_id: string;
    image_path: string | null;
    caption: string | null;
    track_id: string | null;
    track_title: string | null;
    track_artist: string | null;
    track_preview_url: string | null;
    track_cover_url: string | null;
    card_location_city: string | null;
    card_location_region: string | null;
    creation_id: string | null;
    created_at: string | null;
    expires_at: string | null;
    post_kind: string | null;
    media_type: string | null;
  }>;

  const filtered = raw.filter((r) => {
    if (!r.image_path) return false;
    if (r.media_type === MEDIA_TYPE_VIDEO) return false;
    const kind = r.post_kind ?? POST_KIND_JAM;
    if (kind !== POST_KIND_JAM && kind !== POST_KIND_TOD) return false;
    if (savedIds.has(r.id)) return true;
    if (!r.expires_at) return true;
    return new Date(r.expires_at).getTime() > now;
  });

  let pr: {
    display_name?: string | null;
    username?: string | null;
    avatar_url?: string | null;
    account_type?: string | null;
    creator_badge_level?: number | null;
  } | null = null;

  const profRes = await supabase
    .from("profiles")
    .select("display_name,username,avatar_url,account_type,creator_badge_level")
    .eq("id", user.id)
    .maybeSingle();

  if (profRes.error?.message?.includes("account_type")) {
    const fallback = await supabase
      .from("profiles")
      .select("display_name,username,avatar_url")
      .eq("id", user.id)
      .maybeSingle();
    if (!fallback.error) pr = fallback.data;
  } else if (!profRes.error) {
    pr = profRes.data;
  }
  const author_avatar_url = await signAvatarForFeed(pr?.avatar_url);
  const author_display_name = pr?.display_name?.trim() || null;
  const author_username = pr?.username?.trim() || null;

  const out: JamProfileFeedPost[] = [];
  for (const r of filtered) {
    const image_url = await signPostImage(r.image_path);
    out.push({
      id: r.id,
      user_id: r.user_id,
      image_path: r.image_path,
      image_url,
      caption: r.caption ?? null,
      track_id: r.track_id ?? null,
      track_title: r.track_title ?? null,
      track_artist: r.track_artist ?? null,
      track_preview_url: r.track_preview_url ?? null,
      track_cover_url: r.track_cover_url ?? null,
      card_location_city: r.card_location_city ?? null,
      card_location_region: r.card_location_region ?? null,
      creation_id: r.creation_id ?? null,
      created_at: r.created_at ?? null,
      expires_at: r.expires_at ?? null,
      post_kind: r.post_kind ?? null,
      media_type: r.media_type ?? null,
      author_display_name,
      author_username,
      author_avatar_url,
      author_account_type: pr?.account_type ?? null,
      author_creator_badge_level: pr?.creator_badge_level ?? 0,
    });
  }
  return out;
}
