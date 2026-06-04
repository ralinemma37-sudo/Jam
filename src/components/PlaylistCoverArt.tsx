import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

type Props = {
  coverUrls: (string | null | undefined)[];
  size: number;
  borderRadius?: number;
};

export function PlaylistCoverArt({ coverUrls, size, borderRadius = 4 }: Props) {
  const urls = useMemo(
    () =>
      coverUrls
        .map((u) => (typeof u === "string" ? u.trim() : ""))
        .filter((u) => u.length > 0)
        .slice(0, 4),
    [coverUrls]
  );

  if (urls.length === 0) {
    return (
      <View style={[styles.fallback, { width: size, height: size, borderRadius }]}>
        <Ionicons name="musical-notes" size={Math.round(size * 0.34)} color="rgba(255,255,255,0.32)" />
      </View>
    );
  }

  if (urls.length === 1) {
    return (
      <Image
        source={{ uri: urls[0] }}
        style={{ width: size, height: size, borderRadius }}
        contentFit="cover"
      />
    );
  }

  const half = size / 2;
  const gap = 2;
  const cell = (size - gap) / 2;

  return (
    <View style={[styles.grid, { width: size, height: size, borderRadius, gap }]}>
      {urls.slice(0, 4).map((uri, i) => (
        <Image
          key={`${uri}-${i}`}
          source={{ uri }}
          style={{ width: cell, height: cell }}
          contentFit="cover"
        />
      ))}
      {urls.length === 3 ? (
        <View style={{ width: cell, height: cell, backgroundColor: "#121218" }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: "#1a1a22",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    overflow: "hidden",
    backgroundColor: "#121218",
  },
});
