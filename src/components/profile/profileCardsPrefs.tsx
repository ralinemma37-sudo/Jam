// src/components/profile/profileCardsPrefs.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type ProfileCardKey = "stats" | "posts" | "playlist" | "bio" | "gallery";

/**
 * Deux formes uniquement (coins arrondis, jamais cercle / ovale / pill).
 * - square : petit carré arrondi
 * - horizontal : rectangle paysage arrondi
 */
export type CardSkin = "glass_clear" | "matte_black" | "nuance_light";
export type CardShape = "square" | "horizontal";
export type CardSize = "sm" | "md";

export type CardPrefs = {
  skin: CardSkin;
  shape: CardShape;
  size: CardSize;
};

/** Parse un skin stocké (alias inclus) — source unique pour prefs + rendu */
export function normalizeCardSkin(raw: string | null | undefined, fallback: CardSkin): CardSkin {
  if (raw === "glass_clear" || raw === "matte_black" || raw === "nuance_light") {
    return raw;
  }
  if (raw === "glass") return "glass_clear";
  if (raw === "solid") return "matte_black";
  if (raw === "gradient_soft" || raw === "gradient_jam" || raw === "jam") {
    return "nuance_light";
  }
  return fallback;
}

/** Migre les anciennes formes vers square | horizontal uniquement */
export function normalizeCardShape(raw: string | null | undefined, fallback: CardShape): CardShape {
  if (raw === "square" || raw === "horizontal") return raw;
  if (raw === "vertical" || raw === "round") return "horizontal";
  if (raw === "pill") return "square";
  return fallback;
}

const KEY_PREFIX = "jam_profile_card_";

const DEFAULTS: Record<ProfileCardKey, CardPrefs> = {
  stats: { skin: "glass_clear", shape: "horizontal", size: "md" },
  posts: { skin: "matte_black", shape: "horizontal", size: "md" },
  playlist: { skin: "nuance_light", shape: "horizontal", size: "md" },
  bio: { skin: "glass_clear", shape: "horizontal", size: "md" },
  gallery: { skin: "matte_black", shape: "horizontal", size: "md" },
};

function keyFor(cardKey: ProfileCardKey) {
  return `${KEY_PREFIX}${cardKey}`;
}

export function getDefaultCardPrefs(cardKey: ProfileCardKey): CardPrefs {
  return DEFAULTS[cardKey];
}

export async function getCardPrefs(cardKey: ProfileCardKey): Promise<CardPrefs> {
  const raw = await AsyncStorage.getItem(keyFor(cardKey));
  if (!raw) return getDefaultCardPrefs(cardKey);

  try {
    const parsed = JSON.parse(raw) as Partial<CardPrefs> | null;

    const skin = normalizeCardSkin(parsed?.skin as string | undefined, DEFAULTS[cardKey].skin);

    const shape = normalizeCardShape(parsed?.shape as string | undefined, DEFAULTS[cardKey].shape);

    const size: CardSize =
      parsed?.size === "sm" || parsed?.size === "md"
        ? parsed.size
        : DEFAULTS[cardKey].size;

    return { skin, shape, size };
  } catch {
    return getDefaultCardPrefs(cardKey);
  }
}

export async function setCardPrefs(cardKey: ProfileCardKey, prefs: CardPrefs) {
  await AsyncStorage.setItem(keyFor(cardKey), JSON.stringify(prefs));
}

export async function getAllCardPrefs(keys: ProfileCardKey[]) {
  const out: Record<ProfileCardKey, CardPrefs> = {} as any;
  for (const k of keys) out[k] = await getCardPrefs(k);
  return out;
}
