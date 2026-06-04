import { useJamTheme } from "@/src/theme/JamThemeContext";
import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, ViewStyle } from "react-native";

/** Petits points (plus discret qu’un anneau qui tourne). */
export function GradientSpinner({
  size = 28,
  style,
}: {
  size?: number;
  style?: ViewStyle;
}) {
  const { colors } = useJamTheme();
  const dot = size * 0.22;
  const gap = size * 0.18;
  const a1 = useRef(new Animated.Value(0.35)).current;
  const a2 = useRef(new Animated.Value(0.35)).current;
  const a3 = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const mk = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.28, duration: 260, useNativeDriver: true }),
        ])
      );
    const l1 = mk(a1, 0);
    const l2 = mk(a2, 120);
    const l3 = mk(a3, 240);
    l1.start();
    l2.start();
    l3.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [a1, a2, a3]);

  const dotColor = colors.textMuted;

  return (
    <View style={[{ flexDirection: "row", alignItems: "center", height: size }, style]}>
      <Animated.View
        style={[
          styles.dot,
          {
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            marginRight: gap,
            backgroundColor: dotColor,
            opacity: a1,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.dot,
          {
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            marginRight: gap,
            backgroundColor: dotColor,
            opacity: a2,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.dot,
          {
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: dotColor,
            opacity: a3,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  dot: {},
});

export default GradientSpinner;
