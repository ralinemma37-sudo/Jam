import { removeFeedSavedTrack } from "@/src/lib/feedSavedTracks";
import { supabase } from "@/src/lib/supabase";

export type LikedTrackRow = {
  track_id: string;
  track_title: string;
  track_artist: string;
  track_preview_url: string | null;
};

/**
 * « Titres likés » = morceaux enregistrés avec la note sur le feed (`user_feed_saved_tracks`),
 * pas les playlists (+).
 */
export async function fetchMyLikedTracksFromPostLikes(): Promise<LikedTrackRow[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return [];

  const { data: rows, error } = await supabase
    .from("user_feed_saved_tracks")
    .select("track_id, track_title, track_artist, track_preview_url, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  if (!rows?.length) return [];

  return (rows as {
    track_id: string;
    track_title?: string | null;
    track_artist?: string | null;
    track_preview_url?: string | null;
  }[]).map((r) => ({
    track_id: r.track_id,
    track_title: r.track_title ?? "Sans titre",
    track_artist: r.track_artist ?? "",
    track_preview_url: r.track_preview_url?.trim() || null,
  }));
}

/** Retire ce morceau des titres enregistrés via la note. */
export async function removeMyLikesForTrack(trackId: string): Promise<void> {
  await removeFeedSavedTrack(trackId);
}
