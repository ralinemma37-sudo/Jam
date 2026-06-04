import { JAM } from "@/src/theme/jamTokens";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

const REVEAL_WIDTH = 64;
const SPRING = { damping: 22, stiffness: 320 };

type Props = {
  time: string;
  mine?: boolean;
  children: React.ReactNode;
};

/** Heure masquée ; glisser la bulle vers la gauche pour l’afficher (style Instagram). */
export function SwipeRevealTimestamp({ time, mine = false, children }: Props) {
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 9999])
    .failOffsetY([-18, 18])
    .onBegin(() => {
      startX.value = translateX.value;
    })
    .onUpdate((e) => {
      const next = startX.value + e.translationX;
      translateX.value = Math.min(0, Math.max(-REVEAL_WIDTH, next));
    })
    .onEnd(() => {
      translateX.value = withSpring(0, SPRING);
    })
    .onFinalize(() => {
      translateX.value = withSpring(0, SPRING);
    });

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const timeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, -12, -REVEAL_WIDTH], [0, 0.5, 1]),
  }));

  if (!time) {
    return <View style={styles.wrap}>{children}</View>;
  }

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.timeSlot, timeStyle]} pointerEvents="none">
        <Text style={styles.timeText}>{time}</Text>
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View
          style={[styles.slide, mine ? styles.slideMine : styles.slideOther, slideStyle]}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    overflow: "hidden",
    marginBottom: 14,
  },
  timeSlot: {
    position: "absolute",
    right: 2,
    top: 0,
    bottom: 0,
    width: REVEAL_WIDTH - 4,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  timeText: {
    fontSize: 11,
    fontWeight: "600",
    color: JAM.text.tertiary,
    letterSpacing: -0.2,
  },
  slide: {
    width: "100%",
  },
  slideMine: {
    alignItems: "flex-end",
  },
  slideOther: {
    alignItems: "flex-start",
  },
});
