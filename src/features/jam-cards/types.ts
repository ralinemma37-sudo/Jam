/** Fil d’où provient la carte (mock). Nearby reste volontairement vague. */
export type FeedKind = "friends" | "nearby" | "global";

/** Carte repartagée par un fan vs originale créateur. */
export type CardOrigin = "fan_share" | "creator_original";

/** Réactions émotionnelles futures — déjà typées pour extension. */
export type JamReactionMood = "fire" | "chill" | "love" | "sad" | "chaos";

export type JamComment = {
  id: string;
  authorDisplay: string;
  body: string;
};

/** Bloc lieu structuré (dos de carte). */
export type JamCardLocation = {
  city: string;
  /** Ex. « Auvergne-Rhône-Alpes • Drôme » */
  regionLine: string;
};

export type JamPlaylistPreview = {
  id: string;
  name: string;
  coverUrl: string;
  trackCount: number;
  mood: string;
};

export type JamCardAuthor = {
  displayName: string;
  handle: string;
  avatarUrl: string;
  isCreator: boolean;
};

/** Données d’une carte musicale (mock ou futur API). */
export type JamMusicCardData = {
  id: string;
  /** Dans quels feeds la carte apparaît (mock). */
  feeds: FeedKind[];
  origin: CardOrigin;
  imageUrl: string;
  trackTitle: string;
  artistName: string;
  caption: string;
  /** @deprecated Affichage public retiré ; conservé pour compat mock / anciens écrans. */
  vibeScorePercent: number;
  /** Métriques sociales neutres (pas de ratio likes/dislikes). */
  reactionsCount?: number;
  commentsCount?: number;
  savesCount?: number;
  repostsCount?: number;
  /** Ex. « ✨ Dreamy », « 🌙 Chill » — ordre = dominance approximative. */
  dominantVibes?: string[];
  /** Carte publiée depuis un compte créateur (badges résonance). */
  isCreatorCard?: boolean;
  /** Affiche le badge « Créateur » sur le dos (création originale liée au post). */
  showCreatorBadge?: boolean;
  /** Id création liée au post (si présent). */
  creationId?: string | null;
  /** Badge résonance affiché sur le dos ; sinon calcul mock via `resolveCreatorResonanceBadge`. */
  creatorBadge?: string | null;
  /** Gamification future : niveau badge créateur du profil. */
  creatorBadgeLevel?: number;
  /** Fil : agrégat brut des votes en base (interne) — ne pas afficher up/down séparément. */
  vibeVoteTotals?: { up: number; down: number };
  /** Fil : vote du viewer sur ce post (±1 en base ; UI = réaction, pas « dislike » public). */
  myVibeVote?: 1 | -1 | null;
  author: JamCardAuthor;
  moods: string[];
  comments: JamComment[];
  /** Pochette album / artwork piste (dos de carte). Si absent → `imageUrl` (média du post). */
  albumCoverUrl?: string | null;
  /** Région floue pour feed Nearby — jamais d’adresse précise. */
  vagueRegion?: string;
  /** Lieu détaillé pour le dos de carte (optionnel). */
  location?: JamCardLocation;
  /** Méta piste (Spotify / éditeur). */
  trackMeta?: {
    genre?: string;
    year?: number;
    /** Ex. « 3:24 » */
    durationLabel?: string;
  };
  /** Affiche le badge « Track sélectionné » (défaut : true). */
  showTrackSelectedBadge?: boolean;
};

export type JamProfileUser = {
  id: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  isCreator: boolean;
  cardCount: number;
  favoriteGenres: string[];
};
