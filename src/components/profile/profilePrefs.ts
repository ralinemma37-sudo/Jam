// src/components/profile/profilePrefs.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { CardSkin } from "./profileCardsPrefs";
import { normalizeCardSkin } from "./profileCardsPrefs";

export type ProfileBg = "plain" | "grid" | "noise";
export type DefaultCardSkin = CardSkin;

const KEY_BG = "jam_profile_bg";
const KEY_SKIN = "jam_profile_default_skin";

export async function getProfilePrefs(): Promise<{
  bg: ProfileBg;
  skin: DefaultCardSkin;
}> {
  const [bgRaw, skinRaw] = await Promise.all([
    AsyncStorage.getItem(KEY_BG),
    AsyncStorage.getItem(KEY_SKIN),
  ]);

  const bg: ProfileBg =
    bgRaw === "grid" || bgRaw === "noise" || bgRaw === "plain" ? bgRaw : "plain";

  const skin = normalizeCardSkin(skinRaw, "glass_clear");

  return { bg, skin };
}

export async function setProfileBg(bg: ProfileBg) {
  await AsyncStorage.setItem(KEY_BG, bg);
}

export async function setProfileDefaultSkin(skin: DefaultCardSkin) {
  await AsyncStorage.setItem(KEY_SKIN, skin);
}
