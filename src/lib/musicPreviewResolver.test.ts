import { afterEach, describe, expect, it, vi } from "vitest";

import {
  baseTitleKey,
  buildItunesSearchQuery,
  clearMusicPreviewCache,
  CONFIDENCE_AMBIGUOUS_MIN,
  CONFIDENCE_FOUND,
  generateItunesSearchQueries,
  getPreviewCacheRecord,
  inferPreviewSourceFromUrl,
  itunesHitMatchesPrimaryArtist,
  matchItunesTrack,
  normalizeMusicText,
  parseArtistsFromCreditLine,
  refreshPreview,
  refreshTrackPreview,
  resolveTrackPreview,
  resolveTrackPreviewBatch,
  scoreToConfidence,
  stripParenthetical,
  type ItunesSearchHit,
} from "@/src/lib/musicPreviewResolver";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearMusicPreviewCache();
});

describe("normalizeMusicText", () => {
  it("retire accents, ponctuation et normalise feat", () => {
    expect(normalizeMusicText("J'aime Bien! (feat. Tayc)")).toMatch(/j\s*aime\s*bien/);
    expect(normalizeMusicText("Été — Remix")).not.toContain("remix");
  });

  it("gère apostrophe typographique", () => {
    expect(normalizeMusicText("l’été")).toBe(normalizeMusicText("l'ete"));
  });
});

describe("generateItunesSearchQueries", () => {
  it("génère artist+titre, titre+artist, sans parenthèses, album", () => {
    const plans = generateItunesSearchQueries({
      title: "My Love (feat. Tayc)",
      artist: "Josman",
      album: "Album X",
    });
    const strategies = plans.map((p) => p.strategy);
    expect(strategies).toContain("artist_title_exact");
    expect(
      strategies.includes("artist_title_no_parens") || strategies.includes("artist_title_normalized")
    ).toBe(true);
    expect(strategies).toContain("artist_title_album");
    expect(plans.some((p) => p.query.includes("Josman") && p.query.includes("My Love"))).toBe(true);
  });

  it("inclut titre seul si assez spécifique", () => {
    const plans = generateItunesSearchQueries({
      title: "Parfum quartier",
      artist: "Jul",
    });
    expect(plans.some((p) => p.strategy === "title_only")).toBe(true);
  });
});

describe("inferPreviewSourceFromUrl", () => {
  it("détecte Spotify CDN", () => {
    expect(inferPreviewSourceFromUrl("https://p.scdn.co/mp3-preview/x")).toBe("spotify");
  });
  it("détecte iTunes audio", () => {
    expect(
      inferPreviewSourceFromUrl("https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/x.m4a")
    ).toBe("itunes");
  });
});

describe("baseTitleKey", () => {
  it("ignore la partie feat entre parenthèses", () => {
    expect(baseTitleKey("Get Lucky (feat. Pharrell Williams and Nile Rodgers)")).toBe(
      baseTitleKey("Get Lucky")
    );
  });
});

describe("stripParenthetical", () => {
  it("retire les parenthèses pour les requêtes", () => {
    expect(stripParenthetical("My Love (feat. Tayc)")).toBe("My Love");
  });
});

describe("buildItunesSearchQuery", () => {
  it("place l’artiste principal avant le titre", () => {
    expect(buildItunesSearchQuery("Intro", "Josman")).toBe("Josman Intro");
    expect(buildItunesSearchQuery("J'aime Bien!", "Josman")).toContain("Josman");
  });
});

describe("parseArtistsFromCreditLine", () => {
  it("extrait tous les artistes d’une collab", () => {
    expect(parseArtistsFromCreditLine("Theodora, Jul")).toEqual(["Theodora", "Jul"]);
    expect(parseArtistsFromCreditLine("Jul feat. Ninho")).toEqual(["Jul", "Ninho"]);
  });
});

describe("scoreToConfidence", () => {
  it("mappe le score brut sur 0–1", () => {
    expect(scoreToConfidence(85)).toBeGreaterThanOrEqual(CONFIDENCE_FOUND);
    expect(scoreToConfidence(65)).toBeGreaterThanOrEqual(CONFIDENCE_AMBIGUOUS_MIN);
    expect(scoreToConfidence(40)).toBeLessThan(CONFIDENCE_AMBIGUOUS_MIN);
  });
});

describe("itunesHitMatchesPrimaryArtist — collabs", () => {
  it("accepte Theodora & Jul pour un crédit Spotify Theodora, Jul", () => {
    const hit: ItunesSearchHit = {
      trackName: "ZOU BISOU",
      artistName: "Theodora & Jul",
      previewUrl: "https://audio-ssl.itunes.apple.com/zou.m4a",
    };
    expect(itunesHitMatchesPrimaryArtist(hit, "Theodora, Jul")).toBe(true);
  });
});

