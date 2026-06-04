import { ZoomablePostMedia } from "@/src/components/ZoomablePostMedia";
import { ResizeMode, Video } from "expo-av";
import React, { useRef } from "react";
import { ImageStyle, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";

type Props = {
  uri: string;
  mediaType: "image" | "video";
  imageStyle?: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  tapEnabled?: boolean;
  isPaused: boolean;
  onSingleTap: () => void;
  onDoubleTapLike: () => void;
};

/**
 * Média fil : image (zoom) ou vidéo courte (boucle, pause avec le même geste que le feed).
 */
export function PostFeedMedia({
  uri,
  mediaType,
  imageStyle,
  containerStyle,
  tapEnabled = true,
  isPaused,
  onSingleTap,
  onDoubleTapLike,
}: Props) {
  const videoRef = useRef<Video | null>(null);

  if (mediaType !== "video") {
    return (
      <ZoomablePostMedia
        uri={uri}
        imageStyle={imageStyle}
        containerStyle={containerStyle}
        tapEnabled={tapEnabled}
        onSingleTap={onSingleTap}
        onDoubleTap={onDoubleTapLike}
      />
    );
  }

  const singleTap = () => onSingleTap();
  const doubleTap = () => onDoubleTapLike();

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

  if (!tapEnabled) {
    return (
      <View style={[styles.fill, containerStyle]}>
        <Video
          ref={videoRef}
          source={{ uri }}
          style={[styles.fill, imageStyle as object]}
          resizeMode={ResizeMode.COVER}
          isLooping
          shouldPlay={!isPaused}
          isMuted={false}
        />
      </View>
    );
  }

  return (
    <GestureDetector gesture={taps}>
      <View style={[styles.fill, containerStyle]}>
        <Video
          ref={videoRef}
          source={{ uri }}
          style={[styles.fill, imageStyle as object]}
          resizeMode={ResizeMode.COVER}
          isLooping
          shouldPlay={!isPaused}
          isMuted={false}
        />
      </View>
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
