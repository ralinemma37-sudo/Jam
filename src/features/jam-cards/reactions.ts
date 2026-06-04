/**
 * Réactions émotionnelles (vibes) — pas un jugement « pour / contre ».
 * La logique des badges créateurs est mockée et isolée pour évolution future (analytics, seuils serveur).
 */

export type JamReactionMoodId =
  | "dreamy"
  | "chill"
  | "energy"
  | "emotional"
  | "chaos"
  | "euphoric"
  | "nostalgic";

export const JAM_REACTION_MOODS: readonly {
  id: JamReactionMoodId;
  label: string;
}[] = [
  { id: "dreamy", label: "✨ Dreamy" },
  { id: "chill", label: "🌙 Chill" },
  { id: "energy", label: "🔥 Energy" },
  { id: "emotional", label: "💔 Emotional" },
  { id: "chaos", label: "⚡ Chaos" },
  { id: "euphoric", label: "💫 Euphoric" },
  { id: "nostalgic", label: "🌧 Nostalgic" },
];

const DOMINANT_POOL = JAM_REACTION_MOODS.map((m) => m.label);

/** Vibes dominantes déterministes pour démo / seed (ex. id post). */
export function dominantVibeLabelsForSeed(seed: string, count = 3): string[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const picks: string[] = [];
  const used = new Set<string>();
  for (let k = 0; k < count; k++) {
    const idx = Math.abs(h + k * 9973) % DOMINANT_POOL.length;
    const label = DOMINANT_POOL[idx]!;
    if (!used.has(label)) {
      used.add(label);
      picks.push(label);
    }
    h = (h >>> 3) ^ (h << 11);
  }
  while (picks.length < count && picks.length < DOMINANT_POOL.length) {
    for (const l of DOMINANT_POOL) {
      if (!used.has(l)) {
        used.add(l);
        picks.push(l);
        break;
      }
    }
  }
  return picks;
}

export type CreatorResonanceInputs = {
  isCreatorCard: boolean;
  reactionsCount: number;
  commentsCount: number;
  savesCount: number;
  repostsCount: number;
  /** Ville affichée sur la carte (engagement local) — optionnel. */
  cardCity?: string | null;
};

/**
 * Badges « résonance culturelle » — mock, à brancher plus tard sur des métriques serveur.
 */
export function resolveCreatorResonanceBadge(input: CreatorResonanceInputs): string | null {
  if (!input.isCreatorCard) return null;

  if (input.savesCount > 100) {
    return "💫 Cult Favorite";
  }
  if (input.reactionsCount > 300) {
    const place = input.cardCity?.trim();
    return place ? `🔥 Rising in ${place}` : "🔥 Rising";
  }
  if (input.reactionsCount > 100) {
    return "✨ Resonating";
  }

  if (input.commentsCount > 80 && input.reactionsCount > 40) {
    return "🫀 Emotional Impact";
  }
  if (input.repostsCount > 25 && input.reactionsCount > 50) {
    return "🌍 Spreading";
  }

  return null;
}
