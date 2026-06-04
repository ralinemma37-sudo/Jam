import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { AudioSnippetSelection } from "@/src/lib/audioSnippet/types";
import { formatSnippetTime } from "@/src/lib/audioSnippet/snippetMath";

type Props = {
  snippet: AudioSnippetSelection;
  onEdit?: () => void;
};

export function SnippetPreviewCard({ snippet, onEdit }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.iconWrap}>
        <Ionicons name="musical-notes" size={18} color="rgba(255,255,255,0.9)" />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title} numberOfLines={1}>
          {snippet.title}
        </Text>
        <Text style={styles.meta}>
          Extrait {formatSnippetTime(snippet.startTime)} → {formatSnippetTime(snippet.endTime)} (
          {Math.round(snippet.duration)}s)
        </Text>
      </View>
      {onEdit ? (
        <Pressable onPress={onEdit} hitSlop={8} style={styles.editBtn}>
          <Text style={styles.editText}>Modifier</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(160,120,255,0.25)",
  },
  textCol: { flex: 1, minWidth: 0 },
  title: { color: "#fff", fontWeight: "700", fontSize: 14 },
  meta: { color: "rgba(255,255,255,0.5)", fontSize: 12, marginTop: 2, fontWeight: "600" },
  editBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  editText: { color: "rgba(180,150,255,0.95)", fontSize: 12, fontWeight: "800" },
});
