import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { JAM, type JamSurfaceVariant } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";

const GLASS_BG = "rgba(255,255,255,0.16)";
const GLASS_BORDER = "rgba(255,255,255,0.25)";
const MATTE_BG = "#0B0B0F";
const MATTE_BORDER = "rgba(255,255,255,0.06)";
const JAM_BORDER = "rgba(255,255,255,0.28)";

type Props = {
  variant: JamSurfaceVariant;
  children: React.ReactNode;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  radius?: number;
};

export function JamSurface({
  variant,
  children,
  style,
  contentStyle,
  radius = 26,
}: Props) {
  const shadowStyle =
    variant === "jam"
      ? JAM.shadow.jam
      : variant === "glass"
      ? JAM.shadow.soft
      : JAM.shadow.cardLift;

  const borderColor =
    variant === "glass" ? GLASS_BORDER : variant === "jam" ? JAM_BORDER : MATTE_BORDER;

  const backgroundColor =
    variant === "glass" ? GLASS_BG : variant === "matte" ? MATTE_BG : "transparent";

  const r = { borderRadius: radius };

  return (
    <View
      style={[
        styles.outer,
        {
          borderRadius: radius,
          borderColor,
          backgroundColor: variant === "jam" ? "transparent" : backgroundColor,
          ...shadowStyle,
        },
        style,
      ]}
    >
      <View style={[styles.clip, r]}>
        {variant === "glass" ? (
          <LinearGradient
            colors={["rgba(255,255,255,0.08)", "transparent"]}
            locations={[0, 0.18]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, r]}
          />
        ) : null}

        {variant === "jam" ? (
          <LinearGradient
            colors={[...PASTEL_GRADIENT]}
            start={JAM.gradientStart}
            end={JAM.gradientEnd}
            style={[StyleSheet.absoluteFill, r]}
          />
        ) : null}

        <View style={[styles.content, contentStyle]}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: "transparent",
  },
  clip: {
    overflow: "hidden",
    margin: 0,
    alignSelf: "stretch",
  },
  content: {},
});
