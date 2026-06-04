import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { timeToRatio, waveformHeights } from "@/src/lib/audioSnippet/snippetMath";

type Props = {
  seed: string;
  previewDurationSec: number;
  startTime: number;
  endTime: number;
  playheadTime?: number;
  height?: number;
};

function AudioWaveformInner({
  seed,
  previewDurationSec,
  startTime,
  endTime,
  playheadTime,
  height = 56,
}: Props) {
  const bars = useMemo(() => waveformHeights(seed, 52), [seed]);
  const startR = timeToRatio(startTime, previewDurationSec);
  const endR = timeToRatio(endTime, previewDurationSec);
  const playR =
    playheadTime != null ? timeToRatio(playheadTime, previewDurationSec) : null;

  return (
    <View style={[styles.wrap, { height }]}>
      {bars.map((h, i) => {
        const r = i / Math.max(1, bars.length - 1);
        const inSelection = r >= startR && r <= endR;
        const isPlayhead = playR != null && Math.abs(r - playR) < 0.02;
        return (
          <View
            key={i}
            style={[
              styles.bar,
              {
                height: Math.max(4, h * (height - 8)),
                backgroundColor: isPlayhead
                  ? "rgba(255,255,255,0.95)"
                  : inSelection
                    ? "rgba(180,140,255,0.92)"
                    : "rgba(255,255,255,0.22)",
              },
            ]}
          />
        );
      })}
    </View>
  );
}

export const AudioWaveform = React.memo(AudioWaveformInner);

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 2,
    paddingHorizontal: 2,
  },
  bar: {
    flex: 1,
    borderRadius: 2,
    minWidth: 2,
  },
});
