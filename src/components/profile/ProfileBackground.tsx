import { COLORS } from "@/src/theme/colors";
import React from "react";
import { StyleSheet, View } from "react-native";
import type { ProfileBg } from "./profilePrefs";

export function ProfileBackground({ variant }: { variant: ProfileBg }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.background }]} />

      {/* ✅ Soft blobs (indispensable pour faire ressortir le glass) */}
      <View style={StyleSheet.absoluteFill}>
        <View style={[styles.blob, styles.blobA]} />
        <View style={[styles.blob, styles.blobB]} />
        <View style={[styles.blob, styles.blobC]} />
        <View style={styles.vignette} />
      </View>

      {variant === "grid" ? (
        <View style={StyleSheet.absoluteFill}>
          <View style={[styles.gridLayer, styles.gridH]} />
          <View style={[styles.gridLayer, styles.gridV]} />
        </View>
      ) : null}

      {variant === "noise" ? (
        <View style={StyleSheet.absoluteFill}>
          <View style={styles.noiseDots} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  blob: {
    position: "absolute",
    width: 420,
    height: 420,
    borderRadius: 999,
    opacity: 0.14,
  },
  // pastel colors as “light”, NOT gradient (ok avec tes règles)
  blobA: {
    left: -160,
    top: -140,
    backgroundColor: "rgba(154,215,255,0.55)",
  },
  blobB: {
    right: -170,
    top: 120,
    backgroundColor: "rgba(243,166,207,0.50)",
  },
  blobC: {
    left: -120,
    bottom: -220,
    backgroundColor: "rgba(255,226,166,0.45)",
  },

  gridLayer: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.28,
  },
  gridH: {
    backgroundColor: "transparent",
    borderTopWidth: 1,
    borderColor: "rgba(235,235,235,0.06)",
    shadowColor: "rgba(235,235,235,0.06)",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  gridV: {
    backgroundColor: "transparent",
    borderLeftWidth: 1,
    borderColor: "rgba(235,235,235,0.05)",
    shadowColor: "rgba(235,235,235,0.05)",
    shadowOffset: { width: 18, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },

  noiseDots: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.12,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.03)",
  },

  vignette: {
    ...StyleSheet.absoluteFillObject,
    shadowColor: "#000",
    shadowOpacity: 0.62,
    shadowRadius: 55,
  },
});
