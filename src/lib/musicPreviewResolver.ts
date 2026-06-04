/**
 * Résolution automatique d’extraits audio : Spotify en priorité, iTunes en fallback intelligent.
 * Aucune règle par artiste/titre — matching généralisé + cache + batch.
 */

import { normalizeHttpPreviewUrl } from "@/src/lib/trackPreviewUrl";

// ─── Types publics ─────────────────────────────────────────────────────────

export type PreviewSource = "spotify" | "itunes" | null;

export type ResolveTrackPreviewStatus = "found" | "not_found" | "ambiguous";

export type ResolveTrackPreviewInput = {
  spotifyId?: string;
  title: string;
  artist: string;
  album?: string;
  durationMs?: number | null;
  spotifyPreviewUrl?: string | null;
  spotifyExternalUrl?: string;
};

export type MatchedItunesTrack = {
  trackName: string;
  artistName: string;
  collectionName?: string;
  durationMs?: number;
};

export type ResolveTrackPreviewOutput = {
  status: ResolveTrackPreviewStatus;
  previewUrl: string | null;
  finalPreviewUrl: string | null;
  source: PreviewSource;
  /** Confiance normalisée 0–1 (≥0.85 found, 0.65–0.85 ambiguous). */
  confidence: number;
  matchedTrack?: MatchedItunesTrack;
  reason?: string;
  failedAttempts?: string[];
};

export type PreviewCacheRecord = {
  spotifyTrackId?: string;
  title: string;
  artist: string;
  normalizedKey: string;
  previewUrl: string | null;
  source: PreviewSource;
  confidence: number;
  status: ResolveTrackPreviewStatus;
  matchedTitle?: string;
  matchedArtist?: string;
  matchedAlbum?: string;
  resolvedAt: number;
  failedAttempts?: string[];
  reason?: string;
};

export type ItunesQueryPlan = {
  query: string;
  strategy: string;
};

export type SelectedSnippet = {
  previewUrl: string;
  source: Exclude<PreviewSource, null>;
  startTime: number;
  endTime: number;
  trackId: string;
};

export function createDefaultSnippet(
  previewUrl: string,
  source: Exclude<PreviewSource, null>,
  trackId: string,
  durationSec = 30
): SelectedSnippet {
  return {
    previewUrl,
    source,
    startTime: 0,
    endTime: Math.max(0, durationSec),
    trackId,
  };
}

// ─── Seuils de confiance ───────────────────────────────────────────────────

export const CONFIDENCE_FOUND = 0.85;
export const CONFIDENCE_AMBIGUOUS_MIN = 0.65;
const RAW_SCORE_CAP = 100;

export function scoreToConfidence(rawScore: number): number {
  const clamped = Math.max(0, Math.min(RAW_SCORE_CAP, rawScore));
  return Math.round((clamped / RAW_SCORE_CAP) * 1000) / 1000;
}

// ─── Détection source depuis URL ───────────────────────────────────────────

export function inferPreviewSourceFromUrl(url: string | null | undefined): PreviewSource {
  const u = normalizeHttpPreviewUrl(url);
  if (!u) return null;
  const h = new URL(u).hostname.toLowerCase();
  if (h.includes("scdn.co") || h.includes("spotify.com")) return "spotify";
  if (h.includes("apple.com") || h.includes("itunes.apple.com") || h.includes("audio-ssl.itunes.apple.com")) {
    return "itunes";
  }
  return null;
}

// ─── Normalisation ─────────────────────────────────────────────────────────

const FEAT_SPLIT = /\b(?:feat\.?|ft\.?|featuring|with|avec)\b/i;
const VERSION_TOKENS =
  /\b(remix|rmx|re-mix|mix|live|en direct|concert|acoustic|acoustique|sped up|speed up|nightcore|slowed|slow reverb|reverb|radio edit|explicit|deluxe version|version deluxe|deluxe)\b/gi;
const PUNCT_OR_EMOJI = /[^a-z0-9\s]/g;

