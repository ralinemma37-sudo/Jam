/** Contenu publié : réponse au TOD (débloque le fil) ou Jam classique. */
export const POST_KIND_TOD = "tod" as const;
export const POST_KIND_JAM = "jam" as const;
export type PostKind = (typeof POST_KIND_TOD) | (typeof POST_KIND_JAM);

export const MEDIA_TYPE_IMAGE = "image" as const;
export const MEDIA_TYPE_VIDEO = "video" as const;
export type MediaType = (typeof MEDIA_TYPE_IMAGE) | (typeof MEDIA_TYPE_VIDEO);

/** Durée max vidéo TOD / Jam (secondes). */
export const MAX_VIDEO_DURATION_SEC = 20;

/** Visibilité dans le fil principal (heures). */
export const FEED_VISIBILITY_HOURS = 24;
