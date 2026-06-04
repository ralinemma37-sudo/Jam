import { PlaylistSection } from "@/src/features/jam-cards/components/PlaylistSection";
import {
  MOCK_CREATOR_PROFILE,
  MOCK_PLAYLISTS,
  MOCK_PROFILE,
  getMockCardsForProfileUser,
} from "@/src/features/jam-cards/mockData";
import type { JamProfileUser } from "@/src/features/jam-cards/types";
import { JAM_CARDS } from "@/src/features/jam-cards/theme";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function JamCardsProfileScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ user?: string }>();
  const userId = params.user === "creator" ? MOCK_CREATOR_PROFILE.id : MOCK_PROFILE.id;

  const profile: JamProfileUser = useMemo(
    () => (params.user === "creator" ? MOCK_CREATOR_PROFILE : MOCK_PROFILE),
    [params.user]
  );

  const cards = useMemo(() => getMockCardsForProfileUser(userId), [userId]);
  const thumb = (width - 16 * 2 - 10 * 3) / 3;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.back}>
          <Ionicons name="chevron-back" size={26} color={JAM_CARDS.text} />
        </Pressable>
        <Text style={styles.navTitle}>Collection</Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Image source={{ uri: profile.avatarUrl }} style={styles.avatar} contentFit="cover" />
          <Text style={styles.name}>{profile.displayName}</Text>
          <Text style={styles.handle}>@{profile.handle}</Text>
          {profile.isCreator ? (
            <View style={styles.creatorPill}>
              <Text style={styles.creatorPillText}>Compte créateur</Text>
            </View>
          ) : null}
          <Text style={styles.bio}>{profile.bio}</Text>
          <Text style={styles.stats}>
            {profile.cardCount} cartes · {profile.favoriteGenres.join(" · ")}
          </Text>
        </View>

        <PlaylistSection playlists={MOCK_PLAYLISTS} />

        <Text style={[styles.sectionTitle, { marginTop: 22 }]}>Galerie de cartes</Text>
        <Text style={styles.sectionSub}>Aperçus mock — même données que le feed filtrées.</Text>

        <View style={styles.grid}>
          {cards.map((c) => (
            <View key={c.id} style={[styles.thumbCell, { width: thumb, height: thumb * 1.25 }]}>
              <Image source={{ uri: c.imageUrl }} style={styles.thumbImg} contentFit="cover" />
            </View>
          ))}
        </View>

        <Pressable
          style={styles.switch}
          onPress={() =>
            router.replace({
              pathname: "/jam-cards-profile",
              params: { user: params.user === "creator" ? "" : "creator" },
            })
          }
        >
          <Text style={styles.switchText}>
            Voir le profil {params.user === "creator" ? "fan (Léa)" : "créateur (Niko)"}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: JAM_CARDS.canvas },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 8,
  },
  back: { padding: 8 },
  navTitle: {
    flex: 1,
    textAlign: "center",
    color: JAM_CARDS.text,
    fontWeight: "900",
    fontSize: 17,
  },
  hero: { alignItems: "center", paddingHorizontal: 24, marginBottom: 8 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.12)",
  },
  name: {
    marginTop: 14,
    color: JAM_CARDS.text,
    fontWeight: "900",
    fontSize: 24,
    letterSpacing: -0.4,
  },
  handle: { color: JAM_CARDS.muted, fontWeight: "700", marginTop: 4, fontSize: 15 },
  creatorPill: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(196,167,255,0.15)",
  },
  creatorPillText: { color: JAM_CARDS.accent, fontWeight: "800", fontSize: 12 },
  bio: {
    marginTop: 14,
    textAlign: "center",
    color: "rgba(244,244,248,0.88)",
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "600",
  },
  stats: {
    marginTop: 12,
    color: JAM_CARDS.muted,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  sectionTitle: {
    paddingHorizontal: 20,
    color: JAM_CARDS.text,
    fontWeight: "900",
    fontSize: 18,
  },
  sectionSub: {
    paddingHorizontal: 20,
    color: JAM_CARDS.muted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 12,
    fontWeight: "600",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 16,
    justifyContent: "flex-start",
  },
  thumbCell: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#16161c",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM_CARDS.border,
  },
  thumbImg: { flex: 1 },
  switch: {
    marginTop: 28,
    marginHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: JAM_CARDS.pill,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM_CARDS.border,
  },
  switchText: { color: JAM_CARDS.text, fontWeight: "800", fontSize: 14 },
});
