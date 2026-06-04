import type { JamMusicCardData } from "@/src/features/jam-cards/types";

/** Avatar par défaut (aligné fil / dos de carte). */
export const DEFAULT_JAM_AVATAR =
  "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414";

export type BuildJamCardPostFields = {
  id: string;
  image_url?: string | null;
  track_title?: string | null;
  track_artist?: string | null;
  track_cover_url?: string | null;
  caption?: string | null;
  card_location_city?: string | null;
  card_location_region?: string | null;
  creation_id?: string | null;
};

export type BuildJamCardAuthor = {
  displayName: string;
  handle: string;
  avatarUrl: string;
  isCreator?: boolean;
  creatorBadgeLevel?: number;
};

/** Badge créateur : carte liée à une création d’un compte créateur. */
export function shouldShowCreatorBadge(
  creationId: string | null | undefined,
  authorIsCreator: boolean
): boolean {
  return !!creationId?.trim() && !!authorIsCreator;
}

/** Données carte Jam/TOD : même structure que le fil et l’aperçu compose. */
export function buildJamMusicCardData(post: BuildJamCardPostFields, author: BuildJamCardAuthor): JamMusicCardData {
  const locCity = post.card_location_city?.trim();
  const locReg = post.card_location_region?.trim();
  const handle = author.handle.replace(/^@/, "");
  const hasCreation = !!post.creation_id?.trim();
  const authorIsCreator = !!author.isCreator;
  const showBadge = shouldShowCreatorBadge(post.creation_id, authorIsCreator);

  return {
    id: post.id,
    feeds: ["friends"],
    origin: hasCreation && authorIsCreator ? "creator_original" : "fan_share",
    imageUrl: post.image_url ?? "",
    albumCoverUrl: post.track_cover_url?.trim() || null,
    trackTitle: post.track_title ?? "Sans titre",
    artistName: post.track_artist ?? "",
    caption: post.caption?.trim() ?? "",
    vibeScorePercent: 72,
    isCreatorCard: showBadge,
    showCreatorBadge: showBadge,
    creationId: post.creation_id ?? null,
    creatorBadgeLevel: author.creatorBadgeLevel ?? 0,
    author: {
      displayName: author.displayName.trim() || `@${handle}`,
      handle,
      avatarUrl: author.avatarUrl || DEFAULT_JAM_AVATAR,
      isCreator: authorIsCreator,
    },
    moods: [],
    comments: [],
    location:
      locCity && locReg
        ? { city: locCity, regionLine: locReg }
        : locCity
          ? { city: locCity, regionLine: " " }
          : undefined,
  };
}