describe("matchItunesTrack", () => {
  const hits: ItunesSearchHit[] = [
    {
      trackName: "Intro",
      artistName: "Josman",
      collectionName: "Album X",
      previewUrl: "https://audio-ssl.itunes.apple.com/fake1.m4a",
      trackTimeMillis: 180_000,
    },
    {
      trackName: "Intro (Remix)",
      artistName: "Josman",
      previewUrl: "https://audio-ssl.itunes.apple.com/fake2.m4a",
      trackTimeMillis: 200_000,
    },
  ];

  it("accepte les titres très courts (ex. XS)", () => {
    const m = matchItunesTrack(
      { title: "XS", artist: "Josman", durationMs: 200_000 },
      [
        {
          trackName: "XS",
          artistName: "Josman",
          previewUrl: "https://audio-ssl.itunes.apple.com/xs.m4a",
          trackTimeMillis: 200_000,
        },
      ]
    );
    expect(m.best?.hit.trackName).toBe("XS");
    expect(m.best?.score).toBeGreaterThanOrEqual(52);
  });

  it("matche ZOU BISOU avec collab", () => {
    const m = matchItunesTrack(
      { title: "ZOU BISOU", artist: "Theodora, Jul", durationMs: 200_000 },
      [
        {
          trackName: "Go",
          artistName: "Theodora",
          previewUrl: "https://audio-ssl.itunes.apple.com/go.m4a",
          trackTimeMillis: 200_000,
        },
        {
          trackName: "ZOU BISOU",
          artistName: "Theodora & Jul",
          previewUrl: "https://audio-ssl.itunes.apple.com/zou.m4a",
          trackTimeMillis: 200_000,
        },
      ]
    );
    expect(m.best?.hit.trackName).toBe("ZOU BISOU");
  });

  it("choisit l’original plutôt que le remix", () => {
    const m = matchItunesTrack(
      { title: "Intro", artist: "Josman", durationMs: 179_000 },
      hits
    );
    expect(m.best?.hit.trackName).toBe("Intro");
  });

  it("rejette un mauvais artiste", () => {
    const m = matchItunesTrack(
      { title: "Hit", artist: "Artist A", durationMs: 200_000 },
      [
        {
          trackName: "Hit",
          artistName: "Wrong Band",
          previewUrl: "https://audio-ssl.itunes.apple.com/z.m4a",
          trackTimeMillis: 200_000,
        },
      ]
    );
    expect(m.best).toBeNull();
  });

  it("pénalise live vs studio", () => {
    const m = matchItunesTrack(
      { title: "Song", artist: "Band", durationMs: 210_000 },
      [
        {
          trackName: "Song (Live)",
          artistName: "Band",
          previewUrl: "https://audio-ssl.itunes.apple.com/live.m4a",
          trackTimeMillis: 210_000,
        },
        {
          trackName: "Song",
          artistName: "Band",
          previewUrl: "https://audio-ssl.itunes.apple.com/studio.m4a",
          trackTimeMillis: 210_000,
        },
      ]
    );
    expect(m.best?.hit.trackName).toBe("Song");
  });

  it("bonus durée proche ±20s", () => {
    const mNear = matchItunesTrack(
      { title: "Track", artist: "Band", durationMs: 200_000 },
      [
        {
          trackName: "Track",
          artistName: "Band",
          previewUrl: "https://audio-ssl.itunes.apple.com/a.m4a",
          trackTimeMillis: 215_000,
        },
      ]
    );
    const mFar = matchItunesTrack(
      { title: "Track", artist: "Band", durationMs: 200_000 },
      [
        {
          trackName: "Track",
          artistName: "Band",
          previewUrl: "https://audio-ssl.itunes.apple.com/b.m4a",
          trackTimeMillis: 400_000,
        },
      ]
    );
    expect((mNear.best?.score ?? 0) > (mFar.best?.score ?? 0)).toBe(true);
  });
});

function stubItunesBody(body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    )
  );
}

