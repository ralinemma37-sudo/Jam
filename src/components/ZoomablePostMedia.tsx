import React, { useCallback } from "react";
import { Image, ImageStyle, StyleProp, StyleSheet, ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const AnimatedImage = Animated.createAnimatedComponent(Image);

type Props = {
  uri: string;
  imageStyle?: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  /** Si false : uniquement le zoom (ex. aperçu création). */
  tapEnabled?: boolean;
  onSingleTap: () => void;
  onDoubleTap: () => void;
  minScale?: number;
  maxScale?: number;
};

/**
 * Média plein cadre avec pince (zoom) + tap / double tap.
 * Placer en premier enfant de la carte ; overlays absolus au-dessus gardent la priorité tactile.
 */
export function ZoomablePostMedia({
  uri,
  imageStyle,
  containerStyle,
  tapEnabled = true,
  onSingleTap,
  onDoubleTap,
  minScale = 1,
  maxScale = 4,
}: Props) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);

  const singleTap = useCallback(() => {
    onSingleTap();
  }, [onSingleTap]);

  const doubleTap = useCallback(() => {
    onDoubleTap();
  }, [onDoubleTap]);

  const pinchGesture = Gesture.Pinch()
    .onUpdate((e) => {
      "worklet";
      const next = savedScale.value * e.scale;
      scale.value = Math.min(maxScale, Math.max(minScale, next));
    })
    .onEnd(() => {
      "worklet";
      scale.value = withTiming(1);
      savedScale.value = 1;
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      runOnJS(doubleTap)();
    });

  const singleTapGesture = Gesture.Tap()
    .numberOfTaps(1)
    .onEnd(() => {
      runOnJS(singleTap)();
    });

  const taps = Gesture.Exclusive(doubleTapGesture, singleTapGesture);
  const root = tapEnabled ? Gesture.Simultaneous(pinchGesture, taps) : pinchGesture;

  const zoomStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={root}>
      <Animated.View style={[styles.fill, containerStyle]}>
        <AnimatedImage
          source={{ uri }}
          style={[styles.fill, imageStyle, zoomStyle]}
          resizeMode="cover"
        />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
});
