import type { AudioSnippetSelection } from "@/src/lib/audioSnippet/types";
import { normalizeHttpPreviewUrl } from "@/src/lib/trackPreviewUrl";

export type TrackPreviewSelectionPayload = {
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  trackPreviewUrl: string | null;
  trackCoverUrl: string | null;
  audioSnippet?: AudioSnippetSelection | null;
};

/** Garde-fou : évite de réutiliser une sélection très ancienne après navigation atypique. */
const BRIDGE_TTL_MS = 5 * 60_000;

let pending: (TrackPreviewSelectionPayload & { atMs: number }) | null = null;

function copySnippet(snippet: AudioSnippetSelection | null | undefined): AudioSnippetSelection | null {
  if (!snippet?.trackId || !snippet.previewUrl) return null;
  return { ...snippet };
}

/**
 * À appeler juste avant `router.replace` / navigation vers l’écran capture :
 * les URLs d’aperçu Spotify contiennent souvent `&` et peuvent être tronquées / perdues
 * dans les paramètres de route — ce tampon garantit le mapping `trackId` → `previewUrl`.
 */
export function setTrackPreviewSelectionBridge(payload: TrackPreviewSelectionPayload): void {
  const trackId = payload.trackId?.trim() ?? "";
  if (!trackId) {
    pending = null;
    return;
  }
  pending = {
    trackId,
    trackTitle: payload.trackTitle?.trim() ?? "",
    trackArtist: payload.trackArtist?.trim() ?? "",
    trackPreviewUrl: payload.trackPreviewUrl?.trim() ? payload.trackPreviewUrl.trim() : null,
    trackCoverUrl: payload.trackCoverUrl?.trim() ? payload.trackCoverUrl.trim() : null,
    audioSnippet: copySnippet(payload.audioSnippet),
    atMs: Date.now(),
  };
}

export function peekTrackAudioSnippetBridge(trackId: string | null | undefined): AudioSnippetSelection | null {
  if (!trackId?.trim() || !pending) return null;
  if (pending.trackId !== trackId.trim()) return null;
  if (Date.now() - pending.atMs > BRIDGE_TTL_MS) {
    pending = null;
    return null;
  }
  return pending.audioSnippet ?? null;
}

/** URL d’aperçu pour ce `trackId` si la sélection récente correspond (ne vide pas le tampon). */
export function peekTrackPreviewSelectionBridge(trackId: string | null | undefined): string | null {
  if (!trackId?.trim() || !pending) return null;
  if (pending.trackId !== trackId.trim()) return null;
  if (Date.now() - pending.atMs > BRIDGE_TTL_MS) {
    pending = null;
    return null;
  }
  return normalizeHttpPreviewUrl(pending.trackPreviewUrl);
}

/** Couverture : si les params n’ont pas `trackCoverUrl` complet, récupère celui posé avec la sélection. */
export function peekTrackCoverSelectionBridge(trackId: string | null | undefined): string | null {
  if (!trackId?.trim() || !pending) return null;
  if (pending.trackId !== trackId.trim()) return null;
  if (Date.now() - pending.atMs > BRIDGE_TTL_MS) return null;
  const c = pending.trackCoverUrl?.trim();
  return c && c.length > 0 ? c : null;
}

export function clearTrackPreviewSelectionBridge(): void {
  pending = null;
}
