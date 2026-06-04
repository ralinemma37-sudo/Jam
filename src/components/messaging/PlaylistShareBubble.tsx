import { playlistShareDisplayText, type ParsedPlaylistShare } from "@/src/lib/playlistShare";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

type Props = {
  content: string;
  share: ParsedPlaylistShare;
  mine: boolean;
  /** Bulle sur fond bleu / violet (messages). */
  onColoredBubble?: boolean;
};

export function PlaylistShareBubble({ content, share, onColoredBubble }: Props) {
  const visible = playlistShareDisplayText(content);
  const lines = visible.split("\n").filter(Boolean);
  const titleLine = lines[0] ?? "Playlist";
  const metaLine = lines[1] ?? "";

  return (
    <Pressable
      onPress={() => {
        router.push({
          pathname: "/playlist/[id]",
          params: { id: share.playlistId, owner: share.ownerId },
        });
      }}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
    >
      <View style={[styles.cardIconBox, onColoredBubble && styles.cardIconBoxOnColor]}>
        <Ionicons name="musical-notes" size={20} color={onColoredBubble ? "#fff" : "rgba(255,255,255,0.85)"} />
      </View>
      <View style={styles.cardBody}>
        <Text style={[styles.cardTitle, onColoredBubble && styles.textOnColor]} numberOfLines={1}>
          {titleLine.replace(/^🎵\s*/, "")}
        </Text>
        <Text style={[styles.cardMeta, onColoredBubble && styles.metaOnColor]} numberOfLines={1}>
          {metaLine || `${share.trackCount} titre${share.trackCount === 1 ? "" : "s"}`}
        </Text>
        <View style={styles.ctaRow}>
          <Text style={[styles.cardCta, onColoredBubble && styles.ctaOnColor]}>Ouvrir</Text>
          <Ionicons name="chevron-forward" size={14} color={onColoredBubble ? "rgba(255,255,255,0.85)" : "#FF4FDB"} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 200,
    maxWidth: 280,
  },
  cardIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardIconBoxOnColor: {
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  cardBody: { flex: 1, minWidth: 0 },
  cardTitle: { color: JAM.text.primary, fontWeight: "800", fontSize: 14, letterSpacing: -0.2 },
  textOnColor: { color: "#FFFFFF" },
  cardMeta: { marginTop: 2, color: JAM.text.secondary, fontWeight: "600", fontSize: 12 },
  metaOnColor: { color: "rgba(255,255,255,0.78)" },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginTop: 6,
  },
  cardCta: { color: "#FF4FDB", fontWeight: "800", fontSize: 12 },
  ctaOnColor: { color: "#FFFFFF" },
});
