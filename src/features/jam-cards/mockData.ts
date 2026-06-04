import type {
  FeedKind,
  JamMusicCardData,
  JamPlaylistPreview,
  JamProfileUser,
} from "@/src/features/jam-cards/types";

const IMG = (id: string) => `https://images.unsplash.com/photo-${id}?w=900&q=80&auto=format&fit=crop`;

export const MOCK_PROFILE: JamProfileUser = {
  id: "me-1",
  displayName: "Léa",
  handle: "lea_jams",
  bio: "Cartes nocturnes · indie & électronique",
  avatarUrl: IMG("1494790108377-be9c29b29330"),
  isCreator: false,
  cardCount: 12,
  favoriteGenres: ["Indie", "Electronica", "R&B"],
};

export const MOCK_CREATOR_PROFILE: JamProfileUser = {
  id: "creator-1",
  displayName: "Niko Beats",
  handle: "nikobeats",
  bio: "Producteur · cartes originales uniquement",
  avatarUrl: IMG("1507003211169-0a1dd7228f2d"),
  isCreator: true,
  cardCount: 34,
  favoriteGenres: ["House", "Lo-fi", "Ambient"],
};

export const MOCK_PLAYLISTS: JamPlaylistPreview[] = [
  {
    id: "pl-1",
    name: "3h du mat",
    coverUrl: IMG("1514525253161-7a46d19cd819"),
    trackCount: 28,
    mood: "Nocturne",
  },
  {
    id: "pl-2",
    name: "Après la pluie",
    coverUrl: IMG("1470225620780-dba8ba162b59"),
    trackCount: 16,
    mood: "Chill",
  },
  {
    id: "pl-3",
    name: "Sprint créatif",
    coverUrl: IMG("1511379938547-c1a69444049a"),
    trackCount: 41,
    mood: "Focus",
  },
];

