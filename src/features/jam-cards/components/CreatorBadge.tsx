import { JAM_CARDS } from "@/src/features/jam-cards/theme";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

/** Métadonnées extensibles pour badges créateur (gamification future). */
export type CreatorBadgeMeta = {
  creator_badge_level?: number;
  total_reactions_on_creations?: number;
  badge_name?: string;
  badge_icon?: string;
};

type Props = {
  compact?: boolean;
  /** Libellé personnalisé (ex. badge résonance futur). Défaut : « Créateur ». */
  label?: string;
  meta?: CreatorBadgeMeta | null;
};

export function CreatorBadge({ compact, label, meta: _meta }: Props) {
  const text = label?.trim() || "Créateur";
  return (
    <View style={[styles.wrap, compact && styles.compact]}>
      <Text style={styles.label}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(196,167,255,0.18)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(196,167,255,0.35)",
  },
  compact: { paddingVertical: 3, paddingHorizontal: 8 },
  label: {
    color: JAM_CARDS.accent,
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
});