export function stripParenthetical(text: string): string {
  return text
    .replace(/\s*\([^)]*\)/g, " ")
    .replace(/\s*\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripFeatFromTitle(title: string): string {
  return title.split(FEAT_SPLIT)[0]?.trim() || title.trim();
}

/** Normalisation texte musique (requêtes + matching). */
export function normalizeMusicText(text: string): string {
  const stripped = stripFeatFromTitle(stripParenthetical(text));
  return stripped
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u2032\u2035`´]/g, "'")
    .replace(/\u00f1/g, "n")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(VERSION_TOKENS, " ")
    .replace(/\b(feat\.?|ft\.?|featuring|with|avec)\b/gi, " ")
    .replace(/\b(x|&|and)\b/gi, " ")
    .replace(/[()[\]{}]/g, " ")
    .replace(PUNCT_OR_EMOJI, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeForMatch(s: string): string {
  return normalizeMusicText(s);
}

export function titleKeyCompact(s: string): string {
  return normalizeMusicText(s).replace(/\s+/g, "");
}

export function baseTitleKey(s: string): string {
  const t = s.trim();
  const cut = t.search(/[(\[]/);
  const core = cut === -1 ? t : t.slice(0, cut).trim();
  return titleKeyCompact(core);
}

export function primaryArtistFromCreditLine(artist: string): string {
  const head = artist.split(FEAT_SPLIT)[0]?.trim() || artist.trim();
  return head.split(/[,&]/)[0]?.trim() || artist.trim();
}

export function parseArtistsFromCreditLine(artist: string): string[] {
  const cleaned = artist.trim();
  if (!cleaned) return [];
  const parts = cleaned.split(/\s*,\s*|\s*&\s*|\s+and\s+|\b(?:feat\.?|ft\.?|featuring|with)\b\s*/i);
  const out: string[] = [];
  for (const p of parts) {
    const name = p.replace(/^[\s.]+/, "").trim();
    if (name.length > 0) out.push(name);
  }
  return [...new Set(out)];
}

function parseFeatArtistsFromTitle(title: string): string[] {
  const m = title.match(/\(([^)]*(?:feat\.?|ft\.?|featuring)[^)]*)\)/i);
  if (!m?.[1]) return [];
  return parseArtistsFromCreditLine(m[1].replace(/^.*?(?:feat\.?|ft\.?|featuring)\s*/i, ""));
}

function scoreArtistCreditMatch(
  listedArtists: string[],
  fullCreditLine: string,
  itunesArtistName: string
): number {
  const itFull = normalizeForMatch(itunesArtistName);
  const itPri = normalizeForMatch(primaryArtistFromCreditLine(itunesArtistName));
  const wantFull = normalizeForMatch(fullCreditLine);
  let best = 0;

  if (wantFull.length > 0 && (itFull === wantFull || itFull.includes(wantFull) || wantFull.includes(itFull))) {
    best = Math.max(best, 38);
  }

  for (const name of listedArtists) {
    const want = normalizeForMatch(name);
    if (!want) continue;
    if (itPri === want || itFull === want) {
      best = Math.max(best, 42);
      continue;
    }
    if (
      itFull.includes(want) ||
      itPri.includes(want) ||
      itFull.startsWith(want + " ") ||
      itPri.startsWith(want + " ") ||
      (want.length >= 2 && itFull.endsWith(" " + want))
    ) {
      best = Math.max(best, 26);
    }
  }

  return best;
}

export function hasRemixToken(s: string): boolean {
  return /\b(remix|rmx|re-mix)\b/i.test(s);
}

export function hasLiveToken(s: string): boolean {
  return /\b(live|en direct|concert)\b/i.test(s);
}

export function hasSpedUpToken(s: string): boolean {
  return /\b(sped up|speed up|nightcore)\b/i.test(s);
}

export function hasSlowedToken(s: string): boolean {
  return /\b(slowed|slow +reverb)\b/i.test(s);
}

function listedFeatOverlap(spotify: ResolveTrackPreviewInput, hitArtist: string, hitTitle: string): number {
  const fromArtist = parseArtistsFromCreditLine(spotify.artist).slice(1);
  const fromTitle = parseFeatArtistsFromTitle(spotify.title);
  const wants = [...new Set([...fromArtist, ...fromTitle].map((a) => normalizeForMatch(a)).filter(Boolean))];
  if (wants.length === 0) return 0;
  const hay = normalizeForMatch(`${hitArtist} ${hitTitle}`);
  let n = 0;
  for (const w of wants) {
    if (hay.includes(w)) n += 1;
  }
  return n > 0 ? Math.min(10, n * 5) : 0;
}

// ─── Requêtes iTunes générées ──────────────────────────────────────────────

export function buildItunesSearchQuery(title: string, artist: string): string {
  const pri = primaryArtistFromCreditLine(artist).trim();
  const ti = title.trim();
  return `${pri} ${ti}`.trim();
}

/** Plans de requêtes fallback (ordre de priorité). */
export function generateItunesSearchQueries(track: ResolveTrackPreviewInput): ItunesQueryPlan[] {
  const title = track.title.trim();
  const artists = parseArtistsFromCreditLine(track.artist);
  const primary = primaryArtistFromCreditLine(track.artist);
  const artistList = artists.length > 0 ? artists : [primary];
  const titleNoParen = stripParenthetical(title);
  const titleNoFeat = stripFeatFromTitle(titleNoParen);
  const titleNorm = normalizeMusicText(title);
  const plans: ItunesQueryPlan[] = [];
  const seen = new Set<string>();

  const add = (q: string, strategy: string) => {
    const key = q.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    plans.push({ query: q.trim(), strategy });
  };

  for (const a of artistList) {
    add(`${a} ${title}`, "artist_title_exact");
    if (titleNorm && titleNorm !== title.toLowerCase()) {
      add(`${a} ${titleNorm}`, "artist_title_normalized");
    }
    add(`${title} ${a}`, "title_artist");
    if (titleNoParen !== title) add(`${a} ${titleNoParen}`, "artist_title_no_parens");
    if (titleNoFeat !== titleNoParen) add(`${a} ${titleNoFeat}`, "artist_title_no_feat");
    add(`${titleNoFeat} ${a}`, "title_no_feat_artist");
    if (track.album?.trim()) add(`${a} ${title} ${track.album.trim()}`, "artist_title_album");
  }

  const compactLen = titleKeyCompact(title).length;
  if (compactLen >= 6) {
    add(title, "title_only");
    if (titleNorm && titleNorm !== title.toLowerCase()) add(titleNorm, "title_only_normalized");
  }

  return plans;
}

// ─── iTunes API ────────────────────────────────────────────────────────────

export type ItunesSearchHit = {
  trackName: string;
  artistName: string;
  collectionName?: string;
  previewUrl: string | null;
  trackTimeMillis?: number;
};

export async function searchItunesPreview(
  query: string,
  options?: { country?: string; limit?: number; signal?: AbortSignal }
): Promise<ItunesSearchHit[]> {
  const country = (options?.country ?? "FR").trim().toUpperCase();
  const limit = Math.min(options?.limit ?? 20, 25);
  const term = query.trim();
  if (!term) return [];

  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("country", country);

  if (__DEV__) {
    console.log("[musicPreviewResolver] iTunes request", { term, country, limit });
  }

  const resp = await fetch(url.toString(), {
    signal: options?.signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "Jam/1.0 (music preview resolver)",
    },
  });
  if (!resp.ok) return [];

  const data = (await resp.json()) as {
    results?: Array<{
      trackName?: string;
      artistName?: string;
      collectionName?: string;
      previewUrl?: string;
      trackTimeMillis?: number;
    }>;
  };

  const rows = data.results ?? [];
  if (__DEV__) {
    console.log("[musicPreviewResolver] iTunes response", {
      term,
      resultCount: (data as { resultCount?: number }).resultCount ?? rows.length,
      withPreview: rows.filter((x) => x.previewUrl).length,
    });
  }
  return rows
    .map((r) => ({
      trackName: String(r.trackName ?? "").trim(),
      artistName: String(r.artistName ?? "").trim(),
      collectionName: r.collectionName ? String(r.collectionName).trim() : undefined,
      previewUrl: r.previewUrl ? normalizeHttpPreviewUrl(r.previewUrl) : null,
      trackTimeMillis: typeof r.trackTimeMillis === "number" ? r.trackTimeMillis : undefined,
    }))
    .filter((r) => r.trackName.length > 0 && r.artistName.length > 0);
}

type ItunesRawRow = {
  wrapperType?: string;
  artistId?: number;
  artistName?: string;
  trackName?: string;
  collectionName?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
};

async function fetchItunesJson(url: string, signal?: AbortSignal): Promise<ItunesRawRow[]> {
  const resp = await fetch(url, {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "Jam/1.0 (music preview resolver)",
    },
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as { results?: ItunesRawRow[] };
  return data.results ?? [];
}

function mapItunesRowsToHits(rows: ItunesRawRow[]): ItunesSearchHit[] {
  return rows
    .filter((r) => r.wrapperType === "track" || (!r.wrapperType && r.trackName))
    .map((r) => ({
      trackName: String(r.trackName ?? "").trim(),
      artistName: String(r.artistName ?? "").trim(),
      collectionName: r.collectionName ? String(r.collectionName).trim() : undefined,
      previewUrl: r.previewUrl ? normalizeHttpPreviewUrl(r.previewUrl) : null,
      trackTimeMillis: typeof r.trackTimeMillis === "number" ? r.trackTimeMillis : undefined,
    }))
    .filter((r) => r.trackName.length > 0 && r.artistName.length > 0 && r.previewUrl);
}

export async function findItunesArtistId(
  artist: string,
  country: string,
  signal?: AbortSignal
): Promise<number | null> {
  const pri = primaryArtistFromCreditLine(artist).trim();
  if (!pri) return null;

  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", pri);
  url.searchParams.set("entity", "musicArtist");
  url.searchParams.set("limit", "10");
  url.searchParams.set("country", country);

  const rows = await fetchItunesJson(url.toString(), signal);
  const want = normalizeForMatch(pri);
  let best: { id: number; score: number } | null = null;

  for (const r of rows) {
    const id = r.artistId;
    const name = String(r.artistName ?? "").trim();
    if (!id || !name) continue;
    const an = normalizeForMatch(name);
    let score = 0;
    if (pri.length <= 3) {
      if (name.toLowerCase() !== pri.toLowerCase()) continue;
      score = 100;
    } else if (an === want) {
      score = 100;
    } else if (name.toLowerCase() === pri.toLowerCase()) {
      score = 95;
    } else if (an.startsWith(want) || want.startsWith(an)) {
      score = 75;
    } else if (an.includes(want) && want.length >= 3) {
      score = 45;
    } else {
      continue;
    }
    if (!best || score > best.score) best = { id, score };
  }

  return best && best.score >= 45 ? best.id : null;
}

export async function fetchItunesSongsByArtistId(
  artistId: number,
  country: string,
  signal?: AbortSignal
): Promise<ItunesSearchHit[]> {
  const url = `https://itunes.apple.com/lookup?id=${artistId}&entity=song&limit=200&country=${country}`;
  const rows = await fetchItunesJson(url, signal);
  return mapItunesRowsToHits(rows);
}

const ARTIST_CATALOG_TTL_MS = 1000 * 60 * 30;
const artistCatalogCache = new Map<string, { hits: ItunesSearchHit[]; at: number }>();

export async function getItunesArtistCatalog(
  artist: string,
  country: string,
  signal?: AbortSignal
): Promise<ItunesSearchHit[]> {
  const pri = primaryArtistFromCreditLine(artist).trim();
  if (!pri) return [];
  const cacheKey = `${country}:${normalizeForMatch(pri)}`;
  const cached = artistCatalogCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ARTIST_CATALOG_TTL_MS) {
    return cached.hits;
  }

  const artistId = await findItunesArtistId(artist, country, signal);
  if (!artistId) {
    artistCatalogCache.set(cacheKey, { hits: [], at: Date.now() });
    return [];
  }

  const hits = await fetchItunesSongsByArtistId(artistId, country, signal);
  artistCatalogCache.set(cacheKey, { hits, at: Date.now() });

  if (__DEV__) {
    console.log("[musicPreviewResolver] artist catalog", {
      artist: pri,
      artistId,
      trackCount: hits.length,
      withPreview: hits.filter((h) => h.previewUrl).length,
    });
  }

  return hits;
}

