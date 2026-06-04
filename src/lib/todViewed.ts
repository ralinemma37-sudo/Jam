import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocalDateKey } from "@/src/lib/jam/todQuestions";
import { supabase } from "@/src/lib/supabase";

function storageKey(viewerId: string, authorId: string): string {
  return `tod_avatar_viewed:${viewerId}:${authorId}:${getLocalDateKey()}`;
}

/** L’utilisateur connecté a déjà vu le TOD du jour de cet auteur via son avatar. */
export async function hasViewedUserTodToday(authorUserId: string): Promise<boolean> {
  const { data } = await supabase.auth.getUser();
  const viewerId = data.user?.id;
  if (!viewerId || viewerId === authorUserId) return true;
  const v = await AsyncStorage.getItem(storageKey(viewerId, authorUserId));
  return v === "1";
}

export async function markUserTodViewed(authorUserId: string): Promise<void> {
  const { data } = await supabase.auth.getUser();
  const viewerId = data.user?.id;
  if (!viewerId || viewerId === authorUserId) return;
  await AsyncStorage.setItem(storageKey(viewerId, authorUserId), "1");
}
