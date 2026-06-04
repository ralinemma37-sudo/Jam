import { FeedTabs } from "@/src/features/jam-cards/components/FeedTabs";
import { MusicCard } from "@/src/features/jam-cards/components/MusicCard";
import { getMockCardsForFeed } from "@/src/features/jam-cards/mockData";
import type { FeedKind } from "@/src/features/jam-cards/types";
import { JAM_CARDS } from "@/src/features/jam-cards/theme";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const HEADER = 48;
const TABS = 48;
/** Feed type TikTok : peu d’air entre les cartes. */
const CARD_H_GAP = 2;
const CARD_SIDE_INSET = 6;

export function JamCardsFeedScreen() {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [feed, setFeed] = useState<FeedKind>("friends");

  const cards = useMemo(() => getMockCardsForFeed(feed), [feed]);

  const pageHeight = useMemo(() => {
    return Math.max(400, height - insets.top - insets.bottom - HEADER - TABS - CARD_H_GAP);
  }, [height, insets.top, insets.bottom]);

  const cardWidth = width - CARD_SIDE_INSET * 2;
  const cardHeight = pageHeight - CARD_H_GAP;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Text style={styles.logo}>Jam</Text>
        <Text style={styles.tag}>prototype cartes</Text>
        <Pressable
          onPress={() => router.push("/jam-cards-profile")}
          style={styles.profileBtn}
          hitSlop={10}
          accessibilityLabel="Profil collection"
        >
          <Ionicons name="person-circle-outline" size={28} color={JAM_CARDS.text} />
        </Pressable>
      </View>

      <FeedTabs active={feed} onChange={setFeed} />

      <FlatList
        data={cards}
        keyExtractor={(item) => item.id}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={pageHeight}
        snapToAlignment="start"
        getItemLayout={(_, index) => ({
          length: pageHeight,
          offset: pageHeight * index,
          index,
        })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 8 }}
        ListEmptyComponent={
          <View style={[styles.emptyPage, { height: pageHeight }]}>
            <Text style={styles.empty}>Aucune carte mock pour ce fil.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.page, { height: pageHeight, width }]}>
            <MusicCard data={item} width={cardWidth} height={cardHeight} layout="fullscreen" />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: JAM_CARDS.canvas },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 10,
  },
  logo: {
    color: JAM_CARDS.text,
    fontWeight: "900",
    fontSize: 26,
    letterSpacing: -0.8,
  },
  tag: {
    flex: 1,
    color: JAM_CARDS.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  profileBtn: { padding: 4 },
  page: {
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: CARD_SIDE_INSET,
    paddingVertical: CARD_H_GAP / 2,
  },
  emptyPage: { justifyContent: "center", alignItems: "center", paddingHorizontal: 24 },
  empty: { color: JAM_CARDS.muted, fontSize: 16, textAlign: "center", fontWeight: "600" },
});
