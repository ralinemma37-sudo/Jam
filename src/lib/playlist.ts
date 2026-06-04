import { supabase } from "@/src/lib/supabase";

export type UserPlaylist = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  sort_order?: number;
};

export type PlaylistItem = {
  id: string;
  user_id: string;
  playlist_id: string | null;
  track_id: string;
  track_title: string;
  track_artist: string;
  track_preview_url?: string | null;
  track_cover_url?: string | null;
  created_at: string;
  sort_order?: number;
};

const PLAYLIST_SELECT = "id,user_id,name,created_at,sort_order";
const PLAYLIST_SELECT_LEGACY = "id,user_id,name,created_at";

const PLAYLIST_ITEM_SELECT =
  "id,user_id,playlist_id,track_id,track_title,track_artist,track_preview_url,track_cover_url,created_at,sort_order";

const PLAYLIST_ITEM_SELECT_LEGACY =
  "id,user_id,playlist_id,track_id,track_title,track_artist,track_preview_url,created_at";

const PRINCIPAL = "Principal";

/** null = inconnu, true/false après la 1re requête playlist_items. */
let playlistCoverColumnAvailable: boolean | null = null;
let playlistSortColumnAvailable: boolean | null = null;

function isMissingCoverColumnError(error: { message?: string } | null): boolean {
  const msg = String(error?.message ?? "").toLowerCase();
  return msg.includes("track_cover_url") && (msg.includes("does not exist") || msg.includes("could not find"));
}

function isMissingSortColumnError(error: { message?: string } | null): boolean {
  const msg = String(error?.message ?? "").toLowerCase();
  return msg.includes("sort_order") && (msg.includes("does not exist") || msg.includes("could not find"));
}

async function nextPlaylistSortOrder(userId: string): Promise<number> {
  if (playlistSortColumnAvailable === false) return 0;
  const { data, error } = await supabase
    .from("user_playlists")
    .select("sort_order")
    .eq("user_id", userId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error && isMissingSortColumnError(error)) {
    playlistSortColumnAvailable = false;
    return 0;
  }
  if (!error) playlistSortColumnAvailable = true;
  const n = (data as { sort_order?: number } | null)?.sort_order;
  return typeof n === "number" && Number.isFinite(n) ? n + 1 : 0;
}

async function nextPlaylistItemSortOrder(userId: string, playlistId: string): Promise<number> {
  if (playlistSortColumnAvailable === false) return 0;
  const { data, error } = await supabase
    .from("playlist_items")
    .select("sort_order")
    .eq("user_id", userId)
    .eq("playlist_id", playlistId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error && isMissingSortColumnError(error)) {
    playlistSortColumnAvailable = false;
    return 0;
  }
  if (!error) playlistSortColumnAvailable = true;
  const n = (data as { sort_order?: number } | null)?.sort_order;
  return typeof n === "number" && Number.isFinite(n) ? n + 1 : 0;
}

async function queryMyPlaylists(userId: string): Promise<UserPlaylist[]> {
  const preferSort = playlistSortColumnAvailable !== false;
  let result = await supabase
    .from("user_playlists")
    .select(preferSort ? PLAYLIST_SELECT : PLAYLIST_SELECT_LEGACY)
    .eq("user_id", userId)
    .order(preferSort ? "sort_order" : "created_at", { ascending: true });

  if (result.error && isMissingSortColumnError(result.error)) {
    playlistSortColumnAvailable = false;
    result = await supabase
      .from("user_playlists")
      .select(PLAYLIST_SELECT_LEGACY)
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
  } else if (!result.error && preferSort) {
    playlistSortColumnAvailable = true;
  }

  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as UserPlaylist[];
}

async function queryPlaylistItems(
  ownerUserId: string,
  playlistId: string
): Promise<PlaylistItem[]> {
  const runSelect = (columns: string, orderCol: string) =>
    supabase
      .from("playlist_items")
      .select(columns)
      .eq("user_id", ownerUserId)
      .eq("playlist_id", playlistId)
      .order(orderCol, { ascending: true });

  let columns = PLAYLIST_ITEM_SELECT;
  let orderCol = "sort_order";
  let result = await runSelect(columns, orderCol);

  if (result.error && isMissingSortColumnError(result.error)) {
    playlistSortColumnAvailable = false;
    orderCol = "created_at";
    columns = playlistCoverColumnAvailable === false ? PLAYLIST_ITEM_SELECT_LEGACY : PLAYLIST_ITEM_SELECT.replace(",sort_order", "");
    result = await runSelect(columns, orderCol);
  } else if (!result.error) {
    playlistSortColumnAvailable = true;
  }

  if (result.error && isMissingCoverColumnError(result.error)) {
    playlistCoverColumnAvailable = false;
    columns = PLAYLIST_ITEM_SELECT_LEGACY;
    result = await runSelect(columns, orderCol);
  } else if (!result.error) {
    playlistCoverColumnAvailable = true;
  }

  if (result.error) throw new Error(result.error.message);
  return enrichPlaylistItemsWithCovers((result.data ?? []) as PlaylistItem[]);
}

