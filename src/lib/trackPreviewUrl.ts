/**
 * Normalise / valide une URL d’extrait audio (Spotify, iTunes, etc.).
 * Rejette les chaînes vides et les schémas non http(s) pour éviter les faux positifs.
 */
export function normalizeHttpPreviewUrl(raw: string | string[] | null | undefined): string | null {
  if (raw == null) return null;
  const s = (Array.isArray(raw) ? String(raw[0] ?? "") : String(raw)).trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (!lower.startsWith("https://") && !lower.startsWith("http://")) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Résolution « aperçu jouable » : URL valide + schéma réseau (pas file://). */
export function hasPlayableHttpPreview(raw: string | string[] | null | undefined): boolean {
  return normalizeHttpPreviewUrl(raw) != null;
}

let devSelfCheckDone = false;

/** Assertions légères en dev (une fois) — pas de runner de tests dans le projet. */
export function runTrackPreviewUrlDevSelfCheckOnce(): void {
  if (!__DEV__ || devSelfCheckDone) return;
  devSelfCheckDone = true;
  const fail = (msg: string) => console.warn("[trackPreviewUrl self-check]", msg);
  if (normalizeHttpPreviewUrl("") !== null) fail("empty string should be null");
  if (normalizeHttpPreviewUrl("   ") !== null) fail("spaces should be null");
  if (normalizeHttpPreviewUrl("ftp://x") !== null) fail("ftp should be null");
  if (normalizeHttpPreviewUrl("file:///tmp/x.mp3") !== null) fail("file should be null");
  const ok = "https://example.com/a&b=c";
  if (normalizeHttpPreviewUrl(ok) !== ok) fail("ampersand URL should round-trip");
  const twoSimilar =
    normalizeHttpPreviewUrl("https://a/preview?id=1") !== normalizeHttpPreviewUrl("https://a/preview?id=2");
  if (!twoSimilar) fail("distinct URLs should not collapse");
}
