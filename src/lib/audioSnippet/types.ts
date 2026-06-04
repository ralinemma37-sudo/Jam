export type AudioSnippetSource = "spotify" | "itunes";

/** Segment choisi dans une preview 30s (lecture par timestamps, pas de découpe fichier). */
export type AudioSnippetSelection = {
  trackId: string;
  title: string;
  artist: string;
  previewUrl: string;
  source: AudioSnippetSource;
  /** Secondes depuis le début de la preview. */
  startTime: number;
  endTime: number;
  /** Durée du segment (endTime - startTime). */
  duration: number;
  /** Durée totale de la preview source (souvent ~30s). */
  previewDurationSec: number;
  updatedAt: number;
};

export const DEFAULT_PREVIEW_DURATION_SEC = 30;
export const DEFAULT_MAX_SNIPPET_SEC = 30;
export const MIN_SNIPPET_SEC = 1;
/** Durée choisissable par l’utilisateur (secondes entières). */
export const SNIPPET_DURATION_MIN_SEC = 5;
export const SNIPPET_DURATION_MAX_SEC = 30;