export async function fetchMyPlaylists(): Promise<UserPlaylist[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  return queryMyPlaylists(user.id);
}

export async function fetchPlaylistsForUser(userId: string): Promise<UserPlaylist[]> {
  return queryMyPlaylists(userId);
}

/** Persiste l’ordre des playlists (index 0 = en haut de la liste). */
export async function reorderMyPlaylists(orderedPlaylistIds: string[]): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");
  if (orderedPlaylistIds.length === 0) return;

  if (playlistSortColumnAvailable === false) return;

  const results = await Promise.all(
    orderedPlaylistIds.map((id, index) =>
      supabase
        .from("user_playlists")
        .update({ sort_order: index })
        .eq("id", id)
        .eq("user_id", user.id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    if (isMissingSortColumnError(failed.error)) {
      playlistSortColumnAvailable = false;
      return;
    }
    throw new Error(failed.error.message);
  }
}

/** Persiste l’ordre des titres dans une playlist (index 0 = en haut). */
export async function reorderMyPlaylistItems(
  playlistId: string,
  orderedItemIds: string[]
): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");
  if (orderedItemIds.length === 0) return;

  if (playlistSortColumnAvailable === false) return;

  const results = await Promise.all(
    orderedItemIds.map((id, index) =>
      supabase
        .from("playlist_items")
        .update({ sort_order: index })
        .eq("id", id)
        .eq("user_id", user.id)
        .eq("playlist_id", playlistId)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    if (isMissingSortColumnError(failed.error)) {
      playlistSortColumnAvailable = false;
      return;
    }
    throw new Error(failed.error.message);
  }
}

/** Crée une playlist (nom unique par utilisateur). */
export async function renameMyPlaylist(playlistId: string, name: string): Promise<UserPlaylist> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Nom vide");

  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { data, error } = await supabase
    .from("user_playlists")
    .update({ name: trimmed })
    .eq("id", playlistId)
    .eq("user_id", user.id)
    .select("id,user_id,name,created_at")
    .single();

  if (error) throw new Error(error.message);
  return data as UserPlaylist;
}

export async function deleteMyPlaylist(playlistId: string): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error } = await supabase
    .from("user_playlists")
    .delete()
    .eq("id", playlistId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
}

export async function createMyPlaylist(name: string): Promise<UserPlaylist> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Nom vide");

  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const sortOrder = await nextPlaylistSortOrder(user.id);
  const row: Record<string, unknown> = { user_id: user.id, name: trimmed };
  if (playlistSortColumnAvailable !== false) row.sort_order = sortOrder;

  let { data, error } = await supabase
    .from("user_playlists")
    .insert(row)
    .select(playlistSortColumnAvailable !== false ? PLAYLIST_SELECT : PLAYLIST_SELECT_LEGACY)
    .single();

  if (error && isMissingSortColumnError(error)) {
    playlistSortColumnAvailable = false;
    ({ data, error } = await supabase
      .from("user_playlists")
      .insert({ user_id: user.id, name: trimmed })
      .select(PLAYLIST_SELECT_LEGACY)
      .single());
  }

  if (error) throw new Error(error.message);
  return data as UserPlaylist;
}

export async function fetchPlaylistItems(playlistId: string): Promise<PlaylistItem[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  return queryPlaylistItems(user.id, playlistId);
}

export async function fetchPlaylistItemsForUser(
  ownerUserId: string,
  playlistId: string
): Promise<PlaylistItem[]> {
  return queryPlaylistItems(ownerUserId, playlistId);
}

/** Pochettes depuis les posts Jam quand `track_cover_url` est absent sur la ligne playlist. */
export async function fetchCoverUrlsForTrackIds(
  trackIds: string[]
): Promise<Record<string, string>> {
  const ids = [...new Set(trackIds.filter((id) => id.length > 0))];
  if (ids.length === 0) return {};

  const { data, error } = await supabase
    .from("posts")
    .select("track_id, track_cover_url, created_at")
    .in("track_id", ids)
    .not("track_cover_url", "is", null)
    .order("created_at", { ascending: false });

  if (error) return {};

  const out: Record<string, string> = {};
  for (const row of data ?? []) {
    const r = row as { track_id?: string; track_cover_url?: string | null };
    const tid = r.track_id;
    const cover = r.track_cover_url?.trim();
    if (tid && cover && !out[tid]) out[tid] = cover;
  }
  return out;
}

