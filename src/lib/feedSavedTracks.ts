import { supabase } from "@/src/lib/supabase";

/** Titres enregistrés via la note sur le feed uniquement (pas les playlists). */

export async function fetchMyFeedSavedTrackIds(): Promise<Set<string>> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return new Set();

  const { data, error } = await supabase
    .from("user_feed_saved_tracks")
    .select("track_id")
    .eq("user_id", user.id);

  if (error) return new Set();
  return new Set(
    (data ?? [])
      .map((r: { track_id?: string }) => r.track_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
  );
}

export async function addFeedSavedTrack(params: {
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  trackPreviewUrl?: string | null;
}) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const preview =
    typeof params.trackPreviewUrl === "string" && params.trackPreviewUrl.trim().length > 0
      ? params.trackPreviewUrl.trim()
      : null;

  const row = {
    user_id: user.id,
    track_id: params.trackId,
    track_title: params.trackTitle,
    track_artist: params.trackArtist,
    track_preview_url: preview,
  };

  const { error } = await supabase.from("user_feed_saved_tracks").insert(row);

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

    const { error: upErr } = await supabase
      .from("user_feed_saved_tracks")
      .update(patch)
      .eq("user_id", user.id)
      .eq("track_id", params.trackId);

    if (upErr) throw new Error(upErr.message);
    return;
  }

  throw new Error(error.message);
}

export async function removeFeedSavedTrack(trackId: string) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error } = await supabase
    .from("user_feed_saved_tracks")
    .delete()
    .eq("user_id", user.id)
    .eq("track_id", trackId);

  if (error) throw new Error(error.message);
}
