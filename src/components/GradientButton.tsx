import { PASTEL_GRADIENT, PASTEL_TEXT_ON } from "@/src/components/pastel";
import { JAM } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Pressable, StyleSheet, Text, ViewStyle } from "react-native";

export function GradientButton({
  label,
  onPress,
  disabled,
  style,
  size = "md",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { opacity: disabled ? 0.55 : 1 },
        pressed && !disabled ? { transform: [{ scale: 0.99 }] } : null,
      ]}
    >
      <LinearGradient
        colors={[...PASTEL_GRADIENT]}
        start={JAM.gradientStart}
        end={JAM.gradientEnd}
        style={[
          styles.base,
          size === "sm" && styles.sm,
          size === "lg" && styles.lg,
          style,
        ]}
      >
        <Text style={styles.text}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export default GradientButton;

const styles = StyleSheet.create({
  base: {
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  sm: { paddingVertical: 10, paddingHorizontal: 14 },
  lg: { paddingVertical: 14, paddingHorizontal: 18 },
  text: {
    color: PASTEL_TEXT_ON,
    fontWeight: "900",
    fontSize: 14,
  },
});