export async function enrichPlaylistItemsWithCovers(items: PlaylistItem[]): Promise<PlaylistItem[]> {
  const missing = items
    .filter((i) => !i.track_cover_url?.trim())
    .map((i) => i.track_id);
  if (missing.length === 0) return items;

  const fromPosts = await fetchCoverUrlsForTrackIds(missing);
  return items.map((i) => ({
    ...i,
    track_cover_url: i.track_cover_url?.trim() || fromPosts[i.track_id] || null,
  }));
}

/** Jusqu’à 4 pochettes pour la cover mosaïque d’une playlist. */
export async function fetchPlaylistCoverUrls(
  ownerUserId: string,
  playlistId: string
): Promise<string[]> {
  const preferCover = playlistCoverColumnAvailable !== false;
  let result = await supabase
    .from("playlist_items")
    .select(preferCover ? "track_id, track_cover_url, created_at" : "track_id, created_at")
    .eq("user_id", ownerUserId)
    .eq("playlist_id", playlistId)
    .order(playlistSortColumnAvailable !== false ? "sort_order" : "created_at", { ascending: true })
    .limit(12);

  if (result.error && isMissingCoverColumnError(result.error)) {
    playlistCoverColumnAvailable = false;
    result = await supabase
      .from("playlist_items")
      .select("track_id, created_at")
      .eq("user_id", ownerUserId)
      .eq("playlist_id", playlistId)
      .order(playlistSortColumnAvailable !== false ? "sort_order" : "created_at", { ascending: true })
      .limit(12);
  } else if (!result.error && preferCover) {
    playlistCoverColumnAvailable = true;
  }

  if (result.error) return [];

  const rows = (result.data ?? []) as { track_id?: string; track_cover_url?: string | null }[];
  const urls: string[] = [];
  const needIds: string[] = [];

  for (const r of rows) {
    const c = r.track_cover_url?.trim();
    if (c) urls.push(c);
    else if (r.track_id) needIds.push(r.track_id);
    if (urls.length >= 4) return urls.slice(0, 4);
  }

  if (needIds.length > 0) {
    const fromPosts = await fetchCoverUrlsForTrackIds(needIds);
    for (const tid of needIds) {
      const c = fromPosts[tid];
      if (c) urls.push(c);
      if (urls.length >= 4) break;
    }
  }

  return urls.slice(0, 4);
}

/** Première pochette dispo par playlist (liste profil). */
export async function fetchPlaylistHeroCoversForOwner(
  ownerUserId: string,
  playlistIds: string[]
): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = Object.fromEntries(playlistIds.map((id) => [id, null]));
  if (playlistIds.length === 0) return out;

  await Promise.all(
    playlistIds.map(async (pid) => {
      const urls = await fetchPlaylistCoverUrls(ownerUserId, pid);
      out[pid] = urls[0] ?? null;
    })
  );
  return out;
}

/** Tous les track_id présents dans au moins une de tes playlists (feed, note). */
export async function fetchMyPlaylistTrackIds(): Promise<Set<string>> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return new Set();

  const { data, error } = await supabase
    .from("playlist_items")
    .select("track_id")
    .eq("user_id", user.id);

  if (error) return new Set();
  return new Set(
    (data ?? [])
      .map((r: { track_id?: string }) => r.track_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
  );
}

/** @deprecated Utiliser fetchPlaylistItems + fetchMyPlaylists. */
export async function fetchMyPlaylist(): Promise<PlaylistItem[]> {
  const lists = await fetchMyPlaylists();
  const principal = lists.find((l) => l.name === PRINCIPAL) ?? lists[0];
  if (!principal) return [];
  return fetchPlaylistItems(principal.id);
}

