import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

type SpotifyTokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
};

type SpotifySearchResponse = {
  tracks?: {
    items: Array<{
      id: string;
      name: string;
      preview_url: string | null;
      /** Durée morceau (Spotify) — alignement strict avec iTunes pour éviter les mauvais extraits. */
      duration_ms?: number;
      artists: Array<{ name: string }>;
      album?: { name?: string; images?: Array<{ url: string }> };
      external_urls?: { spotify?: string };
    }>;
  };
};

/** Aligné sur l’app : pas d’appel Spotify en dessous de ce seuil. */
const MIN_QUERY_LEN = 2;

let cachedToken: { token: string; expiresAtMs: number } | null = null;

function logSpotify(tag: string, payload: Record<string, unknown>) {
  console.log(`[Spotify Search] ${tag}`, JSON.stringify(payload, null, 2));
}

function logSpotifyError(tag: string, payload: Record<string, unknown>) {
  console.error(`[Spotify Search] ${tag}`, JSON.stringify(payload, null, 2));
}

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      ...extraHeaders,
    },
  });
}

/**
 * Client credentials : pas de refresh_token Spotify pour l’utilisateur final.
 * Le token d’accès application est mis en cache jusqu’à `expiresAtMs` puis redemandé.
 */
async function getSpotifyAccessToken(): Promise<string> {
  const clientId = Deno.env.get("SPOTIFY_CLIENT_ID");
  const clientSecret = Deno.env.get("SPOTIFY_CLIENT_SECRET");

  if (!clientId || !clientSecret) {
    logSpotifyError("env", {
      phase: "env",
      clientIdPresent: !!clientId,
      clientSecretPresent: !!clientSecret,
      message: "Ne pas appeler Spotify sans secrets — SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET (Edge secrets).",
    });
    throw new Error("MISSING_SPOTIFY_ENV");
  }

  if (cachedToken && Date.now() < cachedToken.expiresAtMs) {
    logSpotify("token_cache_hit", {
      phase: "token_cache_hit",
      tokenExists: true,
      tokenLength: cachedToken.token.length,
      tokenExpiresAtIso: new Date(cachedToken.expiresAtMs).toISOString(),
      note: "Pas d’appel accounts.spotify.com tant que le cache est valide.",
    });
    return cachedToken.token;
  }

  logSpotify("token_fetch_start", {
    phase: "token_fetch_start",
    endpoint: "https://accounts.spotify.com/api/token",
    grantType: "client_credentials",
    cacheExpiredOrEmpty: !cachedToken || Date.now() >= (cachedToken?.expiresAtMs ?? 0),
  });

  const data = await fetchClientCredentialsToken(clientId, clientSecret);
  if (!data.access_token || typeof data.access_token !== "string") {
    logSpotifyError("token_parse", { phase: "token_parse", message: "Réponse token sans access_token" });
    throw new Error("Spotify token response missing access_token");
  }

  cachedToken = {
    token: data.access_token,
    expiresAtMs: Date.now() + (data.expires_in - 30) * 1000,
  };

  logSpotify("token_fetch_ok", {
    phase: "token_fetch_ok",
    tokenExists: true,
    tokenLength: data.access_token.length,
    expiresInSec: data.expires_in,
    tokenExpiresAtIso: new Date(cachedToken.expiresAtMs).toISOString(),
    note: "Pas de refresh_token en client_credentials.",
  });

  return cachedToken.token;
}

