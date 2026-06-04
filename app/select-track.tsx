import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { loadAudioSnippet } from "@/src/lib/audioSnippet/snippetStorage";
import { sanitizeAfterTrackPath } from "@/src/lib/jam/todNavPaths";
import { openSpotifyTrack } from "@/src/lib/jam/openExternalMusic";
import {
  inferPreviewSourceFromUrl,
  resolveTrackPreviewBatch,
  type ResolveTrackPreviewOutput,
} from "@/src/lib/musicPreviewResolver";
import { addToMyPlaylist, fetchMyPlaylists } from "@/src/lib/playlist";
import { setTrackPreviewSelectionBridge } from "@/src/lib/trackPreviewSelectionBridge";
import { normalizeHttpPreviewUrl, runTrackPreviewUrlDevSelfCheckOnce } from "@/src/lib/trackPreviewUrl";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import { RADIUS } from "@/src/theme/colors";
import { FunctionsFetchError, FunctionsRelayError } from "@supabase/functions-js";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { Audio } from "expo-av";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

type SpotifyTrack = {
  track_id: string;
  track_title: string;
  track_artist: string;
  cover_url: string | null;
  preview_url: string | null;
  album_name?: string | null;
  duration_ms?: number | null;
  spotify_url?: string | null;
  preview_source?: "spotify" | "itunes" | null;
  preview_confidence?: number;
  preview_status?: "found" | "not_found" | "ambiguous";
  /** Résolution iTunes en cours (Spotify sans preview). */
  preview_resolving?: boolean;
};

/**
 * Clés Spotify : SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET sur Supabase (Edge Functions → Secrets).
 * L’app Expo n’a pas de token Spotify : tout passe par l’Edge Function `spotify-search`.
 */
const SEARCH_DEBOUNCE_MS = 500;
const MIN_QUERY_LENGTH = 2;

type SearchUiState = "idle" | "loading" | "results" | "empty" | "error";

const CANVAS = "#000000";
const CARD = "#121218";
const BORDER_SUB = "rgba(255,255,255,0.08)";
const TEXT_MUTED = "rgba(255,255,255,0.55)";

type DiscoverTab = "foryou" | "trending" | "recent" | "jams";

const SEED_BY_TAB: Record<DiscoverTab, string> = {
  foryou: "chill pop hits",
  trending: "viral hits global",
  recent: "new releases pop",
  jams: "feel good indie",
};

const DISCOVER_TABS: { id: DiscoverTab; label: string }[] = [
  { id: "foryou", label: "Pour toi" },
  { id: "trending", label: "Tendances" },
  { id: "recent", label: "Sons récents" },
  { id: "jams", label: "Tes Jam" },
];

const MOODS: { id: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "chill", label: "Chill", icon: "moon-outline" },
  { id: "energetic", label: "Énergique", icon: "flash-outline" },
  { id: "romantic", label: "Romantique", icon: "heart-outline" },
  { id: "dark", label: "Dark", icon: "rainy-outline" },
];

function buildSpotifySearchEndpoint(q: string): string {
  const base = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  const qs = new URLSearchParams({ q }).toString();
  return `${base}/functions/v1/spotify-search?${qs}`;
}

function logSpotifySearchFailure(payload: Record<string, unknown>) {
  console.error("[Spotify Search] FAILURE", JSON.stringify(payload, null, 2));
}

function safeResponseHeaders(response: Response): Record<string, string> {
  const out: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    const k = key.toLowerCase();
    if (k === "authorization" || k === "set-cookie") return;
    out[key] = value;
  });
  return out;
}

function prettyJsonOrRaw(text: string): string {
  const t = text.trim();
  if (!t) return "(corps vide)";
  try {
    return JSON.stringify(JSON.parse(t), null, 2);
  } catch {
    return t;
  }
}

/** Annulation (changement d’onglet / saisie) : le SDK renvoie souvent `FunctionsFetchError` sans `response`. */
function isAbortUnderlying(reason: unknown): boolean {
  if (reason == null) return false;
  if (reason instanceof Error && reason.name === "AbortError") return true;
  if (typeof reason === "object" && "name" in reason && (reason as { name: string }).name === "AbortError") return true;
  return false;
}

function isCancelledFunctionsInvoke(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return error instanceof FunctionsFetchError && isAbortUnderlying(error.context);
}

function extractEdgeErrorFields(bodyText: string): { core: string; details: string } {
  try {
    const j = JSON.parse(bodyText) as { error?: string; details?: string };
    return { core: (j.error ?? "").trim(), details: (j.details ?? "").trim() };
  } catch {
    return { core: "", details: bodyText.slice(0, 500) };
  }
}

function spotifyStatusFromCore(core: string): number | null {
  const m = core.match(/\((\d{3})\)/);
  return m ? parseInt(m[1], 10) : null;
}

