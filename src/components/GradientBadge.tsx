import { PASTEL_GRADIENT, PASTEL_TEXT_ON } from "@/src/components/pastel";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, Text, ViewStyle } from "react-native";

export function GradientBadge({
  label,
  style,
}: {
  label: string;
  style?: ViewStyle;
}) {
  return (
    <LinearGradient
      colors={[...PASTEL_GRADIENT]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[styles.badge, style]}
    >
      <Text style={styles.text} numberOfLines={1}>
        {label}
      </Text>
    </LinearGradient>
  );
}

// ✅ export default aussi (super safe)
export default GradientBadge;

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  text: {
    color: PASTEL_TEXT_ON,
    fontWeight: "900",
    fontSize: 12,
  },
});
