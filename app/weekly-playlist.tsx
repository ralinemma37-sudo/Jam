import { TrackRowWithPreview } from "@/src/components/TrackRowWithPreview";
import {
  fetchWeeklyPlaylistTracks,
  getFridayWeekStartLocal,
  getNextFridayStartLocal,
  isPlaylistRevealDay,
} from "@/src/lib/jam/weeklyPlaylist";
import { useJamTheme } from "@/src/theme/JamThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function WeeklyPlaylistScreen() {
  const { colors } = useJamTheme();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof fetchWeeklyPlaylistTracks>>>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const meta = useMemo(() => {
    const now = new Date();
    const start = getFridayWeekStartLocal(now);
    const end = getNextFridayStartLocal(now);
    return {
      isFriday: isPlaylistRevealDay(now),
      startLabel: start.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" }),
      endLabel: end.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" }),
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setRows(await fetchWeeklyPlaylistTracks(new Date()));
    } catch (e: any) {
      setErr(e?.message ?? "Impossible de charger la playlist.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backWrap} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Playlist de la semaine</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={[styles.lead, { color: colors.textMuted }]}>
          Agrégée à partir des musiques des Jams et TOD publiés sur la période glissante précédant ce
          vendredi. Une nouvelle liste apparaît chaque vendredi et remplace la précédente.
        </Text>
        <Text style={[styles.dates, { color: colors.text }]}>
          Semaine affichée : {meta.startLabel} → {meta.endLabel}
        </Text>
        {!meta.isFriday ? (
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            Astuce : le vendredi, ouvre cet écran pour découvrir la sélection collective de la semaine.
          </Text>
        ) : null}

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={colors.text} />
        ) : err ? (
          <Text style={[styles.err, { color: colors.danger ?? "#c00" }]}>{err}</Text>
        ) : rows.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textMuted }]}>
            Pas encore assez d’activité cette semaine pour constituer une playlist.
          </Text>
        ) : (
          rows.map((t) => (
            <TrackRowWithPreview
              key={t.track_id}
              title={t.track_title}
              artist={t.track_artist}
              previewUrl={t.track_preview_url}
            />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  backWrap: { width: 40, height: 40, justifyContent: "center" },
  title: { fontWeight: "900", fontSize: 17, flex: 1, textAlign: "center" },
  body: { padding: 18, paddingBottom: 40, gap: 12 },
  lead: { fontWeight: "700", fontSize: 14, lineHeight: 20 },
  dates: { fontWeight: "900", fontSize: 15 },
  hint: { fontWeight: "700", fontSize: 13, lineHeight: 18 },
  err: { marginTop: 16, fontWeight: "700" },
  empty: { marginTop: 20, textAlign: "center", fontWeight: "700", lineHeight: 20 },
});