/** Résumé court + diagnostic brut (corps Edge / Spotify) toujours affiché en dessous. */
function headlineForSearchFailure(params: {
  error: unknown;
  response: Response | null | undefined;
  responseBodyText: string;
}): string {
  const { error, response, responseBodyText } = params;
  const name = error instanceof Error ? error.name : "";

  if (error instanceof FunctionsFetchError || name === "FunctionsFetchError") {
    return "Problème de connexion. Vérifie internet.";
  }
  if (error instanceof FunctionsRelayError || name === "FunctionsRelayError") {
    return "Erreur relai Supabase vers la fonction Edge.";
  }

  const httpStatus = response?.status ?? 0;
  const { core, details } = extractEdgeErrorFields(responseBodyText);
  const spotifyStatus = spotifyStatusFromCore(core);

  if (core.includes("MISSING_SPOTIFY_ENV") || core.includes("Missing Spotify secrets")) {
    return "Connexion Spotify requise.";
  }

  const authish =
    httpStatus === 401 ||
    httpStatus === 403 ||
    spotifyStatus === 401 ||
    spotifyStatus === 403;
  if (authish) {
    return "Connexion Spotify expirée. Reconnecte-toi.";
  }

  const rate =
    httpStatus === 429 || spotifyStatus === 429 || core.includes("(429)") || details.includes("429");
  if (rate) {
    return "Trop de recherches Spotify. Réessaie dans quelques secondes.";
  }

  const serverish =
    httpStatus >= 500 ||
    spotifyStatus === 502 ||
    spotifyStatus === 503 ||
    spotifyStatus === 504;
  if (serverish) {
    return "Spotify est temporairement indisponible.";
  }

  if (core.length > 0) return core.length > 200 ? `${core.slice(0, 200)}…` : core;

  return error instanceof Error && error.message ? error.message : "Échec recherche (cause inconnue).";
}

type SpotifySearchOutcome =
  | { ok: true; tracks: SpotifyTrack[] }
  | { ok: false; aborted: true }
  | { ok: false; headline: string; diagnostic: string };

function isSpotifySearchAborted(out: SpotifySearchOutcome): out is { ok: false; aborted: true } {
  return out.ok === false && "aborted" in out && out.aborted === true;
}

async function runSpotifySearch(q: string, signal: AbortSignal): Promise<SpotifySearchOutcome> {
  const endpoint = buildSpotifySearchEndpoint(q);
  const queryStr = `q=${encodeURIComponent(q)}`;

  console.log("[Spotify Search]", {
    phase: "client_invoke",
    query: q,
    edgeEndpoint: endpoint,
    note:
      "Pas de token Spotify dans l’app : il est demandé sur l’Edge Function (accounts.spotify.com) puis utilisé en Authorization: Bearer … pour https://api.spotify.com/v1/search — voir logs Supabase → Functions → spotify-search.",
  });

  try {
    const { data, error, response } = await supabase.functions.invoke(`spotify-search?${queryStr}`, {
      method: "GET",
      signal,
    });

    let responseBodyText = "";
    if (response) {
      try {
        responseBodyText = await response.clone().text();
      } catch {
        responseBodyText = "";
      }
    }

    if (error) {
      if (isCancelledFunctionsInvoke(error, signal)) {
        return { ok: false, aborted: true };
      }

      const headers = response ? safeResponseHeaders(response) : {};
      let parsedDebug: unknown = null;
      try {
        const j = JSON.parse(responseBodyText) as { debug?: unknown };
        parsedDebug = j.debug ?? null;
      } catch {
        /* ignore */
      }

      logSpotifySearchFailure({
        phase: response ? "edge_non_ok_or_sdk" : "edge_or_transport_error",
        edgeEndpoint: endpoint,
        query: q,
        httpStatus: response?.status ?? null,
        statusText: response?.statusText ?? null,
        responseHeaders: headers,
        responseBodyRaw: responseBodyText || "(empty)",
        responseBodyPretty: prettyJsonOrRaw(responseBodyText),
        edgeDebug: parsedDebug,
        sdkErrorName: error instanceof Error ? error.name : typeof error,
        sdkErrorMessage: error instanceof Error ? error.message : String(error),
      });

      const diagnostic = [
        `HTTP ${response?.status ?? "?"} ${response?.statusText ?? ""}`.trim(),
        "",
        "— Corps brut (Edge / Spotify) —",
        prettyJsonOrRaw(responseBodyText),
      ].join("\n");

      return {
        ok: false,
        headline: headlineForSearchFailure({ error, response, responseBodyText }),
        diagnostic,
      };
    }

    const tracks = ((data as { results?: SpotifyTrack[] } | null)?.results ?? []) as SpotifyTrack[];
    console.log("[Spotify Search] OK", { edgeEndpoint: endpoint, query: q, count: tracks.length });
    return { ok: true, tracks };
  } catch (e) {
    if (signal.aborted || isAbortUnderlying(e)) {
      return { ok: false, aborted: true };
    }
    logSpotifySearchFailure({
      phase: "client_exception",
      edgeEndpoint: endpoint,
      query: q,
      thrown: e instanceof Error ? e.message : String(e),
      stack: e instanceof Error ? e.stack : undefined,
    });
    return {
      ok: false,
      headline: "Problème de connexion. Vérifie internet.",
      diagnostic: e instanceof Error ? e.message : String(e),
    };
  }
}

