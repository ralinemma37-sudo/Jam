import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Image, StyleSheet, View } from "react-native";

const DICEBEAR = "dicebear.com";

type Props = {
  uri: string | null | undefined;
  size?: number;
};

/** Silhouette type Instagram / TikTok si pas de photo ou avatar générique. */
export function PersonAvatar({ uri, size = 28 }: Props) {
  const s = size;
  const showImage =
    !!uri &&
    uri.length > 0 &&
    !uri.includes(DICEBEAR) &&
    (uri.startsWith("http://") || uri.startsWith("https://") || uri.startsWith("file:"));

  if (showImage) {
    return <Image source={{ uri }} style={[styles.img, { width: s, height: s, borderRadius: s / 2 }]} />;
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: s,
          height: s,
          borderRadius: s / 2,
        },
      ]}
    >
      <Ionicons name="person" size={Math.round(s * 0.52)} color="rgba(255,255,255,0.55)" />
    </View>
  );
}

const styles = StyleSheet.create({
  img: { backgroundColor: "rgba(255,255,255,0.06)" },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
});
