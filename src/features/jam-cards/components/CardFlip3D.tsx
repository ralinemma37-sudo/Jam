import type { SharedValue } from "react-native-reanimated";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from "react-native-reanimated";

const PERSPECTIVE = 1200;

export type CardFlipDirection = 1 | -1;

type Props = {
  width: number;
  height: number;
  borderRadius?: number;
  /** 0 = face, 1 = dos (piloté par le parent + gestes). */
  progress: SharedValue<number>;
  /** 1 = swipe L→R (charnière gauche), −1 = swipe R→L (charnière droite). */
  direction: SharedValue<CardFlipDirection>;
  isFlipped: boolean;
  front: React.ReactNode;
  back: React.ReactNode;
};

/**
 * Flip Y bidirectionnel : `progress` × `direction` pilote la rotation des deux faces.
 */
export function CardFlip3D({
  width,
  height,
  borderRadius = 0,
  progress,
  direction,
  isFlipped,
  front,
  back,
}: Props) {
  const frontStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, progress.value));
    const d = direction.value;
    const frontDeg = p * d * 180;
    const opacity = interpolate(p, [0, 0.48, 0.52, 1], [1, 0, 0, 0], Extrapolation.CLAMP);
    return {
      opacity,
      zIndex: p < 0.5 ? 2 : 0,
      transform: [{ perspective: PERSPECTIVE }, { rotateY: `${frontDeg}deg` }],
    };
  });

  const backStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, progress.value));
    const d = direction.value;
    const frontDeg = p * d * 180;
    const backDeg = frontDeg + d * 180;
    const opacity = interpolate(p, [0, 0.48, 0.52, 1], [0, 1, 1, 1], Extrapolation.CLAMP);
    return {
      opacity,
      zIndex: p >= 0.5 ? 2 : 0,
      transform: [{ perspective: PERSPECTIVE }, { rotateY: `${backDeg}deg` }],
    };
  });

  const frontPointer = isFlipped ? "none" : "auto";
  const backPointer = isFlipped ? "auto" : "none";

  return (
    <View
      style={[styles.slot, { width, height, borderRadius }]}
      collapsable={false}
      pointerEvents="box-none"
    >
      <Animated.View
        pointerEvents={frontPointer}
        style={[styles.face, { width, height, borderRadius }, frontStyle]}
      >
        {front}
      </Animated.View>
      <Animated.View
        pointerEvents={backPointer}
        style={[styles.face, { width, height, borderRadius }, backStyle]}
      >
        {back}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    overflow: "hidden",
    backgroundColor: "#0a0a0c",
  },
  face: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
  },
});
