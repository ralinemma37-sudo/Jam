/** Marqueur discret en fin de message DM pour ouvrir la playlist dans Jam. */
export const PLAYLIST_SHARE_TAG_RE = /\[\[jam:playlist\|([^|]+)\|([^|]+)\|(\d+)\]\]/;

export type ParsedPlaylistShare = {
  playlistId: string;
  ownerId: string;
  trackCount: number;
};

export function buildPlaylistShareDmMessage(
  name: string,
  ownerHandle: string,
  trackCount: number,
  playlistId: string,
  ownerId: string
): string {
  return [
    `🎵 Playlist « ${name} »`,
    `${trackCount} titre${trackCount === 1 ? "" : "s"} · ${ownerHandle}`,
    `[[jam:playlist|${playlistId}|${ownerId}|${trackCount}]]`,
  ].join("\n");
}

export function parsePlaylistShare(content: string): ParsedPlaylistShare | null {
  const m = content.match(PLAYLIST_SHARE_TAG_RE);
  if (!m) return null;
  const trackCount = parseInt(m[3] ?? "0", 10);
  return {
    playlistId: m[1] ?? "",
    ownerId: m[2] ?? "",
    trackCount: Number.isFinite(trackCount) ? trackCount : 0,
  };
}

/** Texte visible dans la bulle (sans la balise machine). */
export function playlistShareDisplayText(content: string): string {
  return content.replace(PLAYLIST_SHARE_TAG_RE, "").trim();
}
