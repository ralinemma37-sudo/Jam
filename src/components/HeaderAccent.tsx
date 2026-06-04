import { PastelGlow } from "@/src/components/PastelGlow";
import { COLORS } from "@/src/theme/colors";
import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";

export function HeaderAccent({
  title,
  right,
  style,
}: {
  title: string;
  right?: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.header, style]}>
      {/* halo pastel discret */}
      <View style={styles.glowBox}>
        <PastelGlow opacity={0.14} />
      </View>

      <Text style={styles.title}>{title}</Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: 6,
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  glowBox: {
    ...StyleSheet.absoluteFillObject,
  },
  title: {
    color: COLORS.text,
    fontWeight: "900",
    fontSize: 16,
  },
  right: {
    minWidth: 44,
    alignItems: "flex-end",
    justifyContent: "center",
  },
});
