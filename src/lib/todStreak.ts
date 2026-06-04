import { getLocalDateKey } from "@/src/lib/jam/todQuestions";
import { supabase } from "@/src/lib/supabase";

function prevLocalDateKey(dateKey: string): string {
  const [y, mo, da] = dateKey.split("-").map(Number);
  const d = new Date(y, mo - 1, da);
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

/**
 * Affichage : si une journée calendaire complète a été manquée entre la dernière réponse TOD et aujourd’hui, le streak courant vaut 0.
 */
export function getEffectiveTodDisplayStreak(
  lastDate: string | null | undefined,
  stored: number | null | undefined,
  todayKey: string = getLocalDateKey()
): number {
  const s = Math.max(0, Math.floor(Number(stored ?? 0)));
  if (!lastDate || typeof lastDate !== "string") return 0;
  if (lastDate === todayKey) return s;
  if (lastDate === prevLocalDateKey(todayKey)) return s;
  return 0;
}

/** Après publication d’un post TOD : met à jour `tod_streak` et `last_tod_local_date`. */
export async function refreshMyTodStreakAfterTodPost(): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return;

  const today = getLocalDateKey();

  const { data: row, error } = await supabase
    .from("profiles")
    .select("tod_streak, last_tod_local_date")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.warn("[refreshMyTodStreakAfterTodPost]", error.message);
    return;
  }

  const r = row as { tod_streak?: number | null; last_tod_local_date?: string | null } | null;
  const last = r?.last_tod_local_date ?? null;
  const prevStreak = Math.max(0, Math.floor(Number(r?.tod_streak ?? 0)));

  if (last === today) return;

  let next = 1;
  if (last === prevLocalDateKey(today)) {
    next = prevStreak + 1;
  }

  const { error: up } = await supabase
    .from("profiles")
    .update({ tod_streak: next, last_tod_local_date: today })
    .eq("id", user.id);

  if (up) console.warn("[refreshMyTodStreakAfterTodPost] update", up.message);
}
