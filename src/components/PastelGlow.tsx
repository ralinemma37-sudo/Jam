import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { JAM } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, View, ViewStyle } from "react-native";

export function PastelGlow({
  style,
  opacity = 0.1,
}: {
  style?: ViewStyle;
  opacity?: number;
}) {
  return (
    <View pointerEvents="none" style={[styles.wrap, style, { opacity }]}>
      <LinearGradient
        colors={[...PASTEL_GRADIENT]}
        start={JAM.gradientStart}
        end={JAM.gradientEnd}
        style={StyleSheet.absoluteFillObject}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
  },
});
