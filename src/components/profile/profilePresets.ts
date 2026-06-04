import type { CardPrefs, ProfileCardKey } from "./profileCardsPrefs";
import type { DefaultCardSkin, ProfileBg } from "./profilePrefs";

export type ProfilePresetId = "verre" | "noir" | "nuance";

export type ProfilePreset = {
  id: ProfilePresetId;
  label: string;
  bg: ProfileBg;
  defaultSkin: DefaultCardSkin;
  perCard?: Partial<Record<ProfileCardKey, Partial<CardPrefs>>>;
};

export const PROFILE_PRESETS: ProfilePreset[] = [
  {
    id: "verre",
    label: "Verre",
    bg: "grid",
    defaultSkin: "glass_clear",
    perCard: {
      stats: { skin: "glass_clear" },
      posts: { skin: "glass_clear" },
      playlist: { skin: "glass_clear" },
      bio: { skin: "glass_clear", shape: "horizontal", size: "md" },
      gallery: { skin: "glass_clear" },
    },
  },
  {
    id: "noir",
    label: "Noir",
    bg: "plain",
    defaultSkin: "matte_black",
    perCard: {
      stats: { skin: "matte_black" },
      posts: { skin: "matte_black" },
      playlist: { skin: "matte_black" },
      bio: { skin: "matte_black", shape: "horizontal", size: "md" },
      gallery: { skin: "matte_black" },
    },
  },
  {
    id: "nuance",
    label: "Nuancé",
    bg: "noise",
    defaultSkin: "nuance_light",
    perCard: {
      stats: { skin: "nuance_light" },
      posts: { skin: "nuance_light" },
      playlist: { skin: "nuance_light" },
      bio: { skin: "glass_clear", shape: "horizontal", size: "md" }, // bio plus lisible en verre
      gallery: { skin: "nuance_light" },
    },
  },
];
