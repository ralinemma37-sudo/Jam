import type { FeedKind } from "@/src/features/jam-cards/types";
import { JAM_CARDS } from "@/src/features/jam-cards/theme";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const TABS: { key: FeedKind; label: string }[] = [
  { key: "friends", label: "Friends" },
  { key: "nearby", label: "Nearby" },
  { key: "global", label: "Global" },
];

type Props = {
  active: FeedKind;
  onChange: (k: FeedKind) => void;
};

export function FeedTabs({ active, onChange }: Props) {
  return (
    <View style={styles.row}>
      {TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            style={[styles.tab, on && styles.tabOn]}
            hitSlop={8}
          >
            <Text style={[styles.label, on && styles.labelOn]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: JAM_CARDS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
  },
  tabOn: {
    backgroundColor: "rgba(196,167,255,0.22)",
    borderColor: "rgba(196,167,255,0.45)",
  },
  label: { color: JAM_CARDS.muted, fontWeight: "800", fontSize: 14 },
  labelOn: { color: JAM_CARDS.text },
});