export const MOCK_CARDS: JamMusicCardData[] = [
  {
    id: "c-1",
    feeds: ["friends", "global"],
    origin: "fan_share",
    imageUrl: IMG("1511671782779-c97d3d27a1d4"),
    albumCoverUrl: IMG("1514525253161-7a46d19cd819"),
    trackTitle: "Midnight Static",
    artistName: "Velvet Echo",
    trackMeta: { genre: "Indie", year: 2024, durationLabel: "3:42" },
    caption: "Ce morceau sent la ville après minuit.",
    vibeScorePercent: 78,
    reactionsCount: 108,
    commentsCount: 23,
    savesCount: 41,
    repostsCount: 12,
    dominantVibes: ["✨ Dreamy", "🌙 Chill", "🔥 Energy"],
    isCreatorCard: false,
    creatorBadge: null,
    author: {
      displayName: "Thomas",
      handle: "tom_s",
      avatarUrl: IMG("1500648767791-00dcc994a43e"),
      isCreator: false,
    },
    moods: ["nocturne", "indie"],
    comments: [
      { id: "1", authorDisplay: "Maya", body: "La cover colle trop bien au son." },
      { id: "2", authorDisplay: "Alex", body: "Ajouté à ma playlist 3h du mat." },
    ],
    location: {
      city: "Romans-sur-Isère",
      regionLine: "Auvergne-Rhône-Alpes • Drôme",
    },
  },
  {
    id: "c-2",
    feeds: ["nearby", "global"],
    origin: "creator_original",
    imageUrl: IMG("1514525253161-7a46d19cd819"),
    albumCoverUrl: IMG("1511379938547-c1a69444049a"),
    trackTitle: "Glass Floor",
    artistName: "Niko Beats",
    trackMeta: { genre: "House", year: 2025, durationLabel: "4:08" },
    caption: "Extrait d’un set live · version carte Jam.",
    vibeScorePercent: 91,
    reactionsCount: 312,
    commentsCount: 54,
    savesCount: 120,
    repostsCount: 28,
    dominantVibes: ["🔥 Energy", "💫 Euphoric", "🌙 Chill"],
    isCreatorCard: true,
    creatorBadge: "🔥 Rising in Lyon",
    author: {
      displayName: "Niko Beats",
      handle: "nikobeats",
      avatarUrl: MOCK_CREATOR_PROFILE.avatarUrl,
      isCreator: true,
    },
    moods: ["house", "live"],
    comments: [
      { id: "1", authorDisplay: "Sam", body: "73% vibe positive compte double ici." },
    ],
    location: {
      city: "Lyon",
      regionLine: "Auvergne-Rhône-Alpes • Métropole",
    },
  },
  {
    id: "c-3",
    feeds: ["friends", "nearby"],
    origin: "fan_share",
    imageUrl: IMG("1459749411175-04bf5292c6b4"),
    albumCoverUrl: IMG("1470225620780-dba8ba162b59"),
    trackTitle: "Slow Bloom",
    artistName: "Aya Lane",
    trackMeta: { genre: "R&B", durationLabel: "2:56" },
    caption: "Pour les dimanches pluvieux.",
    vibeScorePercent: 64,
    reactionsCount: 56,
    commentsCount: 12,
    savesCount: 18,
    repostsCount: 4,
    dominantVibes: ["🌙 Chill", "🌧 Nostalgic", "✨ Dreamy"],
    isCreatorCard: false,
    creatorBadge: null,
    author: {
      displayName: "Léa",
      handle: "lea_jams",
      avatarUrl: MOCK_PROFILE.avatarUrl,
      isCreator: false,
    },
    moods: ["sunday", "soft"],
    comments: [],
    vagueRegion: "Grande couronne · approx.",
  },
  {
    id: "c-4",
    feeds: ["global"],
    origin: "fan_share",
    imageUrl: IMG("1493225457124-aae1c1d74a11"),
    albumCoverUrl: IMG("1516280440604-398a1121e8e7"),
    trackTitle: "Neon Drift",
    artistName: "Kite System",
    caption: "Cyberpunk doux, pas agressif.",
    vibeScorePercent: 82,
    reactionsCount: 240,
    commentsCount: 61,
    savesCount: 133,
    repostsCount: 40,
    dominantVibes: ["⚡ Chaos", "🔥 Energy", "💫 Euphoric"],
    isCreatorCard: false,
    creatorBadge: null,
    author: {
      displayName: "Jordan",
      handle: "jordan_k",
      avatarUrl: IMG("1472094153969-6b40778b517f"),
      isCreator: false,
    },
    moods: ["synth", "night drive"],
    comments: [
      { id: "1", authorDisplay: "Iris", body: "Fire + chill en même temps." },
      { id: "2", authorDisplay: "Leo", body: "Carte parfaite pour le feed global." },
    ],
  },
  {
    id: "c-5",
    feeds: ["friends", "nearby", "global"],
    origin: "creator_original",
    imageUrl: IMG("1516280440604-398a1121e8e7"),
    albumCoverUrl: IMG("1511671782779-c97d3d27a1d4"),
    trackTitle: "Paper Moons",
    artistName: "Niko Beats",
    caption: "Sortie carte-only · pas sur les DSP pour l’instant.",
    vibeScorePercent: 88,
    reactionsCount: 142,
    commentsCount: 37,
    savesCount: 92,
    repostsCount: 15,
    dominantVibes: ["✨ Dreamy", "💔 Emotional", "🌙 Chill"],
    isCreatorCard: true,
    creatorBadge: "✨ Resonating",
    author: {
      displayName: "Niko Beats",
      handle: "nikobeats",
      avatarUrl: MOCK_CREATOR_PROFILE.avatarUrl,
      isCreator: true,
    },
    moods: ["ambient", "minimal"],
    comments: [{ id: "1", authorDisplay: "Studio Nord", body: "Bravo pour l’univers visuel." }],
    vagueRegion: "Bassin urbain · zone large",
  },
];

export function getMockCardsForFeed(kind: FeedKind): JamMusicCardData[] {
  return MOCK_CARDS.filter((c) => c.feeds.includes(kind));
}

export function getMockCardsForProfileUser(userId: string): JamMusicCardData[] {
  if (userId === MOCK_PROFILE.id) {
    return MOCK_CARDS.filter((c) => c.author.handle === MOCK_PROFILE.handle);
  }
  if (userId === MOCK_CREATOR_PROFILE.id) {
    return MOCK_CARDS.filter((c) => c.origin === "creator_original");
  }
  return MOCK_CARDS.slice(0, 2);
}
