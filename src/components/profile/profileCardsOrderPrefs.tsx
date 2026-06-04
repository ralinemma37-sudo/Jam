import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ProfileCardKey } from "./profileCardsPrefs";

const ORDER_KEY = "jam_profile_cards_order_v1";

const DEFAULT_ORDER: ProfileCardKey[] = ["stats", "bio", "posts", "playlist", "gallery"];

export async function getCardsOrder(available: ProfileCardKey[]): Promise<ProfileCardKey[]> {
  const raw = await AsyncStorage.getItem(ORDER_KEY);

  let saved: ProfileCardKey[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) saved = parsed as ProfileCardKey[];
    } catch {}
  }

  // On garde uniquement les clés dispo, et on ajoute les manquantes à la fin
  const setAvail = new Set(available);
  const cleaned = (saved.length ? saved : DEFAULT_ORDER).filter((k) => setAvail.has(k));

  for (const k of available) {
    if (!cleaned.includes(k)) cleaned.push(k);
  }

  return cleaned;
}

export async function setCardsOrder(order: ProfileCardKey[]) {
  await AsyncStorage.setItem(ORDER_KEY, JSON.stringify(order));
}
