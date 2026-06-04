import { supabase } from "@/src/lib/supabase";
import { normalizeHttpPreviewUrl } from "@/src/lib/trackPreviewUrl";

/**
 * Récupère uniquement l’extrait **officiel Spotify** pour un `track_id` (pas de fallback iTunes).
 * Garantit la correspondance titre ↔ extrait quand Spotify expose encore `preview_url`.
 */
export async function fetchSpotifyTrackPreviewFromEdge(
  trackId: string,
  signal?: AbortSignal
): Promise<string | null> {
  const id = trackId?.trim();
  if (!id) return null;
  const qs = new URLSearchParams({ track_id: id, market: "FR" }).toString();
  try {
    const { data, error } = await supabase.functions.invoke(`spotify-search?${qs}`, {
      method: "GET",
      signal,
    });
    if (error) return null;
    const raw = (data as { preview_url?: string | null } | null)?.preview_url;
    return normalizeHttpPreviewUrl(raw ?? null);
  } catch {
    return null;
  }
}