async function fetchClientCredentialsToken(
  clientId: string,
  clientSecret: string
): Promise<SpotifyTokenResponse> {
  const basic = btoa(`${clientId}:${clientSecret}`);
  const body = new URLSearchParams({ grant_type: "client_credentials" });
  const backoffMs = [0, 600, 1800];
  let lastStatus = 0;
  let lastText = "";

  for (let i = 0; i < backoffMs.length; i++) {
    if (backoffMs[i] > 0) await sleep(backoffMs[i]);
    const resp = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        "User-Agent": "Jam/1.0 (Supabase Edge; client_credentials)",
      },
      body,
    });
    lastStatus = resp.status;
    lastText = await resp.text();

    if (resp.ok) {
      try {
        return JSON.parse(lastText) as SpotifyTokenResponse;
      } catch (e) {
        logSpotifyError("token_json", { phase: "token_json", body: lastText, thrown: String(e) });
        throw new Error(`Spotify token JSON invalide: ${lastText.slice(0, 200)}`);
      }
    }

    logSpotifyError("token_http_not_ok", {
      phase: "token_http_not_ok",
      attempt: i + 1,
      responseOk: resp.ok,
      status: resp.status,
      statusText: resp.statusText,
      body: lastText,
      endpoint: "https://accounts.spotify.com/api/token",
    });

    if (resp.status !== 502 && resp.status !== 503 && resp.status !== 504) {
      throw new Error(`Spotify token error (${resp.status}): ${lastText}`);
    }
  }
  throw new Error(`Spotify token error (${lastStatus}): ${lastText}`);
}

