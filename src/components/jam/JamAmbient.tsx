import { JAM } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Dimensions, StyleSheet, View } from "react-native";

const { width: W, height: H } = Dimensions.get("window");

/**
 * Halos néon très doux derrière certains écrans (alignés sur la palette Jam).
 */
export function JamAmbient() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={[JAM.canvas.sunken, JAM.canvas.base, "#0a0a12"]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
      />
      <View
        style={[
          styles.blob,
          {
            top: -H * 0.08,
            left: -W * 0.15,
            backgroundColor: "rgba(0, 102, 255, 0.14)",
          },
        ]}
      />
      <View
        style={[
          styles.blob,
          {
            bottom: H * 0.1,
            right: -W * 0.2,
            backgroundColor: "rgba(255, 79, 219, 0.12)",
          },
        ]}
      />
      <View
        style={[
          styles.blobSm,
          {
            top: H * 0.35,
            right: W * 0.05,
            backgroundColor: "rgba(255, 219, 77, 0.1)",
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  blob: {
    position: "absolute",
    width: W * 0.75,
    height: W * 0.75,
    borderRadius: 999,
    opacity: 1,
  },
  blobSm: {
    position: "absolute",
    width: W * 0.45,
    height: W * 0.45,
    borderRadius: 999,
  },
});
