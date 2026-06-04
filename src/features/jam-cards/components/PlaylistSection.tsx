import type { JamPlaylistPreview } from "@/src/features/jam-cards/types";
import { JAM_CARDS } from "@/src/features/jam-cards/theme";
import { Image } from "expo-image";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

type Props = {
  playlists: JamPlaylistPreview[];
};

export function PlaylistSection({ playlists }: Props) {
  return (
    <View style={styles.section}>
      <Text style={styles.title}>Playlists</Text>
      <Text style={styles.sub}>Mood, covers et nombre de titres (mock).</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {playlists.map((pl) => (
          <View key={pl.id} style={styles.card}>
            <Image source={{ uri: pl.coverUrl }} style={styles.cover} contentFit="cover" />
            <Text style={styles.plName} numberOfLines={2}>
              {pl.name}
            </Text>
            <Text style={styles.plMeta}>
              {pl.trackCount} titres · {pl.mood}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 8, paddingHorizontal: 4 },
  title: {
    color: JAM_CARDS.text,
    fontWeight: "900",
    fontSize: 18,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  sub: { color: JAM_CARDS.muted, fontSize: 13, marginBottom: 14, fontWeight: "600" },
  scroll: { gap: 12, paddingRight: 20 },
  card: {
    width: 140,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#16161c",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM_CARDS.border,
    paddingBottom: 10,
  },
  cover: { width: "100%", height: 100, backgroundColor: JAM_CARDS.card },
  plName: {
    color: JAM_CARDS.text,
    fontWeight: "800",
    fontSize: 14,
    marginTop: 8,
    paddingHorizontal: 10,
  },
  plMeta: {
    color: JAM_CARDS.muted,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
    paddingHorizontal: 10,
  },
});