describe("resolveTrackPreview", () => {
  it("Spotify preview disponible → found confidence 1", async () => {
    const r = await resolveTrackPreview({
      spotifyId: "abc",
      title: "Test",
      artist: "Artist",
      spotifyPreviewUrl: "https://p.scdn.co/mp3-preview/x",
    });
    expect(r.status).toBe("found");
    expect(r.source).toBe("spotify");
    expect(r.confidence).toBe(1);
  });

  it("iTunes trouvé dès la première requête", async () => {
    stubItunesBody({
      resultCount: 1,
      results: [
        {
          trackName: "Intro",
          artistName: "Josman",
          previewUrl: "https://audio-ssl.itunes.apple.com/intro.m4a",
          trackTimeMillis: 180_000,
        },
      ],
    });
    const r = await resolveTrackPreview({
      spotifyId: "intro-1",
      title: "Intro",
      artist: "Josman",
      durationMs: 180_000,
      spotifyPreviewUrl: null,
    });
    expect(r.status).toBe("found");
    expect(r.source).toBe("itunes");
  });

  it("catalogue artiste quand term search échoue", async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes("entity=musicArtist")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              resultCount: 1,
              results: [{ wrapperType: "artist", artistName: "Josman", artistId: 869303457 }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );
      }
      if (url.includes("lookup?id=869303457")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              resultCount: 1,
              results: [
                {
                  wrapperType: "track",
                  trackName: "Intro",
                  artistName: "Josman",
                  previewUrl: "https://audio-ssl.itunes.apple.com/intro.m4a",
                  trackTimeMillis: 180_000,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ resultCount: 0, results: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const r = await resolveTrackPreview({
      spotifyId: "intro-id",
      title: "Intro",
      artist: "Josman",
      durationMs: 180_000,
      spotifyPreviewUrl: null,
    });
    expect(r.status).toBe("found");
    expect(r.matchedTrack?.trackName).toBe("Intro");
  });

  it("not_found quand iTunes vide", async () => {
    stubItunesBody({ resultCount: 0, results: [] });
    const r = await resolveTrackPreview({
      title: "Unknown Xyz Track",
      artist: "Unknown Yyz Artist",
      spotifyPreviewUrl: null,
    });
    expect(r.status).toBe("not_found");
    expect(r.finalPreviewUrl).toBeNull();
  });

  it("ambiguous quand deux candidats très proches", async () => {
    stubItunesBody({
      resultCount: 2,
      results: [
        {
          trackName: "Same",
          artistName: "Artist",
          previewUrl: "https://audio-ssl.itunes.apple.com/a.m4a",
          trackTimeMillis: 200_000,
        },
        {
          trackName: "Same",
          artistName: "Artist",
          previewUrl: "https://audio-ssl.itunes.apple.com/b.m4a",
          trackTimeMillis: 200_100,
        },
      ],
    });
    const r = await resolveTrackPreview({
      spotifyId: "ambig",
      title: "Same",
      artist: "Artist",
      durationMs: 200_000,
      spotifyPreviewUrl: null,
    });
    expect(["found", "ambiguous"]).toContain(r.status);
    if (r.status === "ambiguous") {
      expect(r.finalPreviewUrl).toBeNull();
      expect(r.confidence).toBeGreaterThanOrEqual(CONFIDENCE_AMBIGUOUS_MIN);
    }
  });
});

describe("cache", () => {
  it("cache hit sur second appel", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            resultCount: 1,
            results: [
              {
                trackName: "Cached",
                artistName: "Artist",
                previewUrl: "https://audio-ssl.itunes.apple.com/c.m4a",
                trackTimeMillis: 200_000,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const input = {
      spotifyId: "cache-hit-id",
      title: "Cached",
      artist: "Artist",
      durationMs: 200_000,
      spotifyPreviewUrl: null,
    };
    await resolveTrackPreview(input);
    await resolveTrackPreview(input);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
    const callsAfterFirst = fetchMock.mock.calls.length;
    await resolveTrackPreview(input);
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
    expect(getPreviewCacheRecord("cache-hit-id")?.status).toBe("found");
  });

  it("refreshPreview invalide le cache", async () => {
    stubItunesBody({ resultCount: 0, results: [] });
    const input = {
      spotifyId: "refresh-id",
      title: "X",
      artist: "Y",
      spotifyPreviewUrl: null,
    };
    await resolveTrackPreview(input);
    expect(getPreviewCacheRecord("refresh-id")?.status).toBe("not_found");
    refreshPreview("refresh-id");
    expect(getPreviewCacheRecord("refresh-id")).toBeNull();
    await refreshTrackPreview(input);
    expect(getPreviewCacheRecord("refresh-id")).not.toBeNull();
  });
});

describe("resolveTrackPreviewBatch", () => {
  it("résout un batch de titres", async () => {
    stubItunesBody({
      resultCount: 1,
      results: [
        {
          trackName: "Batch",
          artistName: "Artist",
          previewUrl: "https://audio-ssl.itunes.apple.com/batch.m4a",
          trackTimeMillis: 200_000,
        },
      ],
    });

    const tracks = Array.from({ length: 5 }, (_, i) => ({
      spotifyId: `batch-${i}`,
      title: `Batch ${i}`,
      artist: "Artist",
      spotifyPreviewUrl: null,
    }));
    const outs = await resolveTrackPreviewBatch(tracks, { concurrency: 3 });
    expect(outs).toHaveLength(5);
    expect(outs.every((o) => o.status === "found" || o.status === "not_found")).toBe(true);
  });

  it("onTrackResolved appelé pour chaque titre", async () => {
    stubItunesBody({ resultCount: 0, results: [] });
    const resolved: number[] = [];
    await resolveTrackPreviewBatch(
      [
        { spotifyId: "a", title: "A", artist: "X", spotifyPreviewUrl: null },
        { spotifyId: "b", title: "B", artist: "Y", spotifyPreviewUrl: null },
      ],
      {
        concurrency: 2,
        onTrackResolved: (i) => resolved.push(i),
      }
    );
    expect(resolved.sort()).toEqual([0, 1]);
  });
});
