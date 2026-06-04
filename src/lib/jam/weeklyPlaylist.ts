import { supabase } from "@/src/lib/supabase";

export type WeeklyTrackRow = {
  track_id: string;
  track_title: string;
  track_artist: string;
  track_preview_url: string | null;
  sample_count: number;
};

/** Vendredi 00:00 local de la semaine contenant `d`. */
export function getFridayWeekStartLocal(d = new Date()): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const dow = x.getDay(); // 0 Sun … 5 Fri
  const daysSinceFriday = (dow + 7 - 5) % 7;
  x.setDate(x.getDate() - daysSinceFriday);
  return x;
}

/** Fin d’exposition : vendredi suivant 00:00 local (exclusive upper bound). */
export function getNextFridayStartLocal(d = new Date()): Date {
  const start = getFridayWeekStartLocal(d);
  const next = new Date(start);
  next.setDate(next.getDate() + 7);
  return next;
}

/** Période d’agrégation : les 7 jours précédant le vendredi « courant ». */
export function getWeeklyAggregationBounds(now = new Date()): { fromIso: string; toIso: string } {
  const friday = getFridayWeekStartLocal(now);
  const from = new Date(friday);
  from.setDate(from.getDate() - 7);
  return { fromIso: from.toISOString(), toIso: friday.toISOString() };
}

/** Est-on un vendredi (jour de dévoilement) ? */
export function isPlaylistRevealDay(now = new Date()): boolean {
  return now.getDay() === 5;
}

/**
 * Titres distincts issus des posts (TOD + Jam) sur la fenêtre d’activité,
 * triés par fréquence puis titre.
 */
export async function fetchWeeklyPlaylistTracks(now = new Date()): Promise<WeeklyTrackRow[]> {
  const { fromIso, toIso } = getWeeklyAggregationBounds(now);

  const { data, error } = await supabase
    .from("posts")
    .select("track_id, track_title, track_artist, track_preview_url")
    .not("track_id", "is", null)
    .gte("created_at", fromIso)
    .lt("created_at", toIso);

  if (error) throw new Error(error.message);

  const map = new Map<
    string,
    { track_title: string; track_artist: string; track_preview_url: string | null; n: number }
  >();

  for (const raw of data ?? []) {
    const r = raw as {
      track_id?: string | null;
      track_title?: string | null;
      track_artist?: string | null;
      track_preview_url?: string | null;
    };
    const tid = r.track_id;
    if (!tid) continue;
    const prev = map.get(tid);
    if (prev) {
      prev.n += 1;
    } else {
      map.set(tid, {
        track_title: r.track_title ?? "Sans titre",
        track_artist: r.track_artist ?? "",
        track_preview_url: r.track_preview_url ?? null,
        n: 1,
      });
    }
  }

  const rows: WeeklyTrackRow[] = [...map.entries()].map(([track_id, v]) => ({
    track_id,
    track_title: v.track_title,
    track_artist: v.track_artist,
    track_preview_url: v.track_preview_url,
    sample_count: v.n,
  }));

  rows.sort((a, b) => b.sample_count - a.sample_count || a.track_title.localeCompare(b.track_title));
  return rows.slice(0, 40);
}
