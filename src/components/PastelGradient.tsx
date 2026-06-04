import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { JAM } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { ImageBackground, StyleSheet, View } from "react-native";

const MESH = require("../../assets/jam-mesh-gradient.png");

type Props = {
  children?: React.ReactNode;
  style?: object;
  /** `mesh` = image officielle Jam (fluid). `linear` = ancien dégradé linéaire. */
  variant?: "mesh" | "linear";
};

export function PastelGradient({ children, style, variant = "mesh" }: Props) {
  if (variant === "linear") {
    return (
      <LinearGradient
        colors={[...PASTEL_GRADIENT]}
        start={JAM.gradientStart}
        end={JAM.gradientEnd}
        style={style}
      >
        {children}
      </LinearGradient>
    );
  }

  return (
    <ImageBackground
      source={MESH}
      style={[styles.meshRoot, style]}
      imageStyle={styles.meshImage}
      resizeMode="cover"
    >
      {children != null ? <View style={StyleSheet.absoluteFill}>{children}</View> : null}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  meshRoot: { overflow: "hidden", flexGrow: 1, alignSelf: "stretch" },
  meshImage: { width: "100%", height: "100%" },
});
