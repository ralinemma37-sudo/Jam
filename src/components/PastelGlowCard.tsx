import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { COLORS } from "@/src/theme/colors";
import { JAM } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";

export function PastelGlowCard({
  children,
  style,
  glowOpacity = 0.12,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  glowOpacity?: number;
}) {
  return (
    <View style={[styles.card, style]}>
      <LinearGradient
        colors={[...PASTEL_GRADIENT]}
        start={JAM.gradientStart}
        end={JAM.gradientEnd}
        style={[StyleSheet.absoluteFillObject, { opacity: glowOpacity }]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
});