function markTracksResolving(tracks: SpotifyTrack[]): SpotifyTrack[] {
  return tracks.map((t) => ({
    ...t,
    preview_resolving: !normalizeHttpPreviewUrl(t.preview_url),
    preview_status: normalizeHttpPreviewUrl(t.preview_url) ? ("found" as const) : t.preview_status,
  }));
}

function mergeResolverIntoTrack(t: SpotifyTrack, r: ResolveTrackPreviewOutput): SpotifyTrack {
  const existing = normalizeHttpPreviewUrl(t.preview_url);
  const resolved =
    r.status === "found"
      ? normalizeHttpPreviewUrl(r.finalPreviewUrl ?? r.previewUrl) ?? existing
      : existing;

  if (!resolved) {
    return {
      ...t,
      preview_url: null,
      preview_source: null,
      preview_confidence: r.confidence,
      preview_status: r.status,
      preview_resolving: false,
    };
  }

  return {
    ...t,
    preview_url: resolved,
    preview_source:
      r.source ??
      inferPreviewSourceFromUrl(resolved) ??
      (existing ? inferPreviewSourceFromUrl(existing) : null),
    preview_confidence: r.confidence,
    preview_status: "found",
    preview_resolving: false,
  };
}

async function enrichTracksWithPreviewResolver(
  tracks: SpotifyTrack[],
  signal: AbortSignal,
  onProgress?: (updated: SpotifyTrack[]) => void
): Promise<SpotifyTrack[]> {
  if (!tracks.length) return tracks;
  let current = markTracksResolving(tracks);
  onProgress?.(current);

  const inputs = current.map((t) => ({
    spotifyId: t.track_id,
    title: t.track_title,
    artist: t.track_artist,
    album: t.album_name ?? undefined,
    durationMs: t.duration_ms ?? undefined,
    spotifyPreviewUrl: t.preview_url,
    spotifyExternalUrl: t.spotify_url ?? undefined,
  }));

  await resolveTrackPreviewBatch(inputs, {
    signal,
    concurrency: 3,
    country: "FR",
    onTrackResolved: (index, output) => {
      current = current.map((t, i) => (i === index ? mergeResolverIntoTrack(t, output) : t));
      onProgress?.([...current]);
    },
  });

  return current;
}