export async function addToMyPlaylist(params: {
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  playlistId: string;
  trackPreviewUrl?: string | null;
  trackCoverUrl?: string | null;
}) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const preview =
    typeof params.trackPreviewUrl === "string" && params.trackPreviewUrl.trim().length > 0
      ? params.trackPreviewUrl.trim()
      : null;
  const cover =
    typeof params.trackCoverUrl === "string" && params.trackCoverUrl.trim().length > 0
      ? params.trackCoverUrl.trim()
      : null;

  const sortOrder = await nextPlaylistItemSortOrder(user.id, params.playlistId);

  const baseRow: Record<string, unknown> = {
    user_id: user.id,
    playlist_id: params.playlistId,
    track_id: params.trackId,
    track_title: params.trackTitle,
    track_artist: params.trackArtist,
    track_preview_url: preview,
  };
  if (playlistSortColumnAvailable !== false) baseRow.sort_order = sortOrder;

  const rowWithCover =
    cover && playlistCoverColumnAvailable !== false
      ? { ...baseRow, track_cover_url: cover }
      : baseRow;

  let { error } = await supabase.from("playlist_items").insert(rowWithCover);

  if (error && isMissingCoverColumnError(error)) {
    playlistCoverColumnAvailable = false;
    ({ error } = await supabase.from("playlist_items").insert(baseRow));
  } else if (!error && cover) {
    playlistCoverColumnAvailable = true;
  }

  if (!error) return;

  const msg = String(error.message ?? "").toLowerCase();
  const dup =
    String((error as { code?: string }).code) === "23505" ||
    msg.includes("duplicate") ||
    msg.includes("unique");

  if (dup) {
    const patch: Record<string, unknown> = {
      track_title: params.trackTitle,
      track_artist: params.trackArtist,
    };
    if (preview) patch.track_preview_url = preview;

    let { error: upErr } = await supabase
      .from("playlist_items")
      .update(
        cover && playlistCoverColumnAvailable !== false
          ? { ...patch, track_cover_url: cover }
          : patch
      )
      .eq("user_id", user.id)
      .eq("playlist_id", params.playlistId)
      .eq("track_id", params.trackId);

    if (upErr && isMissingCoverColumnError(upErr)) {
      playlistCoverColumnAvailable = false;
      ({ error: upErr } = await supabase
        .from("playlist_items")
        .update(patch)
        .eq("user_id", user.id)
        .eq("playlist_id", params.playlistId)
        .eq("track_id", params.trackId));
    }

    if (upErr) throw new Error(upErr.message);
    return;
  }

  throw new Error(error.message);
}

export async function fetchPlaylistForUser(userId: string): Promise<PlaylistItem[]> {
  const { data: lists, error: e1 } = await supabase
    .from("user_playlists")
    .select("id")
    .eq("user_id", userId)
    .eq("name", PRINCIPAL)
    .limit(1);

  if (e1) throw new Error(e1.message);
  const pid = (lists?.[0] as { id?: string } | undefined)?.id;
  if (!pid) {
    const { data: anyList } = await supabase
      .from("user_playlists")
      .select("id")
      .eq("user_id", userId)
      .limit(1);
    const anyId = (anyList?.[0] as { id?: string } | undefined)?.id;
    if (!anyId) return [];
    return fetchPlaylistItemsForUser(userId, anyId);
  }
  return fetchPlaylistItemsForUser(userId, pid);
}

export async function removeFromMyPlaylist(itemId: string) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error } = await supabase
    .from("playlist_items")
    .delete()
    .eq("id", itemId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
}

export async function removeTrackFromMyPlaylistByTrackId(trackId: string) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error } = await supabase
    .from("playlist_items")
    .delete()
    .eq("user_id", user.id)
    .eq("track_id", trackId);

  if (error) throw new Error(error.message);
}

/** Playlist de l’utilisateur connecté. */
export async function fetchMyPlaylistById(playlistId: string): Promise<UserPlaylist | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;
  const { data, error } = await supabase
    .from("user_playlists")
    .select("id,user_id,name,created_at")
    .eq("id", playlistId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !data) return null;
  return data as UserPlaylist;
}

/** Playlist publique (profil d’un autre utilisateur). */
export async function fetchPlaylistForUserById(
  ownerUserId: string,
  playlistId: string
): Promise<UserPlaylist | null> {
  const { data, error } = await supabase
    .from("user_playlists")
    .select("id,user_id,name,created_at")
    .eq("id", playlistId)
    .eq("user_id", ownerUserId)
    .maybeSingle();
  if (error || !data) return null;
  return data as UserPlaylist;
}

/** Nombre de titres par playlist (même propriétaire `ownerUserId`). */
export async function fetchPlaylistItemCountsForOwner(
  ownerUserId: string,
  playlistIds: string[]
): Promise<Record<string, number>> {
  if (playlistIds.length === 0) return {};
  const out: Record<string, number> = Object.fromEntries(playlistIds.map((id) => [id, 0]));
  await Promise.all(
    playlistIds.map(async (id) => {
      const { count, error } = await supabase
        .from("playlist_items")
        .select("id", { count: "exact", head: true })
        .eq("playlist_id", id)
        .eq("user_id", ownerUserId);
      if (!error && count != null) out[id] = count;
    })
  );
  return out;
}

export async function fetchPlaylistItemCountsMine(playlistIds: string[]): Promise<Record<string, number>> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) return {};
  return fetchPlaylistItemCountsForOwner(uid, playlistIds);
}
