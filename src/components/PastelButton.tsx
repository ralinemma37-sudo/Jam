import { PastelGradient } from "@/src/components/PastelGradient";
import React from "react";
import { Pressable, StyleSheet, Text, ViewStyle } from "react-native";

export function PastelButton({
  label,
  onPress,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [{ opacity: disabled ? 0.6 : 1 }, pressed && { transform: [{ scale: 0.99 }] }]}>
      <PastelGradient style={[styles.btn, style]}>
        <Text style={styles.text}>{label}</Text>
      </PastelGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    color: "#0b0b10",
    fontWeight: "900",
    fontSize: 14,
  },
});