function spotifyApiHeaders(token: string): Record<string, string> {
  const bearer = `Bearer ${token}`;
  const exactBearerFormat = bearer.startsWith("Bearer ") && bearer.length > "Bearer ".length + 1;
  if (!exactBearerFormat) {
    logSpotifyError("auth_header_shape", { phase: "auth_header_shape", ok: false });
  }
  return {
    Authorization: bearer,
    Accept: "application/json",
    "User-Agent": "Jam/1.0 (Supabase Edge; client_credentials)",
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Re-tente sur 502/503/504. Log chaque réponse non-ok. */
async function fetchSpotifySearch(searchUrl: string, token: string): Promise<Response> {
  const backoffMs = [0, 500, 1500];
  let last: Response | null = null;
  for (let i = 0; i < backoffMs.length; i++) {
    if (backoffMs[i] > 0) await sleep(backoffMs[i]);

    const headers = spotifyApiHeaders(token);
    logSpotify("search_request", {
      phase: "search_request",
      attempt: i + 1,
      spotifySearchUrl: searchUrl,
      typeParam: new URL(searchUrl).searchParams.get("type"),
      expectedApiHost: "api.spotify.com",
      expectedPath: "/v1/search",
      authorizationHeader: "Bearer <token>",
      authorizationIsExactlyBearerPrefix: headers.Authorization.startsWith("Bearer "),
      tokenExists: true,
      tokenLength: token.length,
    });

    const resp = await fetch(searchUrl, { headers });
    last = resp;
    const bodyPreview = resp.ok ? "" : await resp.clone().text();

    if (!resp.ok) {
      logSpotifyError("search_http_not_ok", {
        phase: "search_http_not_ok",
        attempt: i + 1,
        responseOk: resp.ok,
        status: resp.status,
        statusText: resp.statusText,
        body: bodyPreview,
        spotifySearchUrl: searchUrl,
      });
    }

    if (resp.ok) {
      logSpotify("search_http_ok", {
        phase: "search_http_ok",
        attempt: i + 1,
        status: resp.status,
        spotifySearchUrl: searchUrl,
      });
      return resp;
    }
    if (resp.status !== 502 && resp.status !== 503 && resp.status !== 504) return resp;
  }
  return last as Response;
}

type SpotifyTracksBatchResponse = {
  tracks: Array<{
    id: string;
    name: string;
    preview_url: string | null;
    duration_ms?: number;
    artists?: Array<{ name: string }>;
    album?: { images?: Array<{ url: string }> };
  } | null>;
};

type SpotifyTrackApiDetail = {
  preview_url: string | null;
  cover_url: string | null;
  track_title: string | null;
  track_artist: string | null;
  duration_ms: number | null;
};

/**
 * La recherche `/v1/search` renvoie souvent `preview_url: null` alors que `GET /v1/tracks`
 * peut encore exposer l’extrait pour le même `id` (comportement documenté côté Spotify).
 * Les champs titre / durée servent au fallback iTunes **strict** (même morceau que Spotify).
 */
async function fetchSpotifyTracksByIds(
  trackIds: string[],
  token: string,
  market: string
): Promise<Map<string, SpotifyTrackApiDetail>> {
  const out = new Map<string, SpotifyTrackApiDetail>();
  const unique = [...new Set(trackIds)].filter((id) => id.length > 0);
  if (!unique.length) return out;

  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const url = new URL("https://api.spotify.com/v1/tracks");
    url.searchParams.set("ids", chunk.join(","));
    url.searchParams.set("market", market);

    const resp = await fetch(url.toString(), { headers: spotifyApiHeaders(token) });
    const bodyText = await resp.text();

    if (!resp.ok) {
      logSpotifyError("tracks_batch_http_not_ok", {
        phase: "tracks_batch_http_not_ok",
        status: resp.status,
        statusText: resp.statusText,
        body: bodyText.slice(0, 800),
        url: url.toString(),
      });
      continue;
    }

    let data: SpotifyTracksBatchResponse;
    try {
      data = JSON.parse(bodyText) as SpotifyTracksBatchResponse;
    } catch (e) {
      logSpotifyError("tracks_batch_json", { phase: "tracks_batch_json", thrown: String(e) });
      continue;
    }

    const arr = data.tracks ?? [];
    for (let j = 0; j < chunk.length; j++) {
      const expectedId = chunk[j];
      const tr = arr[j];
      if (!tr?.id) continue;
      /** Garde-fou : n’associe jamais un extrait à un autre `track_id` si l’ordre répondait incohérent. */
      if (tr.id !== expectedId) {
        logSpotifyError("tracks_batch_id_mismatch", {
          phase: "tracks_batch_id_mismatch",
          index: j,
          expectedId,
          responseId: tr.id,
        });
        continue;
      }
      const cover = tr.album?.images?.[0]?.url ?? null;
      const dur = typeof tr.duration_ms === "number" ? tr.duration_ms : null;
      out.set(tr.id, {
        preview_url: tr.preview_url ?? null,
        cover_url: cover,
        track_title: tr.name ?? null,
        track_artist: tr.artists?.map((a) => a.name).join(", ") ?? null,
        duration_ms: dur,
      });
    }
  }

  return out;
}

/** Résultat enrichi côté serveur (durée supprimée avant réponse JSON). */
type EnrichedTrack = {
  track_id: string;
  track_title: string;
  track_artist: string;
  album_name: string | null;
  spotify_url: string | null;
  cover_url: string | null;
  preview_url: string | null;
  duration_ms: number | null;
};

function normalizeMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Titre sans espaces ni ponctuation — « A.D.N. » et « ADN » → `adn`. */
function normalizeTitleKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Partie « titre principal » avant parenthèses / crochets (feat., remix…).
 * Aligne les métadonnées Spotify / Apple quand la ponctuation du feat. diffère (`and` vs `&`).
 */
function baseTitleKeyFromFullTitle(title: string): string {
  const t = title.trim();
  const cut = t.search(/[(\[]/);
  const core = cut === -1 ? t : t.slice(0, cut).trim();
  return normalizeTitleKey(core);
}

function primaryArtistName(artist: string): string {
  const parts = artist.split(/\b(feat\.|ft\.|featuring|with)\b/i);
  return (parts[0] ?? artist).split(/[,&]/)[0]?.trim() || artist.trim();
}

/**
 * iTunes peut fournir un MP3 30 s quand Spotify (client credentials) ne donne pas `preview_url`.
 * On n’accepte un extrait iTunes que si titre + artiste + durée totale sont cohérents avec Spotify,
 * pour éviter le bug « bon titre affiché, autre musique qui joue ».
 */
async function fetchITunesPreviewStrict(params: {
  title: string;
  artist: string;
  country: string;
  spotifyDurationMs: number | null;
}): Promise<{ preview_url: string | null; cover_url: string | null }> {
  const term = `${params.title} ${primaryArtistName(params.artist)}`.trim();
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", "25");
  url.searchParams.set("country", params.country);

  const resp = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": "Jam/1.0 (Supabase Edge; iTunes search for 30s preview)",
    },
  });
  if (!resp.ok) return { preview_url: null, cover_url: null };

  const data = await resp.json();
  const results = (data?.results ?? []) as Array<{
    trackName?: string;
    artistName?: string;
    previewUrl?: string;
    trackTimeMillis?: number;
    artworkUrl100?: string;
    artworkUrl60?: string;
  }>;

  if (!results.length) return { preview_url: null, cover_url: null };

  const wantTitleKey = normalizeTitleKey(params.title);
  const wantBaseKey = baseTitleKeyFromFullTitle(params.title);
  const wantArtistPri = normalizeMatch(primaryArtistName(params.artist));
  const wantArtistFull = normalizeMatch(params.artist);
  const spotifyDur = params.spotifyDurationMs;

  type Cand = { r: (typeof results)[0]; score: number; durDiff: number | null };
  const cands: Cand[] = [];

  for (const r of results) {
    if (!r.previewUrl) continue;

    const tnKey = normalizeTitleKey(r.trackName ?? "");
    const tnBaseKey = baseTitleKeyFromFullTitle(r.trackName ?? "");
    const an = normalizeMatch(r.artistName ?? "");
    const anPri = normalizeMatch(primaryArtistName(r.artistName ?? ""));

    const titleFullExact = tnKey === wantTitleKey && wantTitleKey.length > 0;
    const titleBaseExact = wantBaseKey.length >= 3 && tnBaseKey === wantBaseKey && tnBaseKey.length > 0;
    const titleExact = titleFullExact || titleBaseExact;
    const titleSoft =
      !titleExact &&
      ((wantTitleKey.length >= 3 && (tnKey.includes(wantTitleKey) || wantTitleKey.includes(tnKey))) ||
        (wantBaseKey.length >= 3 && (tnBaseKey.includes(wantBaseKey) || wantBaseKey.includes(tnBaseKey))));

    if (!titleExact && !titleSoft) continue;

    const artistOk =
      an === wantArtistFull ||
      anPri === wantArtistPri ||
      (wantArtistPri.length >= 3 && (an.startsWith(wantArtistPri + " ") || anPri.startsWith(wantArtistPri + " "))) ||
      (anPri.length >= 3 && wantArtistPri.startsWith(anPri));

    if (!artistOk) continue;

    let durDiff: number | null = null;
    if (spotifyDur != null && typeof r.trackTimeMillis === "number") {
      durDiff = Math.abs(r.trackTimeMillis - spotifyDur);
      /** Versions album / single / radio : tolérance un peu plus large tout en évitant les homonymes longs. */
      if (durDiff > 35_000) continue;
    } else if (spotifyDur != null) {
      if (!titleExact || (an !== wantArtistFull && anPri !== wantArtistPri)) continue;
    } else {
      if (!titleExact || anPri !== wantArtistPri) continue;
    }

    let score = 0;
    if (titleFullExact) score += 14;
    else if (titleBaseExact) score += 12;
    else score += 5;
    if (an === wantArtistFull) score += 8;
    else if (anPri === wantArtistPri) score += 6;
    else score += 2;
    if (durDiff != null) {
      if (durDiff <= 2_000) score += 8;
      else if (durDiff <= 6_000) score += 4;
      else score += 1;
    }

    cands.push({ r, score, durDiff });
  }

  if (!cands.length) return { preview_url: null, cover_url: null };

  cands.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const ad = a.durDiff;
    const bd = b.durDiff;
    if (ad != null && bd != null) return ad - bd;
    if (ad != null) return -1;
    if (bd != null) return 1;
    return 0;
  });

  const best = cands[0].r;
  return {
    preview_url: best.previewUrl ?? null,
    cover_url: best.artworkUrl100 ?? best.artworkUrl60 ?? null,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");

  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const singleTrackId = (url.searchParams.get("track_id") ?? url.searchParams.get("id") ?? "").trim();
    const market = (url.searchParams.get("market") ?? "FR").trim().toUpperCase();
    const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "20", 10) || 20, 50);

    /**
     * Résolution directe par ID Spotify : uniquement `GET /v1/tracks` (pas de recherche, pas d’iTunes).
     * Sert à réaligner l’extrait sur le morceau quand les paramètres de navigation ont perdu l’URL.
     */
    if (q.length === 0 && singleTrackId.length >= 8) {
      const clientId = Deno.env.get("SPOTIFY_CLIENT_ID");
      const clientSecret = Deno.env.get("SPOTIFY_CLIENT_SECRET");
      if (!clientId || !clientSecret) {
        logSpotifyError("invoke_blocked", {
          phase: "invoke_blocked",
          track_id: singleTrackId,
          reason: "Aucun secret Spotify — pas d’appel accounts.spotify.com ni api.spotify.com.",
        });
        return json(
          {
            error: "MISSING_SPOTIFY_ENV",
            details:
              "Définis SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET dans Supabase → Edge Functions → Secrets, puis redéploie spotify-search.",
          },
          503
        );
      }
      const token = await getSpotifyAccessToken();
      const map = await fetchSpotifyTracksByIds([singleTrackId], token, market);
      const row = map.get(singleTrackId);
      let preview = row?.preview_url ?? null;
      let cover = row?.cover_url ?? null;
      if (!preview && row?.track_title && row?.track_artist) {
        const it = await fetchITunesPreviewStrict({
          title: row.track_title,
          artist: row.track_artist,
          country: market,
          spotifyDurationMs: row.duration_ms,
        });
        preview = it.preview_url ?? preview;
        cover = cover ?? it.cover_url ?? null;
      }
      logSpotify("track_by_id", {
        phase: "track_by_id",
        track_id: singleTrackId,
        hasPreview: !!preview,
        market,
      });
      return json({
        track_id: singleTrackId,
        preview_url: preview,
        cover_url: cover,
      });
    }

    if (q.length < MIN_QUERY_LEN) return json({ results: [] });

    const clientId = Deno.env.get("SPOTIFY_CLIENT_ID");
    const clientSecret = Deno.env.get("SPOTIFY_CLIENT_SECRET");
    if (!clientId || !clientSecret) {
      logSpotifyError("invoke_blocked", {
        phase: "invoke_blocked",
        query: q,
        reason: "Aucun secret Spotify — pas d’appel accounts.spotify.com ni api.spotify.com.",
      });
      return json(
        {
          error: "MISSING_SPOTIFY_ENV",
          details:
            "Définis SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET dans Supabase → Edge Functions → Secrets, puis redéploie spotify-search.",
        },
        503
      );
    }

    const token = await getSpotifyAccessToken();

    const searchUrl = new URL("https://api.spotify.com/v1/search");
    searchUrl.searchParams.set("q", q);
    searchUrl.searchParams.set("type", "track");
    searchUrl.searchParams.set("limit", String(limit));
    searchUrl.searchParams.set("market", market);

    if (searchUrl.hostname !== "api.spotify.com" || !searchUrl.pathname.startsWith("/v1/search")) {
      logSpotifyError("url_assert", { url: searchUrl.toString() });
      throw new Error("Invalid Spotify search URL build");
    }

    logSpotify("before_spotify_api_search", {
      phase: "before_spotify_api_search",
      query: q,
      tokenExists: true,
      tokenLength: token.length,
      tokenExpiresAtIso: cachedToken ? new Date(cachedToken.expiresAtMs).toISOString() : null,
      spotifySearchUrl: searchUrl.toString(),
      searchParams: Object.fromEntries(searchUrl.searchParams.entries()),
      authorizationWillBe: "Bearer <token> (longueur dans tokenLength)",
    });

    const resp = await fetchSpotifySearch(searchUrl.toString(), token);

    if (!resp.ok) {
      const text = await resp.text();
      logSpotifyError("search_final_failure", {
        phase: "search_final_failure",
        responseOk: false,
        status: resp.status,
        statusText: resp.statusText,
        body: text,
        spotifySearchUrl: searchUrl.toString(),
      });
      return json(
        {
          error: `Spotify search error (${resp.status})`,
          details: text,
          debug: {
            spotifySearchUrl: searchUrl.toString(),
            spotifyStatus: resp.status,
            spotifyStatusText: resp.statusText,
            tokenExpiresAtIso: cachedToken ? new Date(cachedToken.expiresAtMs).toISOString() : null,
            tokenLength: token.length,
          },
        },
        500
      );
    }

    const data = (await resp.json()) as SpotifySearchResponse;
    const items = data.tracks?.items ?? [];

    const baseResults: EnrichedTrack[] = items.map((t) => {
      const artist = t.artists?.map((a) => a.name).join(", ") ?? "Unknown";
      const cover = t.album?.images?.[0]?.url ?? null;
      const albumName = t.album?.name?.trim() || null;
      const spotifyUrl = t.external_urls?.spotify?.trim() || null;

      return {
        track_id: t.id,
        track_title: t.name,
        track_artist: artist,
        album_name: albumName,
        spotify_url: spotifyUrl,
        cover_url: cover,
        preview_url: t.preview_url,
        duration_ms: typeof t.duration_ms === "number" ? t.duration_ms : null,
      };
    });

    const idsMissingPreview = baseResults.filter((r) => !r.preview_url).map((r) => r.track_id);
    const fromTrackApi = await fetchSpotifyTracksByIds(idsMissingPreview, token, market);

    const merged: EnrichedTrack[] = baseResults.map((r) => {
      if (r.preview_url) return r;
      const detail = fromTrackApi.get(r.track_id);
      if (!detail) return r;
      return {
        ...r,
        preview_url: detail.preview_url,
        cover_url: r.cover_url ?? detail.cover_url ?? null,
      };
    });

    const ITUNES_CONCURRENCY = 8;

    async function enrichWithItunesIfNeeded(r: EnrichedTrack): Promise<EnrichedTrack> {
      if (r.preview_url) return r;
      const it = await fetchITunesPreviewStrict({
        title: r.track_title,
        artist: r.track_artist,
        country: market,
        spotifyDurationMs: r.duration_ms,
      });
      if (!it.preview_url) return r;
      return {
        ...r,
        preview_url: it.preview_url,
        cover_url: r.cover_url ?? it.cover_url ?? null,
      };
    }

    const withITunes: EnrichedTrack[] = new Array(merged.length);
    for (let i = 0; i < merged.length; i += ITUNES_CONCURRENCY) {
      const slice = merged.slice(i, i + ITUNES_CONCURRENCY);
      const done = await Promise.all(slice.map((r) => enrichWithItunesIfNeeded(r)));
      for (let j = 0; j < done.length; j++) {
        withITunes[i + j] = done[j];
      }
    }

    const publicResults = withITunes.map((r) => ({
      track_id: r.track_id,
      track_title: r.track_title,
      track_artist: r.track_artist,
      album_name: r.album_name,
      spotify_url: r.spotify_url,
      cover_url: r.cover_url,
      preview_url: r.preview_url,
      duration_ms: r.duration_ms,
    }));

    const filled = publicResults.filter((r) => r.preview_url).length;
    logSpotify("search_ok", {
      phase: "search_ok",
      query: q,
      resultCount: publicResults.length,
      previewsFromSearch: baseResults.filter((x) => x.preview_url).length,
      previewsAfterTracksBatch: merged.filter((x) => x.preview_url).length,
      previewsAfterItunesStrict: filled,
    });
    return json({ results: publicResults });
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    logSpotifyError("handler_throw", { phase: "handler_throw", message: msg, stack: (e as Error).stack });
    if (msg === "MISSING_SPOTIFY_ENV") {
      return json(
        {
          error: "MISSING_SPOTIFY_ENV",
          details:
            "SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET absents ou inaccessibles sur cette fonction.",
        },
        503
      );
    }
    return json({ error: msg }, 500);
  }
});
