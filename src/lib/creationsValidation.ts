/** Extensions audio acceptées pour les créations (aligné bucket Supabase). */
export const CREATION_AUDIO_EXTENSIONS = [".mp3", ".m4a", ".mp4", ".wav", ".aac"] as const;

export const CREATION_AUDIO_MIME_TYPES = [
  "audio/mpeg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/wav",
  "audio/aac",
] as const;

/** Limite maximale par fichier audio (Mo) — alignée bucket Storage `creations`. */
export const MAX_CREATION_AUDIO_SIZE_MB = 100;

export const CREATION_MAX_AUDIO_BYTES = MAX_CREATION_AUDIO_SIZE_MB * 1024 * 1024;

export const CREATION_AUDIO_SIZE_ERROR_MESSAGE =
  `Votre fichier dépasse la limite de ${MAX_CREATION_AUDIO_SIZE_MB} Mo.`;

export const CREATION_MAX_COVER_BYTES = 8 * 1024 * 1024;

export type CreationStatus = "draft" | "published";

export function isCreationStatus(v: string): v is CreationStatus {
  return v === "draft" || v === "published";
}

export function validateCreationTitle(title: string): string | null {
  const t = title.trim();
  if (!t) return "Le titre est obligatoire.";
  if (t.length > 200) return "Le titre ne peut pas dépasser 200 caractères.";
  return null;
}

export function validateCreationAudioUri(uri: string): string | null {
  const lower = uri.toLowerCase().split("?")[0] ?? "";
  const ok = CREATION_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!ok) {
    return `Format audio non supporté. Formats acceptés : ${CREATION_AUDIO_EXTENSIONS.join(", ")}`;
  }
  return null;
}

export function validateCreationAudioSize(bytes: number | null | undefined): string | null {
  if (bytes == null || !Number.isFinite(bytes)) return null;
  if (bytes > CREATION_MAX_AUDIO_BYTES) {
    return CREATION_AUDIO_SIZE_ERROR_MESSAGE;
  }
  return null;
}

export function mimeForCreationAudioUri(uri: string): string {
  const lower = uri.toLowerCase().split("?")[0] ?? "";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".m4a") || lower.endsWith(".mp4")) return "audio/mp4";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".aac")) return "audio/aac";
  return "audio/mpeg";
}

export function extensionForCreationAudioUri(uri: string): string {
  const lower = uri.toLowerCase().split("?")[0] ?? "";
  for (const ext of CREATION_AUDIO_EXTENSIONS) {
    if (lower.endsWith(ext)) return ext.slice(1);
  }
  return "mp3";
}