function MoodsStrip({
  selectedMood,
  onSelectMood,
}: {
  selectedMood: string | null;
  onSelectMood: (id: string) => void;
}) {
  return (
    <View style={styles.moodRowBottom}>
      {MOODS.map((m) => {
        const sel = selectedMood === m.id;
        return (
          <Pressable key={m.id} onPress={() => onSelectMood(m.id)} style={styles.moodPressBottom}>
            {sel ? (
              <LinearGradient colors={PASTEL_GRADIENT} style={styles.moodBottomRing}>
                <View style={styles.moodBottomInner}>
                  <Ionicons name={m.icon} size={24} color={JAM.text.primary} />
                  <Text style={styles.moodBottomLabel} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {m.label}
                  </Text>
                </View>
              </LinearGradient>
            ) : (
              <View style={styles.moodBottomPlain}>
                <Ionicons name={m.icon} size={24} color={JAM.text.primary} />
                <Text style={styles.moodBottomLabelMuted} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                  {m.label}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function SelectTrackScreen() {
  runTrackPreviewUrlDevSelfCheckOnce();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{
    imageUri?: string;
    mode?: string;
    playlistId?: string;
    dailyPromptDate?: string;
    dailyPromptIndex?: string;
    publishKind?: string;
    publishMediaType?: string;
    afterTrackPath?: string;
    /** Créer → retour pour changer de musique : entrée gauche→droite. */
    jamSelectEntry?: string;
  }>();

  const slideInFromLeft = params.jamSelectEntry === "changeMusic";

  useLayoutEffect(() => {
    navigation.setOptions({
      animation: slideInFromLeft ? "slide_from_left" : "default",
    });
  }, [navigation, slideInFromLeft]);

  const imageUri = params.imageUri ?? "";
  const playlistOnly = params.mode === "playlist";
  const playlistIdParam =
    typeof params.playlistId === "string" && params.playlistId.length > 0
      ? params.playlistId
      : undefined;

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SpotifyTrack[]>([]);
  const [searchPhase, setSearchPhase] = useState<SearchUiState>("idle");
  const [errorHeadline, setErrorHeadline] = useState<string | null>(null);
  const [errorDiagnostic, setErrorDiagnostic] = useState<string | null>(null);

  const soundRef = useRef<Audio.Sound | null>(null);
  const previewActiveIdRef = useRef<string | null>(null);
  const lastPlayingRef = useRef(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const enrichAbortRef = useRef<AbortController | null>(null);

  const [previewActiveId, setPreviewActiveId] = useState<string | null>(null);
  const [previewIsPlaying, setPreviewIsPlaying] = useState(false);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [discoverTab, setDiscoverTab] = useState<DiscoverTab>("foryou");
  const [seedTracks, setSeedTracks] = useState<SpotifyTrack[]>([]);
  const [seedLoading, setSeedLoading] = useState(false);
  const [selectedMood, setSelectedMood] = useState<string | null>("romantic");

  useEffect(() => {
    void Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });
  }, []);

  useEffect(() => {
    return () => {
      const s = soundRef.current;
      soundRef.current = null;
      previewActiveIdRef.current = null;
      if (s) void s.unloadAsync().catch(() => {});
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        const s = soundRef.current;
        soundRef.current = null;
        previewActiveIdRef.current = null;
        lastPlayingRef.current = false;
        if (s) void s.unloadAsync().catch(() => {});
        setPreviewActiveId(null);
        setPreviewIsPlaying(false);
        setPreviewLoadingId(null);
      };
    }, [])
  );

  const applySearchOutcome = useCallback(
    (
      out:
        | { ok: true; tracks: SpotifyTrack[] }
        | { ok: false; headline: string; diagnostic: string }
    ) => {
      if (out.ok) {
        setResults(out.tracks);
        setErrorHeadline(null);
        setErrorDiagnostic(null);
        setSearchPhase(out.tracks.length > 0 ? "results" : "empty");
      } else {
        setResults([]);
        setErrorHeadline(out.headline);
        setErrorDiagnostic(out.diagnostic);
        setSearchPhase("error");
      }
    },
    []
  );

  const runSearchWithQuery = useCallback(
    async (q: string, signal: AbortSignal) => {
      const out = await runSpotifySearch(q, signal);
      if (signal.aborted) return;
      if (isSpotifySearchAborted(out)) return;
      if (!out.ok) {
        applySearchOutcome(out);
        return;
      }

      applySearchOutcome({ ok: true, tracks: markTracksResolving(out.tracks) });

      enrichAbortRef.current?.abort();
      const enrichAc = new AbortController();
      enrichAbortRef.current = enrichAc;

      try {
        const enriched = await enrichTracksWithPreviewResolver(out.tracks, enrichAc.signal, (updated) => {
          if (!enrichAc.signal.aborted) applySearchOutcome({ ok: true, tracks: updated });
        });
        if (!enrichAc.signal.aborted) {
          applySearchOutcome({ ok: true, tracks: enriched });
        }
      } catch (e) {
        if (__DEV__) {
          console.warn("[select-track] preview enrich failed", e);
        }
      }
    },
    [applySearchOutcome]
  );

  const handleRetry = useCallback(() => {
    const q = query.trim();
    if (q.length < MIN_QUERY_LENGTH) return;
    searchAbortRef.current?.abort();
    const ac = new AbortController();
    searchAbortRef.current = ac;
    setSearchPhase("loading");
    setErrorHeadline(null);
    setErrorDiagnostic(null);
    void runSearchWithQuery(q, ac.signal);
  }, [query, runSearchWithQuery]);

  useEffect(() => {
    const q = query.trim();
    searchAbortRef.current?.abort();

    if (q.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setErrorHeadline(null);
      setErrorDiagnostic(null);
      setSearchPhase("idle");
      return;
    }

    const ac = new AbortController();
    searchAbortRef.current = ac;
    setSearchPhase("loading");
    setErrorHeadline(null);
    setErrorDiagnostic(null);

    const timeout = setTimeout(() => {
      void runSearchWithQuery(q, ac.signal);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timeout);
      ac.abort();
    };
  }, [query, runSearchWithQuery]);

  useEffect(() => {
    if (playlistOnly) return;
    const q = query.trim();
    if (q.length >= MIN_QUERY_LENGTH) {
      setSeedLoading(false);
      return;
    }
    let cancelled = false;
    const ac = new AbortController();
    const moodSuffix =
      selectedMood === "chill"
        ? " chill"
        : selectedMood === "energetic"
          ? " dance upbeat"
          : selectedMood === "romantic"
            ? " romantic love"
            : selectedMood === "dark"
              ? " dark atmospheric"
              : "";
    const qSeed = `${SEED_BY_TAB[discoverTab]}${moodSuffix}`.trim();
    setSeedLoading(true);
    void (async () => {
      try {
        const out = await runSpotifySearch(qSeed, ac.signal);
        if (cancelled || ac.signal.aborted) return;
        if (isSpotifySearchAborted(out)) return;
        if (out.ok) {
          const slice = markTracksResolving(out.tracks.slice(0, 18));
          setSeedTracks(slice);
          setSeedLoading(false);

          enrichAbortRef.current?.abort();
          const enrichAc = new AbortController();
          enrichAbortRef.current = enrichAc;
          try {
            const enriched = await enrichTracksWithPreviewResolver(slice, enrichAc.signal, (updated) => {
              if (!cancelled && !enrichAc.signal.aborted) setSeedTracks(updated);
            });
            if (!cancelled && !enrichAc.signal.aborted) setSeedTracks(enriched);
          } catch {
            /* garde la liste Spotify */
          }
        } else {
          setSeedTracks([]);
        }
      } finally {
        if (!cancelled) setSeedLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      ac.abort();
      enrichAbortRef.current?.abort();
    };
  }, [discoverTab, selectedMood, playlistOnly, query]);

  async function select(track: SpotifyTrack) {
    if (playlistOnly) {
      try {
        let pid = playlistIdParam;
        if (!pid) {
          const lists = await fetchMyPlaylists();
          pid =
            lists.find((l) => l.name === "Principal")?.id ?? lists[0]?.id ?? undefined;
        }
        if (!pid) {
          Alert.alert(
            "Playlist",
            "Aucune playlist trouvée. Mets à jour Supabase (migration playlists) puis réessaie."
          );
          return;
        }
        await addToMyPlaylist({
          trackId: track.track_id,
          trackTitle: track.track_title,
          trackArtist: track.track_artist,
          playlistId: pid,
          trackPreviewUrl: normalizeHttpPreviewUrl(track.preview_url),
          trackCoverUrl: track.cover_url?.trim() ? track.cover_url.trim() : null,
        });
        router.back();
      } catch (e: any) {
        Alert.alert("Playlist", e?.message ?? "Impossible d’ajouter le titre.");
      }
      return;
    }

    const nextCapture = sanitizeAfterTrackPath(
      typeof params.afterTrackPath === "string" ? params.afterTrackPath : undefined
    );
    const img = (params.imageUri ?? "").trim();

    const previewNorm = normalizeHttpPreviewUrl(track.preview_url);
    const snippet =
      track.audio_snippet ??
      (await loadAudioSnippet(track.track_id).catch(() => null));
    setTrackPreviewSelectionBridge({
      trackId: track.track_id,
      trackTitle: track.track_title,
      trackArtist: track.track_artist,
      trackPreviewUrl: previewNorm,
      trackCoverUrl: track.cover_url?.trim() ? track.cover_url.trim() : null,
      audioSnippet: snippet,
    });
    if (__DEV__) {
      console.log("[select-track][preview]", {
        trackId: track.track_id,
        title: track.track_title,
        previewUrl: previewNorm?.slice(0, 80) ?? null,
        source: previewNorm ? "edge_search_row" : "none",
      });
    }

    /** Toujours revenir sur l’onglet Créer (aperçu photo + musique), comme quand la musique est choisie en premier. */
    router.replace({
      pathname: nextCapture as never,
      params: {
        imageUri: img.length > 0 ? img : "",
        trackId: track.track_id,
        trackTitle: track.track_title,
        trackArtist: track.track_artist,
        trackPreviewUrl: previewNorm ?? "",
        trackCoverUrl: track.cover_url ?? "",
        trackSnippetStart: snippet ? String(snippet.startTime) : "",
        trackSnippetEnd: snippet ? String(snippet.endTime) : "",
        trackSnippetSource: snippet?.source ?? "",
        dailyPromptDate: params.dailyPromptDate ?? "",
        dailyPromptIndex: params.dailyPromptIndex ?? "",
        publishKind: params.publishKind ?? "",
        publishMediaType: params.publishMediaType ?? "image",
      },
    });
  }

  const togglePreview = useCallback(async (track: SpotifyTrack) => {
    const url = normalizeHttpPreviewUrl(track.preview_url);
    if (!url) {
      if (__DEV__) {
        console.log("[select-track][preview_hidden]", {
          trackId: track.track_id,
          title: track.track_title,
          rawPreview: track.preview_url,
          reason: "invalid_or_empty_preview_url",
        });
      }
      Alert.alert("Pas de preview", "Pas d’extrait 30s pour ce titre.");
      return;
    }

    if (soundRef.current && previewActiveIdRef.current === track.track_id) {
      const s = soundRef.current;
      const st = await s.getStatusAsync();
      if (!st.isLoaded) return;
      if (st.isPlaying) {
        await s.pauseAsync();
        lastPlayingRef.current = false;
        setPreviewIsPlaying(false);
      } else {
        await s.playAsync();
        lastPlayingRef.current = true;
        setPreviewIsPlaying(true);
      }
      return;
    }

    setPreviewLoadingId(track.track_id);
    setPreviewIsPlaying(false);
    lastPlayingRef.current = false;
    previewActiveIdRef.current = null;
    setPreviewActiveId(null);

    const prev = soundRef.current;
    soundRef.current = null;
    if (prev) {
      try {
        await prev.stopAsync();
      } catch {
        /* ignore */
      }
    }

    try {
      const { sound: newSound } = await Audio.Sound.createAsync(
        { uri: url },
        {
          shouldPlay: true,
          progressUpdateIntervalMillis: 200,
          volume: 1,
        }
      );

      newSound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        setPreviewLoadingId((id) => (id === track.track_id ? null : id));
        const playing = !!status.isPlaying;
        if (playing !== lastPlayingRef.current) {
          lastPlayingRef.current = playing;
          setPreviewIsPlaying(playing);
        }
        if (status.didJustFinish) {
          void newSound.unloadAsync().catch(() => {});
          if (soundRef.current === newSound) soundRef.current = null;
          previewActiveIdRef.current = null;
          setPreviewActiveId(null);
          setPreviewIsPlaying(false);
          lastPlayingRef.current = false;
        }
      });

      soundRef.current = newSound;
      previewActiveIdRef.current = track.track_id;
      setPreviewActiveId(track.track_id);
      setPreviewIsPlaying(true);
      lastPlayingRef.current = true;
      if (prev) void prev.unloadAsync().catch(() => {});
    } catch {
      previewActiveIdRef.current = null;
      setPreviewActiveId(null);
      setPreviewIsPlaying(false);
      setPreviewLoadingId(null);
      if (prev) void prev.unloadAsync().catch(() => {});
    }
  }, []);

  const listExtraData = `${previewActiveId}|${previewIsPlaying}|${previewLoadingId}|${results.map((t) => `${t.track_id}:${t.preview_url ?? ""}:${t.preview_resolving}:${t.preview_status}`).join(";")}|${seedTracks.map((t) => `${t.track_id}:${t.preview_url ?? ""}:${t.preview_resolving}:${t.preview_status}`).join(";")}`;

  const previewPlayingTrack = useMemo(() => {
    if (!previewActiveId) return null;
    const pool = [...results, ...seedTracks];
    return pool.find((t) => t.track_id === previewActiveId) ?? null;
  }, [previewActiveId, results, seedTracks]);

  const renderItem = useCallback(
    ({ item }: { item: SpotifyTrack }) => {
      const isThisPreview = previewActiveId === item.track_id;
      const showPause = isThisPreview && previewIsPlaying;
      const isLoading = previewLoadingId === item.track_id;
      const hasPreview = !!normalizeHttpPreviewUrl(item.preview_url);
      const isResolving = !!item.preview_resolving;
      const isAmbiguous = item.preview_status === "ambiguous";

      return (
        <View style={styles.row}>
          <Pressable onPress={() => void select(item)} style={styles.rowMain}>
            {item.cover_url ? (
              <Image source={{ uri: item.cover_url }} style={styles.cover} contentFit="cover" />
            ) : (
              <View style={[styles.cover, styles.coverPlaceholder]}>
                <Ionicons name="musical-notes" size={22} color={TEXT_MUTED} />
              </View>
            )}
            <View style={styles.rowTextCol}>
              <Text style={styles.track} numberOfLines={1}>
                {item.track_title}
              </Text>
              <Text style={styles.artist} numberOfLines={1}>
                {item.track_artist}
              </Text>
            </View>
          </Pressable>

          <View style={styles.rowRight}>
            {hasPreview ? (
              <Pressable
                onPress={() => void togglePreview(item)}
                style={styles.playWrap}
                hitSlop={8}
                accessibilityLabel={showPause ? "Pause" : "Écouter l’extrait"}
              >
                <View style={[styles.playBtn, isThisPreview && styles.playBtnActive]}>
                  {isLoading ? (
                    <ActivityIndicator color={JAM.text.primary} size="small" />
                  ) : (
                    <Ionicons
                      name={showPause ? "pause" : "play"}
                      size={18}
                      color={JAM.text.primary}
                    />
                  )}
                </View>
              </Pressable>
            ) : isResolving ? (
              <View style={styles.resolvingCol}>
                <ActivityIndicator color={TEXT_MUTED} size="small" />
                <Text style={styles.resolvingText}>Recherche d’extrait…</Text>
              </View>
            ) : isAmbiguous ? (
              <View style={styles.unavailableCol}>
                <Text style={styles.ambiguousText}>Extrait à confirmer</Text>
                {item.spotify_url || item.track_id ? (
                  <Pressable
                    onPress={() => void openSpotifyTrack(item.spotify_url ?? item.track_id)}
                    hitSlop={6}
                    accessibilityLabel="Écouter sur Spotify"
                  >
                    <Text style={styles.spotifyLink}>Écouter sur Spotify</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={styles.unavailableCol}>
                <Text style={styles.noPreviewText}>Extrait indisponible</Text>
                {item.spotify_url || item.track_id ? (
                  <Pressable
                    onPress={() => void openSpotifyTrack(item.spotify_url ?? item.track_id)}
                    hitSlop={6}
                    accessibilityLabel="Écouter sur Spotify"
                  >
                    <Text style={styles.spotifyLink}>Écouter sur Spotify</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>
        </View>
      );
    },
    [previewActiveId, previewIsPlaying, previewLoadingId, togglePreview, select]
  );

  const qTrim = query.trim();
  const showMinLengthHint =
    searchPhase === "idle" && qTrim.length > 0 && qTrim.length < MIN_QUERY_LENGTH;
  const showDiscover = !playlistOnly && qTrim.length < MIN_QUERY_LENGTH;
  const showSearchResults = qTrim.length >= MIN_QUERY_LENGTH && searchPhase === "results" && results.length > 0;
  const showSearchLoading = qTrim.length >= MIN_QUERY_LENGTH && searchPhase === "loading";
  const showSearchEmpty = qTrim.length >= MIN_QUERY_LENGTH && searchPhase === "empty";
  const showSearchError = qTrim.length >= MIN_QUERY_LENGTH && searchPhase === "error" && errorHeadline;

  const bottomReserve = !playlistOnly ? 228 + insets.bottom : 16;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.headerIconBtn, { opacity: pressed ? 0.75 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={playlistOnly ? "Retour" : "Fermer"}
          >
            <Ionicons
              name={playlistOnly ? "chevron-back" : "close"}
              size={26}
              color={JAM.text.primary}
            />
          </Pressable>

          <View style={styles.headerTitleWrap}>
            <Text style={styles.titleCenter} numberOfLines={1}>
              {playlistOnly ? "Ajouter à ta playlist" : "Ajouter une musique"}
            </Text>
          </View>
          <View style={{ width: 44 }} />
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={TEXT_MUTED} style={{ marginRight: 10 }} />
          <TextInput
            placeholder="Rechercher un morceau, un artiste…"
            placeholderTextColor={TEXT_MUTED}
            value={query}
            onChangeText={setQuery}
            style={styles.searchInput}
          />
        </View>

        {showMinLengthHint ? (
          <Text style={styles.hint}>
            Tape au moins {MIN_QUERY_LENGTH} caractères pour lancer la recherche.
          </Text>
        ) : null}

        {showSearchError ? (
          <View style={styles.errorBlock}>
            <Text style={styles.errorTitle}>Erreur Spotify</Text>
            <Text style={styles.errorBody}>{errorHeadline}</Text>
            {errorDiagnostic ? (
              <ScrollView style={styles.diagnosticScroll} nestedScrollEnabled>
                <Text selectable style={styles.diagnosticText}>
                  {errorDiagnostic}
                </Text>
              </ScrollView>
            ) : null}
            <Pressable onPress={handleRetry} style={styles.retryBtn} accessibilityLabel="Réessayer la recherche">
              <Text style={styles.retryBtnText}>Réessayer</Text>
            </Pressable>
          </View>
        ) : null}

        {showSearchLoading ? (
          <View style={styles.loadingBlock}>
            <ActivityIndicator color={JAM.text.primary} />
            <Text style={styles.loadingLabel}>Recherche…</Text>
          </View>
        ) : null}

        {showSearchEmpty ? (
          <Text style={styles.empty}>Aucun résultat pour « {qTrim} »</Text>
        ) : null}

        {showSearchResults ? (
          <FlatList
            style={{ flex: 1 }}
            data={results}
            keyExtractor={(t) => t.track_id}
            extraData={listExtraData}
            removeClippedSubviews
            windowSize={7}
            initialNumToRender={12}
            maxToRenderPerBatch={16}
            updateCellsBatchingPeriod={50}
            contentContainerStyle={{ paddingBottom: bottomReserve }}
            renderItem={renderItem}
          />
        ) : null}

        {playlistOnly && qTrim.length === 0 ? (
          <View style={styles.playlistHintWrap}>
            <Text style={styles.playlistHint}>
              Recherche un titre ou un artiste pour l’ajouter à ta playlist (au moins {MIN_QUERY_LENGTH}{" "}
              lettres).
            </Text>
          </View>
        ) : null}

        {showDiscover ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: bottomReserve }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabRow}
            >
              {DISCOVER_TABS.map((t) => {
                const active = discoverTab === t.id;
                return (
                  <Pressable key={t.id} onPress={() => setDiscoverTab(t.id)} style={styles.tabItem}>
                    <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
                    {active ? <LinearGradient colors={PASTEL_GRADIENT} style={styles.tabUnderline} /> : (
                      <View style={styles.tabUnderlinePlaceholder} />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Recommandé</Text>
              <Pressable hitSlop={8}>
                <Text style={styles.seeAll}>Voir tout</Text>
              </Pressable>
            </View>

            {seedLoading ? (
              <View style={styles.seedLoading}>
                <ActivityIndicator color={JAM.text.primary} />
              </View>
            ) : (
              seedTracks.map((item) => (
                <View key={item.track_id}>{renderItem({ item })}</View>
              ))
            )}
          </ScrollView>
        ) : null}

        {!playlistOnly ? (
          <View style={[styles.bottomDock, { paddingBottom: 6 + insets.bottom }]}>
            {previewPlayingTrack ? (
              <LinearGradient colors={PASTEL_GRADIENT} style={styles.miniPlayerRing}>
                <Pressable
                  onPress={() => void togglePreview(previewPlayingTrack)}
                  style={styles.miniPlayerInner}
                >
                  {previewPlayingTrack.cover_url ? (
                    <Image
                      source={{ uri: previewPlayingTrack.cover_url }}
                      style={styles.miniCover}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={[styles.miniCover, styles.coverPlaceholder]}>
                      <Ionicons name="musical-notes" size={18} color={TEXT_MUTED} />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.miniTitle} numberOfLines={1}>
                      {previewPlayingTrack.track_title}
                    </Text>
                    <Text style={styles.miniArtist} numberOfLines={1}>
                      {previewPlayingTrack.track_artist}
                    </Text>
                  </View>
                  <Ionicons
                    name={previewIsPlaying ? "pause-circle" : "play-circle"}
                    size={36}
                    color={JAM.text.primary}
                  />
                </Pressable>
              </LinearGradient>
            ) : null}

            <Text style={styles.ambiencesDockTitle}>Ambiances</Text>
            <MoodsStrip
              selectedMood={selectedMood}
              onSelectMood={(id) => setSelectedMood((cur) => (cur === id ? null : id))}
            />
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  container: { flex: 1, backgroundColor: CANVAS, paddingHorizontal: 16, paddingTop: 4 },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  titleCenter: {
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: JAM.text.primary,
    textAlign: "center",
  },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: CARD,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 12 : 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    color: JAM.text.primary,
    fontSize: 16,
    fontWeight: "500",
    paddingVertical: 0,
  },

  tabRow: {
    gap: 20,
    paddingVertical: 4,
    paddingRight: 16,
    marginBottom: 8,
  },
  tabItem: { alignItems: "center", paddingBottom: 6 },
  tabLabel: { color: TEXT_MUTED, fontSize: 14, fontWeight: "600" },
  tabLabelActive: { color: JAM.text.primary },
  tabUnderline: { height: 3, width: "100%", borderRadius: 2, marginTop: 6 },
  tabUnderlinePlaceholder: { height: 3, marginTop: 6, opacity: 0 },

  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    marginBottom: 10,
  },
  sectionTitle: { color: JAM.text.primary, fontWeight: "700", fontSize: 16 },
  seeAll: { color: "#FF4FDB", fontSize: 14, fontWeight: "600" },

  seedLoading: { paddingVertical: 28, alignItems: "center" },

  ambiencesDockTitle: {
    color: JAM.text.primary,
    fontWeight: "700",
    fontSize: 14,
    marginBottom: 10,
    textAlign: "center",
    width: "100%",
  },
  moodRowBottom: {
    flexDirection: "row",
    width: "100%",
    justifyContent: "space-between",
    alignItems: "stretch",
    gap: 8,
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
  moodPressBottom: {
    flex: 1,
    minWidth: 0,
  },
  moodBottomRing: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 16,
    padding: 2,
  },
  moodBottomInner: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: CARD,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 2,
  },
  moodBottomPlain: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 16,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 2,
  },
  moodBottomLabel: {
    color: JAM.text.secondary,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
  },
  moodBottomLabelMuted: {
    color: TEXT_MUTED,
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
  },

  hint: {
    color: TEXT_MUTED,
    fontSize: 13,
    marginBottom: 12,
    textAlign: "center",
  },

  loadingBlock: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
    gap: 10,
  },
  loadingLabel: { color: TEXT_MUTED, fontSize: 14 },

  errorBlock: {
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    marginBottom: 12,
  },
  errorTitle: {
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 16,
    marginBottom: 8,
  },
  errorBody: {
    color: TEXT_MUTED,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  diagnosticScroll: {
    maxHeight: 220,
    marginBottom: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: "rgba(0,0,0,0.35)",
    padding: 10,
  },
  diagnosticText: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 11,
    lineHeight: 16,
    color: "rgba(255,255,255,0.85)",
  },
  retryBtn: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: BORDER_SUB,
  },
  retryBtnText: { color: JAM.text.primary, fontWeight: "700", fontSize: 15 },

  row: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_SUB,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  rowTextCol: { flex: 1, minWidth: 0 },
  rowRight: {
    justifyContent: "center",
    alignItems: "flex-end",
    alignSelf: "stretch",
    paddingLeft: 8,
  },
  noPreviewText: {
    color: "rgba(255,255,255,0.38)",
    fontSize: 11,
    fontWeight: "700",
    textAlign: "right",
  },
  resolvingCol: { alignItems: "flex-end", gap: 6, maxWidth: 120 },
  resolvingText: {
    color: "rgba(255,255,255,0.48)",
    fontSize: 10,
    fontWeight: "700",
    textAlign: "right",
  },
  unavailableCol: { alignItems: "flex-end", gap: 4, maxWidth: 130 },
  ambiguousText: {
    color: "rgba(255,200,120,0.85)",
    fontSize: 10,
    fontWeight: "700",
    textAlign: "right",
  },
  spotifyLink: {
    color: "rgba(120,220,160,0.9)",
    fontSize: 10,
    fontWeight: "700",
    textAlign: "right",
  },
  cover: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: CARD,
  },
  coverPlaceholder: { alignItems: "center", justifyContent: "center" },
  track: { fontWeight: "600", color: JAM.text.primary, letterSpacing: -0.2, fontSize: 16 },
  artist: { color: TEXT_MUTED, marginTop: 3, fontSize: 14 },

  playWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER_SUB,
  },
  playBtnActive: {
    borderColor: "rgba(251,113,133,0.5)",
  },

  empty: { color: TEXT_MUTED, paddingVertical: 20, textAlign: "center", fontSize: 15 },

  bottomDock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingBottom: 8,
    paddingTop: 10,
    backgroundColor: CANVAS,
    borderTopWidth: 1,
    borderTopColor: BORDER_SUB,
  },
  miniPlayerRing: {
    borderRadius: 18,
    padding: 2,
    marginBottom: 10,
  },
  miniPlayerInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: CARD,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  miniCover: { width: 44, height: 44, borderRadius: 10 },
  miniTitle: { color: JAM.text.primary, fontWeight: "700", fontSize: 15 },
  miniArtist: { color: TEXT_MUTED, fontSize: 13, marginTop: 2 },

  playlistHintWrap: {
    flex: 1,
    justifyContent: "center",
    paddingBottom: 48,
    paddingHorizontal: 8,
  },
  playlistHint: {
    color: TEXT_MUTED,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
});
