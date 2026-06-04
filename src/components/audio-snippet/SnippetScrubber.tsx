import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from "react-native-reanimated";

import { AudioWaveform } from "@/src/components/audio-snippet/AudioWaveform";
import { clampSnippetStart } from "@/src/lib/audioSnippet/snippetMath";

type Props = {
  seed: string;
  previewDurationSec: number;
  snippetDurationSec: number;
  startTime: number;
  onStartTimeChange: (startTime: number) => void;
  onScrubEnd?: (startTime: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  playheadTime?: number;
};

const HANDLE_W = 4;

function computeLayout(
  trackWidth: number,
  previewDurationSec: number,
  snippetDurationSec: number,
  startTime: number
) {
  const windowRatio = Math.min(1, snippetDurationSec / Math.max(1, previewDurationSec));
  const windowW = trackWidth * windowRatio;
  const maxLeft = Math.max(0, trackWidth - windowW);
  const maxStart = Math.max(0, previewDurationSec - snippetDurationSec);
  const clampedStart = clampSnippetStart(startTime, snippetDurationSec, previewDurationSec);
  const left = maxStart > 0 ? (clampedStart / maxStart) * maxLeft : 0;
  return { windowW, maxLeft, maxStart, clampedStart, left };
}

function leftToStartTime(
  left: number,
  maxLeft: number,
  maxStart: number,
  snippetDurationSec: number,
  previewDurationSec: number
) {
  const ratio = maxLeft > 0 ? left / maxLeft : 0;
  return clampSnippetStart(ratio * maxStart, snippetDurationSec, previewDurationSec);
}

function SnippetScrubberInner({
  seed,
  previewDurationSec,
  snippetDurationSec,
  startTime,
  onStartTimeChange,
  onScrubEnd,
  onDragStart,
  onDragEnd,
  playheadTime,
}: Props) {
  const layoutRef = useRef({ maxLeft: 0, maxStart: 0, trackWidth: 0 });
  const isDraggingRef = useRef(false);

  const onStartTimeChangeRef = useRef(onStartTimeChange);
  const onScrubEndRef = useRef(onScrubEnd);
  const onDragStartRef = useRef(onDragStart);
  const onDragEndRef = useRef(onDragEnd);
  onStartTimeChangeRef.current = onStartTimeChange;
  onScrubEndRef.current = onScrubEnd;
  onDragStartRef.current = onDragStart;
  onDragEndRef.current = onDragEnd;

  const translateX = useSharedValue(0);
  const grantLeftSv = useSharedValue(0);
  const maxLeftSv = useSharedValue(0);
  const windowWsv = useSharedValue(48);
  const isDraggingSv = useSharedValue(false);

  const previewDurationRef = useRef(previewDurationSec);
  const snippetDurationRef = useRef(snippetDurationSec);
  previewDurationRef.current = previewDurationSec;
  snippetDurationRef.current = snippetDurationSec;

  const endTime = Math.min(previewDurationSec, startTime + snippetDurationSec);

  const setRailLeft = useCallback(
    (left: number, windowW: number) => {
      translateX.value = left;
      windowWsv.value = Math.max(HANDLE_W * 2 + 8, windowW);
    },
    [translateX, windowWsv]
  );

  const syncFromStartTime = useCallback(
    (t: number) => {
      const tw = layoutRef.current.trackWidth;
      if (tw <= 0) return;
      const layout = computeLayout(
        tw,
        previewDurationRef.current,
        snippetDurationRef.current,
        t
      );
      setRailLeft(layout.left, layout.windowW);
    },
    [setRailLeft]
  );

  useEffect(() => {
    if (isDraggingRef.current) return;
    syncFromStartTime(startTime);
  }, [startTime, snippetDurationSec, previewDurationSec, syncFromStartTime]);

  const commitDrag = useCallback((leftPx: number) => {
    const { maxLeft, maxStart, trackWidth } = layoutRef.current;
    if (trackWidth <= 0) return;
    const nextStart = leftToStartTime(
      leftPx,
      maxLeft,
      maxStart,
      snippetDurationRef.current,
      previewDurationRef.current
    );
    const layout = computeLayout(
      trackWidth,
      previewDurationRef.current,
      snippetDurationRef.current,
      nextStart
    );
    setRailLeft(layout.left, layout.windowW);
    isDraggingRef.current = false;
    isDraggingSv.value = false;
    onDragEndRef.current?.();
    onStartTimeChangeRef.current(nextStart);
    onScrubEndRef.current?.(nextStart);
  }, [isDraggingSv, setRailLeft]);

  const beginDrag = useCallback(() => {
    isDraggingRef.current = true;
    isDraggingSv.value = true;
    onDragStartRef.current?.();
  }, [isDraggingSv]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .activeOffsetX([-2, 2])
        .failOffsetY([-24, 24])
        .onBegin(() => {
          isDraggingSv.value = true;
          grantLeftSv.value = translateX.value;
          runOnJS(beginDrag)();
        })
        .onUpdate((e) => {
          const next = Math.max(
            0,
            Math.min(maxLeftSv.value, grantLeftSv.value + e.translationX)
          );
          translateX.value = next;
        })
        .onEnd(() => {
          runOnJS(commitDrag)(translateX.value);
        })
        .onFinalize(() => {
          isDraggingSv.value = false;
        }),
    [beginDrag, commitDrag, grantLeftSv, isDraggingSv, maxLeftSv, translateX]
  );

  const windowStyle = useAnimatedStyle(() => ({
    width: windowWsv.value,
    transform: [{ translateX: translateX.value }],
  }));

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const trackWidth = e.nativeEvent.layout.width;
      const layout = computeLayout(trackWidth, previewDurationSec, snippetDurationSec, startTime);
      layoutRef.current = {
        trackWidth,
        maxLeft: layout.maxLeft,
        maxStart: layout.maxStart,
      };
      maxLeftSv.value = layout.maxLeft;
      if (!isDraggingRef.current) {
        setRailLeft(layout.left, layout.windowW);
      }
    },
    [previewDurationSec, snippetDurationSec, setRailLeft, startTime, maxLeftSv]
  );

  return (
    <View style={styles.wrap} onLayout={onLayout}>
      <AudioWaveform
        seed={seed}
        previewDurationSec={previewDurationSec}
        startTime={startTime}
        endTime={endTime}
        playheadTime={playheadTime}
        height={64}
      />
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.selection, windowStyle]}>
          <View style={styles.handleLeft} />
          <View style={styles.handleRight} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export const SnippetScrubber = React.memo(SnippetScrubberInner);

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    minHeight: 64,
    justifyContent: "center",
    paddingVertical: 6,
  },
  selection: {
    position: "absolute",
    left: 0,
    top: 4,
    bottom: 4,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "rgba(200,160,255,0.95)",
    backgroundColor: "rgba(140,100,255,0.28)",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "stretch",
    overflow: "hidden",
  },
  handleLeft: {
    width: HANDLE_W,
    marginLeft: -1,
    backgroundColor: "#fff",
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
  },
  handleRight: {
    width: HANDLE_W,
    marginRight: -1,
    backgroundColor: "#fff",
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
  },
});