export function itunesHitMatchesPrimaryArtist(hit: ItunesSearchHit, spotifyArtist: string): boolean {
  const listed = parseArtistsFromCreditLine(spotifyArtist);
  return scoreArtistCreditMatch(listed, spotifyArtist, hit.artistName) >= 20;
}

function hitDedupeKey(hit: ItunesSearchHit): string {
  return `${titleKeyCompact(hit.trackName)}|${normalizeForMatch(hit.artistName)}|${hit.previewUrl ?? ""}`;
}

function mergeItunesHits(...lists: ItunesSearchHit[][]): ItunesSearchHit[] {
  const out: ItunesSearchHit[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const h of list) {
      const k = hitDedupeKey(h);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(h);
    }
  }
  return out;
}

// ─── Matching & score ──────────────────────────────────────────────────────

const MIN_GAP_FIRST_SECOND = 6;
const STRONG_BEST_ACCEPT = 66;

export type MatchItunesTrackResult = {
  best: { hit: ItunesSearchHit; score: number } | null;
  second: { hit: ItunesSearchHit; score: number } | null;
  scores: Array<{ hit: ItunesSearchHit; score: number }>;
};

export function matchItunesTrack(
  spotify: ResolveTrackPreviewInput,
  itunesResults: ItunesSearchHit[]
): MatchItunesTrackResult {
  const wantTitleBase = baseTitleKey(spotify.title);
  const wantTitleFull = titleKeyCompact(spotify.title);
  const listedArtists = parseArtistsFromCreditLine(spotify.artist);
  const wantAlbum = spotify.album ? normalizeForMatch(spotify.album) : "";
  const spotDur = spotify.durationMs ?? null;

  const wantRemix = hasRemixToken(spotify.title);
  const wantLive = hasLiveToken(spotify.title);
  const wantSped = hasSpedUpToken(spotify.title);
  const wantSlow = hasSlowedToken(spotify.title);

  const scored: Array<{ hit: ItunesSearchHit; score: number }> = [];

  for (const hit of itunesResults) {
    if (!hit.previewUrl) continue;

    const itTitle = `${hit.trackName} ${hit.collectionName ?? ""}`;
    const itTitleBase = baseTitleKey(hit.trackName);
    const itTitleFull = titleKeyCompact(hit.trackName);

    let score = 0;

    const artistScore = scoreArtistCreditMatch(listedArtists, spotify.artist, hit.artistName);
    if (artistScore < 20) continue;
    score += artistScore;

    const shortTitle = wantTitleFull.length > 0 && wantTitleFull.length < 3;
    let titleOk = false;
    if (shortTitle) {
      if (itTitleFull === wantTitleFull) {
        score += 40;
        titleOk = true;
      }
    } else {
      const titleBaseEq = wantTitleBase.length >= 3 && itTitleBase === wantTitleBase;
      const titleFullEq = wantTitleFull.length >= 3 && itTitleFull === wantTitleFull;
      if (titleFullEq) {
        score += 40;
        titleOk = true;
      } else if (titleBaseEq) {
        score += 34;
        titleOk = true;
      } else if (
        wantTitleBase.length >= 3 &&
        (itTitleBase.includes(wantTitleBase) || wantTitleBase.includes(itTitleBase))
      ) {
        score += 14;
        titleOk = true;
      } else if (
        wantTitleFull.length >= 3 &&
        (itTitleFull.includes(wantTitleFull) || wantTitleFull.includes(itTitleFull))
      ) {
        score += 10;
        titleOk = true;
      }
    }
    if (!titleOk) continue;

    const hitRemix = hasRemixToken(itTitle);
    const hitLive = hasLiveToken(itTitle);
    const hitSped = hasSpedUpToken(itTitle);
    const hitSlow = hasSlowedToken(itTitle);
    if (wantRemix !== hitRemix) score -= 22;
    if (wantLive !== hitLive) score -= 18;
    if (wantSped !== hitSped || wantSlow !== hitSlow) score -= 28;

    score += listedFeatOverlap(spotify, hit.artistName, hit.trackName);

    if (spotDur != null && typeof hit.trackTimeMillis === "number") {
      const d = Math.abs(hit.trackTimeMillis - spotDur);
      if (d <= 2_500) score += 18;
      else if (d <= 8_000) score += 12;
      else if (d <= 20_000) score += 8;
      else if (d <= 45_000) score += 4;
      else if (d <= 120_000) score += 0;
      else score -= 12;
    }

    if (wantAlbum.length >= 4 && hit.collectionName) {
      const coll = normalizeForMatch(hit.collectionName);
      if (coll.includes(wantAlbum) || wantAlbum.includes(coll)) score += 8;
    }

    scored.push({ hit, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return { best: scored[0] ?? null, second: scored[1] ?? null, scores: scored };
}

// ─── Cache global ──────────────────────────────────────────────────────────

const CACHE_TTL_FOUND_MS = 1000 * 60 * 60 * 24;
const CACHE_TTL_NOT_FOUND_MS = 1000 * 60 * 15;
const CACHE_TTL_AMBIGUOUS_MS = 1000 * 60 * 60;
const CACHE_MAX = 500;

const previewCache = new Map<string, PreviewCacheRecord>();

function normalizedCacheKey(input: ResolveTrackPreviewInput): string {
  return `${titleKeyCompact(input.title)}|${titleKeyCompact(input.artist)}`;
}

function cacheStorageKey(input: ResolveTrackPreviewInput): string {
  if (input.spotifyId?.trim()) return `id:${input.spotifyId.trim()}`;
  return `na:${normalizedCacheKey(input)}`;
}

function ttlForStatus(status: ResolveTrackPreviewStatus): number {
  if (status === "found") return CACHE_TTL_FOUND_MS;
  if (status === "ambiguous") return CACHE_TTL_AMBIGUOUS_MS;
  return CACHE_TTL_NOT_FOUND_MS;
}

function outputToCacheRecord(input: ResolveTrackPreviewInput, out: ResolveTrackPreviewOutput): PreviewCacheRecord {
  return {
    spotifyTrackId: input.spotifyId,
    title: input.title,
    artist: input.artist,
    normalizedKey: normalizedCacheKey(input),
    previewUrl: out.finalPreviewUrl,
    source: out.source,
    confidence: out.confidence,
    status: out.status,
    matchedTitle: out.matchedTrack?.trackName,
    matchedArtist: out.matchedTrack?.artistName,
    matchedAlbum: out.matchedTrack?.collectionName,
    resolvedAt: Date.now(),
    failedAttempts: out.failedAttempts,
    reason: out.reason,
  };
}

function cacheRecordToOutput(rec: PreviewCacheRecord): ResolveTrackPreviewOutput {
  return {
    status: rec.status,
    previewUrl: rec.previewUrl,
    finalPreviewUrl: rec.previewUrl,
    source: rec.source,
    confidence: rec.confidence,
    matchedTrack:
      rec.matchedTitle && rec.matchedArtist
        ? {
            trackName: rec.matchedTitle,
            artistName: rec.matchedArtist,
            collectionName: rec.matchedAlbum,
          }
        : undefined,
    reason: rec.reason,
    failedAttempts: rec.failedAttempts,
  };
}

function cacheGet(key: string): ResolveTrackPreviewOutput | null {
  const rec = previewCache.get(key);
  if (!rec) return null;
  if (Date.now() - rec.resolvedAt > ttlForStatus(rec.status)) {
    previewCache.delete(key);
    return null;
  }
  return cacheRecordToOutput(rec);
}

function cacheSet(key: string, input: ResolveTrackPreviewInput, out: ResolveTrackPreviewOutput) {
  if (previewCache.size >= CACHE_MAX) {
    const first = previewCache.keys().next().value;
    if (first) previewCache.delete(first);
  }
  previewCache.set(key, outputToCacheRecord(input, out));
}

export function clearMusicPreviewCache() {
  previewCache.clear();
  artistCatalogCache.clear();
}

export function getPreviewCacheRecord(spotifyId: string): PreviewCacheRecord | null {
  const rec = previewCache.get(`id:${spotifyId.trim()}`);
  if (!rec) return null;
  if (Date.now() - rec.resolvedAt > ttlForStatus(rec.status)) {
    previewCache.delete(`id:${spotifyId.trim()}`);
    return null;
  }
  return rec;
}

export function refreshPreview(spotifyId: string): void {
  const id = spotifyId.trim();
  if (!id) return;
  previewCache.delete(`id:${id}`);
}

export async function refreshTrackPreview(
  track: ResolveTrackPreviewInput,
  options?: { country?: string; signal?: AbortSignal }
): Promise<ResolveTrackPreviewOutput> {
  if (track.spotifyId?.trim()) refreshPreview(track.spotifyId);
  return resolveTrackPreview(track, { ...options, skipCache: true });
}

// ─── Pick & accept ───────────────────────────────────────────────────────────

type ItunesResolveAttempt = {
  hits: ItunesSearchHit[];
  strategy: string;
  iTunesQuery: string;
};

function pickItunesMatch(
  track: ResolveTrackPreviewInput,
  hits: ItunesSearchHit[]
): {
  accepted: ResolveTrackPreviewOutput | null;
  ambiguous: ResolveTrackPreviewOutput | null;
  best: MatchItunesTrackResult["best"];
  second: MatchItunesTrackResult["second"];
  scores: MatchItunesTrackResult["scores"];
} {
  const { best, second, scores } = matchItunesTrack(track, hits);
  if (!best?.hit.previewUrl) {
    return { accepted: null, ambiguous: null, best, second, scores };
  }

  const confidence = scoreToConfidence(best.score);
  const gap = second ? best.score - second.score : 100;
  const titleFullEq = titleKeyCompact(track.title) === titleKeyCompact(best.hit.trackName);
  const titleBaseEq = baseTitleKey(track.title) === baseTitleKey(best.hit.trackName);
  const strongTitle = titleFullEq || titleBaseEq;
  const secondWeak = !second || second.score < 48;

  const acceptByConfidence = confidence >= CONFIDENCE_FOUND;
  const acceptByStrongTitle =
    strongTitle &&
    confidence >= 0.78 &&
    (gap >= MIN_GAP_FIRST_SECOND || secondWeak || best.score >= STRONG_BEST_ACCEPT);
  const acceptLegacy =
    best.score >= 52 &&
    (gap >= MIN_GAP_FIRST_SECOND ||
      best.score >= STRONG_BEST_ACCEPT ||
      secondWeak ||
      (best.score >= 60 && gap >= 3) ||
      (titleFullEq && best.score >= 48) ||
      (titleBaseEq && best.score >= 44));

  const acceptItunes = acceptByConfidence || acceptByStrongTitle || acceptLegacy;

  const matchedTrack: MatchedItunesTrack = {
    trackName: best.hit.trackName,
    artistName: best.hit.artistName,
    collectionName: best.hit.collectionName,
    durationMs: best.hit.trackTimeMillis,
  };

  if (acceptItunes) {
    return {
      accepted: {
        status: "found",
        previewUrl: best.hit.previewUrl,
        finalPreviewUrl: best.hit.previewUrl,
        source: "itunes",
        confidence: Math.max(confidence, CONFIDENCE_FOUND),
        matchedTrack,
        reason: "itunes_fallback_matched",
      },
      ambiguous: null,
      best,
      second,
      scores,
    };
  }

  if (confidence >= CONFIDENCE_AMBIGUOUS_MIN) {
    return {
      accepted: null,
      ambiguous: {
        status: "ambiguous",
        previewUrl: null,
        finalPreviewUrl: null,
        source: null,
        confidence,
        matchedTrack,
        reason: "low_confidence_or_too_close_second",
      },
      best,
      second,
      scores,
    };
  }

  return { accepted: null, ambiguous: null, best, second, scores };
}

function logPreviewRow(
  track: ResolveTrackPreviewInput,
  spotifyRaw: string | null,
  payload: Record<string, unknown>
) {
  if (!__DEV__) return;
  console.log("[musicPreviewResolver] row", {
    spotifyTrackId: track.spotifyId ?? null,
    spotifyTitle: track.title,
    spotifyArtist: track.artist,
    spotifyPreviewUrl: spotifyRaw,
    ...payload,
  });
}

// ─── Résolution principale ─────────────────────────────────────────────────

export async function resolveTrackPreview(
  track: ResolveTrackPreviewInput,
  options?: { country?: string; signal?: AbortSignal; skipCache?: boolean }
): Promise<ResolveTrackPreviewOutput> {
  const key = cacheStorageKey(track);
  if (!options?.skipCache) {
    const cached = cacheGet(key);
    if (cached) return cached;
  }

  const spotifyRaw = track.spotifyPreviewUrl ?? null;
  const spotifyUrl = normalizeHttpPreviewUrl(spotifyRaw);
  if (spotifyUrl) {
    const source = inferPreviewSourceFromUrl(spotifyUrl) ?? "spotify";
    const out: ResolveTrackPreviewOutput = {
      status: "found",
      previewUrl: spotifyUrl,
      finalPreviewUrl: spotifyUrl,
      source,
      confidence: 1,
      reason: "spotify_preview_url_present",
    };
    logPreviewRow(track, spotifyRaw, {
      iTunesQueries: [],
      iTunesResultCount: null,
      bestItunes: null,
      itunesPreviewUrl: null,
      matchConfidence: 1,
      finalPreviewUrl: spotifyUrl,
      source: out.source,
      finalStatus: "found",
      unavailableReason: null,
    });
    cacheSet(key, track, out);
    return out;
  }

  const country = options?.country ?? "FR";
  const listedArtists = parseArtistsFromCreditLine(track.artist);
  const queryPlans = generateItunesSearchQueries(track);
  const attempts: ItunesResolveAttempt[] = [];
  const failedAttempts: string[] = [];

  try {
    for (const plan of queryPlans) {
      const termHits = await searchItunesPreview(plan.query, {
        country,
        limit: 25,
        signal: options?.signal,
      });
      attempts.push({
        hits: termHits,
        strategy: plan.strategy,
        iTunesQuery: plan.query,
      });
      if (termHits.length === 0) failedAttempts.push(`${plan.strategy}:empty`);
    }

    const titleHitsRaw = await searchItunesPreview(track.title.trim(), {
      country,
      limit: 35,
      signal: options?.signal,
    });
    const titleHits = titleHitsRaw.filter((h) => itunesHitMatchesPrimaryArtist(h, track.artist));
    if (titleHits.length > 0) {
      attempts.push({
        hits: titleHits,
        strategy: "term_title_filter_artist",
        iTunesQuery: track.title.trim(),
      });
    } else if (titleHitsRaw.length === 0) {
      failedAttempts.push("term_title_filter_artist:empty");
    }

    const catalogMerged: ItunesSearchHit[] = [];
    const catalogKeys = new Set<string>();
    for (const artistName of listedArtists.length > 0 ? listedArtists : [track.artist]) {
      const catalogHits = await getItunesArtistCatalog(artistName, country, options?.signal);
      for (const h of catalogHits) {
        const k = hitDedupeKey(h);
        if (catalogKeys.has(k)) continue;
        catalogKeys.add(k);
        catalogMerged.push(h);
      }
    }
    if (catalogMerged.length > 0) {
      attempts.push({
        hits: catalogMerged,
        strategy: "artist_catalog_lookup",
        iTunesQuery: `lookup:${listedArtists.join("+")}`,
      });
    } else {
      failedAttempts.push("artist_catalog_lookup:empty");
    }
  } catch {
    const fail: ResolveTrackPreviewOutput = {
      status: "not_found",
      previewUrl: null,
      finalPreviewUrl: null,
      source: null,
      confidence: 0,
      reason: "itunes_fetch_failed",
      failedAttempts,
    };
    logPreviewRow(track, spotifyRaw, {
      iTunesQueries: queryPlans.map((p) => p.query),
      iTunesResultCount: null,
      bestItunes: null,
      itunesPreviewUrl: null,
      matchConfidence: 0,
      finalPreviewUrl: null,
      finalStatus: "not_found",
      unavailableReason: fail.reason,
    });
    cacheSet(key, track, fail);
    return fail;
  }

  const allHits = mergeItunesHits(...attempts.map((a) => a.hits));
  let lastBest: MatchItunesTrackResult["best"] = null;
  let lastSecond: MatchItunesTrackResult["second"] = null;
  let lastAmbiguous: ResolveTrackPreviewOutput | null = null;

  for (const attempt of attempts) {
    const pick = pickItunesMatch(track, attempt.hits);
    lastBest = pick.best;
    lastSecond = pick.second;
    if (pick.ambiguous && (!lastAmbiguous || pick.ambiguous.confidence > lastAmbiguous.confidence)) {
      lastAmbiguous = pick.ambiguous;
    }
    if (pick.accepted) {
      pick.accepted.reason = `itunes_${attempt.strategy}`;
      pick.accepted.failedAttempts = failedAttempts.length > 0 ? failedAttempts : undefined;
      logPreviewRow(track, spotifyRaw, {
        iTunesQueries: queryPlans.map((p) => p.query),
        strategiesTried: attempts.map((a) => `${a.strategy}(${a.hits.length})`),
        strategy: attempt.strategy,
        iTunesQuery: attempt.iTunesQuery,
        iTunesResultCount: allHits.length,
        bestItunes: pick.best
          ? { track: pick.best.hit.trackName, artist: pick.best.hit.artistName, score: pick.best.score }
          : null,
        itunesPreviewUrl: pick.accepted.finalPreviewUrl?.slice(0, 96),
        matchConfidence: pick.accepted.confidence,
        finalPreviewUrl: pick.accepted.finalPreviewUrl?.slice(0, 96),
        source: "itunes",
        finalStatus: "found",
        unavailableReason: null,
      });
      cacheSet(key, track, pick.accepted);
      return pick.accepted;
    }
  }

  const mergedPick = pickItunesMatch(track, allHits);
  lastBest = mergedPick.best ?? lastBest;
  lastSecond = mergedPick.second ?? lastSecond;
  if (mergedPick.accepted) {
    mergedPick.accepted.reason = "itunes_merged_pool";
    mergedPick.accepted.failedAttempts = failedAttempts.length > 0 ? failedAttempts : undefined;
    logPreviewRow(track, spotifyRaw, {
      iTunesQueries: queryPlans.map((p) => p.query),
      strategiesTried: attempts.map((a) => `${a.strategy}(${a.hits.length})`),
      strategy: "merged_pool",
      iTunesResultCount: allHits.length,
      bestItunes: mergedPick.best
        ? { track: mergedPick.best.hit.trackName, artist: mergedPick.best.hit.artistName, score: mergedPick.best.score }
        : null,
      matchConfidence: mergedPick.accepted.confidence,
      finalPreviewUrl: mergedPick.accepted.finalPreviewUrl?.slice(0, 96),
      source: "itunes",
      finalStatus: "found",
      unavailableReason: null,
    });
    cacheSet(key, track, mergedPick.accepted);
    return mergedPick.accepted;
  }

  if (mergedPick.ambiguous || lastAmbiguous) {
    const amb = mergedPick.ambiguous ?? lastAmbiguous!;
    amb.failedAttempts = failedAttempts.length > 0 ? failedAttempts : undefined;
    logPreviewRow(track, spotifyRaw, {
      iTunesQueries: queryPlans.map((p) => p.query),
      strategiesTried: attempts.map((a) => a.strategy),
      iTunesResultCount: allHits.length,
      bestItunes: lastBest ? { track: lastBest.hit.trackName, score: lastBest.score } : null,
      secondItunes: lastSecond ? { track: lastSecond.hit.trackName, score: lastSecond.score } : null,
      matchConfidence: amb.confidence,
      finalPreviewUrl: null,
      finalStatus: "ambiguous",
      unavailableReason: amb.reason,
    });
    cacheSet(key, track, amb);
    return amb;
  }

  const out: ResolveTrackPreviewOutput = {
    status: "not_found",
    previewUrl: null,
    finalPreviewUrl: null,
    source: null,
    confidence: lastBest ? scoreToConfidence(lastBest.score) : 0,
    reason: allHits.length === 0 ? "no_itunes_results" : "no_itunes_candidate_passed_rules",
    failedAttempts: failedAttempts.length > 0 ? failedAttempts : undefined,
  };
  logPreviewRow(track, spotifyRaw, {
    iTunesQueries: queryPlans.map((p) => p.query),
    strategiesTried: attempts.map((a) => `${a.strategy}(${a.hits.length})`),
    iTunesResultCount: allHits.length,
    bestItunes: null,
    itunesPreviewUrl: null,
    matchConfidence: out.confidence,
    finalPreviewUrl: null,
    finalStatus: "not_found",
    unavailableReason: out.reason,
  });
  cacheSet(key, track, out);
  return out;
}

/** Debug complet (dev) : toutes les étapes de résolution. */
export async function debugPreviewResolver(
  track: ResolveTrackPreviewInput,
  options?: { country?: string; signal?: AbortSignal }
): Promise<{
  track: ResolveTrackPreviewInput;
  spotifyPreviewUrl: string | null;
  queries: ItunesQueryPlan[];
  attempts: Array<{
    strategy: string;
    query: string;
    resultCount: number;
    withPreview: number;
    topMatches: Array<{ track: string; artist: string; score: number }>;
  }>;
  final: ResolveTrackPreviewOutput;
}> {
  const queries = generateItunesSearchQueries(track);
  const country = options?.country ?? "FR";
  const attemptDebug: Array<{
    strategy: string;
    query: string;
    resultCount: number;
    withPreview: number;
    topMatches: Array<{ track: string; artist: string; score: number }>;
  }> = [];

  for (const plan of queries) {
    const hits = await searchItunesPreview(plan.query, { country, limit: 25, signal: options?.signal });
    const { scores } = matchItunesTrack(track, hits);
    attemptDebug.push({
      strategy: plan.strategy,
      query: plan.query,
      resultCount: hits.length,
      withPreview: hits.filter((h) => h.previewUrl).length,
      topMatches: scores.slice(0, 5).map((s) => ({
        track: s.hit.trackName,
        artist: s.hit.artistName,
        score: s.score,
      })),
    });
  }

  const final = await resolveTrackPreview(track, { ...options, skipCache: true });
  return {
    track,
    spotifyPreviewUrl: track.spotifyPreviewUrl ?? null,
    queries,
    attempts: attemptDebug,
    final,
  };
}

/** Enrichit une liste avec concurrence bornée + mises à jour progressives. */
export async function resolveTrackPreviewBatch(
  tracks: ResolveTrackPreviewInput[],
  options?: {
    country?: string;
    signal?: AbortSignal;
    concurrency?: number;
    onTrackResolved?: (index: number, output: ResolveTrackPreviewOutput) => void;
  }
): Promise<ResolveTrackPreviewOutput[]> {
  const country = options?.country ?? "FR";
  const uniqueArtists = [
    ...new Set(
      tracks.flatMap((t) => parseArtistsFromCreditLine(t.artist).map((a) => a.trim())).filter(Boolean)
    ),
  ];
  await Promise.all(
    uniqueArtists.map((a) =>
      getItunesArtistCatalog(a, country, options?.signal).catch(() => [] as ItunesSearchHit[])
    )
  );

  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 3, 8));
  const out: ResolveTrackPreviewOutput[] = new Array(tracks.length);
  let i = 0;

  async function worker() {
    for (;;) {
      const idx = i++;
      if (idx >= tracks.length) return;
      if (options?.signal?.aborted) return;
      const result = await resolveTrackPreview(tracks[idx], { country, signal: options?.signal });
      out[idx] = result;
      options?.onTrackResolved?.(idx, result);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, tracks.length) }, () => worker());
  await Promise.all(workers);
  return out;
}
