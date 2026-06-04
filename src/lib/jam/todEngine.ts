import { FEED_VISIBILITY_HOURS } from "@/src/lib/jam/constants";
import { getLocalDateKey, getTodQuestionForDateKey } from "@/src/lib/jam/todQuestions";

export function formatMmSs(totalMs: number): string {
  const s = Math.ceil(totalMs / 1000);
  const mm = Math.floor(s / 60);
  const r = s % 60;
  return `${mm}:${String(r).padStart(2, "0")}`;
}

export function msRemaining(targetMs: number, nowMs: number = Date.now()): number {
  return Math.max(0, targetMs - nowMs);
}

/** Instantané UI : question du jour (calendrier local). */
export function getTodUiSnapshot(now: Date = new Date()) {
  const dateKey = getLocalDateKey(now);
  const { index, text } = getTodQuestionForDateKey(dateKey);
  return {
    dateKey,
    questionIndex: index,
    questionText: text,
  };
}

/** @deprecated Conservé pour imports éventuels. */
export async function ensureDailyJamWindowStarted(): Promise<{
  dateKey: string;
  windowEndMs: number;
}> {
  const s = getTodUiSnapshot(new Date());
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  return { dateKey: s.dateKey, windowEndMs: end.getTime() };
}

/** @deprecated */
export async function getDailyJamWindow(): Promise<{ dateKey: string; windowEndMs: number } | null> {
  return ensureDailyJamWindowStarted();
}

/** `expiresAt` ISO pour un contenu 24h à partir de maintenant. */
export function defaultExpiresAtIso(from: Date = new Date()): string {
  return new Date(from.getTime() + FEED_VISIBILITY_HOURS * 60 * 60 * 1000).toISOString();
}
