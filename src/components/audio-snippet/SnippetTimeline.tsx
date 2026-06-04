import React, { useCallback, useRef, useState } from "react";
import { LayoutChangeEvent, PanResponder, StyleSheet, View } from "react-native";

import { clampSnippetRange, ratioToTime, timeToRatio } from "@/src/lib/audioSnippet/snippetMath";

const HANDLE_W = 22;

type Props = {
  previewDurationSec: number;
  maxSnippetSec: number;
  startTime: number;
  endTime: number;
  playheadTime?: number;
  onChange: (startTime: number, endTime: number) => void;
};

export function SnippetTimeline({
  previewDurationSec,
  maxSnippetSec,
  startTime,
  endTime,
  playheadTime,
  onChange,
}: Props) {
  const [width, setWidth] = useState(0);
  const dragRef = useRef<"start" | "end" | null>(null);
  const rangeRef = useRef({ startTime, endTime });
  rangeRef.current = { startTime, endTime };

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
  }, []);

  const timeFromX = useCallback(
    (x: number) => {
      if (width <= HANDLE_W * 2) return 0;
      const inner = width - HANDLE_W * 2;
      const ratio = (x - HANDLE_W) / inner;
      return ratioToTime(ratio, previewDurationSec);
    },
    [previewDurationSec, width]
  );

  const applyDrag = useCallback(
    (handle: "start" | "end", x: number) => {
      const t = timeFromX(x);
      const cur = rangeRef.current;
      const next =
        handle === "start"
          ? clampSnippetRange({
              startTime: t,
              endTime: cur.endTime,
              previewDurationSec,
              maxSnippetSec,
              anchor: "start",
            })
          : clampSnippetRange({
              startTime: cur.startTime,
              endTime: t,
              previewDurationSec,
              maxSnippetSec,
              anchor: "end",
            });
      onChange(next.startTime, next.endTime);
    },
    [maxSnippetSec, onChange, previewDurationSec, timeFromX]
  );

  const panStart = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        dragRef.current = "start";
      },
      onPanResponderMove: (_, g) => {
        if (dragRef.current === "start") applyDrag("start", g.moveX);
      },
      onPanResponderRelease: () => {
        dragRef.current = null;
      },
      onPanResponderTerminate: () => {
        dragRef.current = null;
      },
    })
  ).current;

  const panEnd = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        dragRef.current = "end";
      },
      onPanResponderMove: (_, g) => {
        if (dragRef.current === "end") applyDrag("end", g.moveX);
      },
      onPanResponderRelease: () => {
        dragRef.current = null;
      },
      onPanResponderTerminate: () => {
        dragRef.current = null;
      },
    })
  ).current;

  const startLeft = width > 0 ? HANDLE_W + timeToRatio(startTime, previewDurationSec) * (width - HANDLE_W * 2) - HANDLE_W / 2 : 0;
  const endLeft = width > 0 ? HANDLE_W + timeToRatio(endTime, previewDurationSec) * (width - HANDLE_W * 2) - HANDLE_W / 2 : 0;
  const selLeft = startLeft + HANDLE_W / 2;
  const selWidth = Math.max(8, endLeft - startLeft);

  const playLeft =
    playheadTime != null && width > 0
      ? HANDLE_W + timeToRatio(playheadTime, previewDurationSec) * (width - HANDLE_W * 2) - 1
      : null;

  return (
    <View style={styles.track} onLayout={onLayout}>
      <View style={styles.rail} />
      {width > 0 ? (
        <>
          <View style={[styles.selection, { left: selLeft, width: selWidth }]} />
          {playLeft != null ? <View style={[styles.playhead, { left: playLeft }]} /> : null}
          <View style={[styles.handle, { left: startLeft }]} {...panStart.panHandlers}>
            <View style={styles.handleKnob} />
          </View>
          <View style={[styles.handle, { left: endLeft }]} {...panEnd.panHandlers}>
            <View style={styles.handleKnob} />
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 48,
    justifyContent: "center",
    marginVertical: 8,
  },
  rail: {
    position: "absolute",
    left: HANDLE_W,
    right: HANDLE_W,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  selection: {
    position: "absolute",
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(160,120,255,0.55)",
    top: 21,
  },
  playhead: {
    position: "absolute",
    width: 2,
    height: 28,
    top: 10,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 1,
  },
  handle: {
    position: "absolute",
    width: HANDLE_W,
    height: 48,
    top: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  handleKnob: {
    width: 14,
    height: 32,
    borderRadius: 7,
    backgroundColor: "rgba(255,255,255,0.95)",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
