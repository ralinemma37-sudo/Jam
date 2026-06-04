import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { SnippetDurationPicker } from "@/src/components/audio-snippet/SnippetDurationPicker";
import { SnippetScrubber } from "@/src/components/audio-snippet/SnippetScrubber";
import {
  buildSnippetSelection,
  clampSnippetStart,
  defaultSnippetRange,
  formatSnippetTime,
  rangeFromStartAndDuration,
  resolveSnippetDurationLimits,
} from "@/src/lib/audioSnippet/snippetMath";
import type { AudioSnippetSelection, AudioSnippetSource } from "@/src/lib/audioSnippet/types";
import {
  DEFAULT_PREVIEW_DURATION_SEC,
  SNIPPET_DURATION_MAX_SEC,
  SNIPPET_DURATION_MIN_SEC,
} from "@/src/lib/audioSnippet/types";
import { useSnippetPlayback } from "@/src/lib/audioSnippet/useSnippetPlayback";

export type AudioSnippetEditorProps = {
  trackId: string;
  title: string;
  artist: string;
  previewUrl: string;
  source: AudioSnippetSource;
  initialSnippet?: AudioSnippetSelection | null;
  /** Durée de la vidéo attachée — plafonne l’extrait (style Instagram). */
  mediaDurationSec?: number | null;
  onSnippetChange: (snippet: AudioSnippetSelection) => void;
};

function clampDurationChoice(
  sec: number,
  limits: { min: number; max: number }
): number {
  return Math.max(limits.min, Math.min(limits.max, Math.round(sec)));
}

export function AudioSnippetEditor({
  trackId,
  title,
  artist,
  previewUrl,
  source,
  initialSnippet,
  mediaDurationSec,
  onSnippetChange,
}: AudioSnippetEditorProps) {
  const {
    loading,
    playing,
    positionSec,
    loadedDurationSec,
    playSegmentFromStart,
    toggleSegment,
    preload,
  } = useSnippetPlayback(previewUrl);

  useEffect(() => {
    if (previewUrl) void preload();
  }, [previewUrl, preload]);

  const previewDurationSec = useMemo(
    () =>
      Math.max(
        SNIPPET_DURATION_MIN_SEC,
        loadedDurationSec ?? initialSnippet?.previewDurationSec ?? DEFAULT_PREVIEW_DURATION_SEC
      ),
    [initialSnippet?.previewDurationSec, loadedDurationSec]
  );

  const durationLimits = useMemo(
    () => resolveSnippetDurationLimits(previewDurationSec, mediaDurationSec),
    [mediaDurationSec, previewDurationSec]
  );
  const maxDurationSec = Math.floor(durationLimits.max);

  const [snippetDurationSec, setSnippetDurationSec] = useState(10);
  const [startTime, setStartTime] = useState(0);

  const initKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const initKey =
      initialSnippet && initialSnippet.trackId === trackId
        ? `saved:${trackId}:${initialSnippet.startTime}:${initialSnippet.duration}`
        : `default:${trackId}:${previewDurationSec}:${mediaDurationSec ?? ""}`;
    if (initKeyRef.current === initKey) return;
    initKeyRef.current = initKey;

    if (initialSnippet && initialSnippet.trackId === trackId) {
      const dur = clampDurationChoice(initialSnippet.duration, durationLimits);
      setSnippetDurationSec(dur);
      setStartTime(
        clampSnippetStart(initialSnippet.startTime, dur, previewDurationSec, maxDurationSec)
      );
      return;
    }
    const d = defaultSnippetRange(previewDurationSec, undefined, mediaDurationSec);
    setSnippetDurationSec(
      clampDurationChoice(d.endTime - d.startTime, durationLimits)
    );
    setStartTime(d.startTime);
  }, [trackId, initialSnippet, previewDurationSec, mediaDurationSec, durationLimits]);

  useEffect(() => {
    if (mediaDurationSec == null) return;
    setSnippetDurationSec((dur) => {
      const nextDur = clampDurationChoice(dur, durationLimits);
      setStartTime((start) =>
        clampSnippetStart(start, nextDur, previewDurationSec, maxDurationSec)
      );
      return nextDur;
    });
  }, [mediaDurationSec, durationLimits, previewDurationSec, maxDurationSec]);

  const { startTime: clampedStart, endTime } = useMemo(
    () =>
      rangeFromStartAndDuration(
        startTime,
        snippetDurationSec,
        previewDurationSec,
        maxDurationSec
      ),
    [maxDurationSec, previewDurationSec, snippetDurationSec, startTime]
  );

  const emitRef = useRef(onSnippetChange);
  emitRef.current = onSnippetChange;

  const lastEmitKeyRef = useRef("");

  useEffect(() => {
    const key = `${trackId}|${clampedStart}|${endTime}|${previewDurationSec}|${previewUrl}|${source}`;
    if (lastEmitKeyRef.current === key) return;
    lastEmitKeyRef.current = key;
    emitRef.current(
      buildSnippetSelection({
        trackId,
        title,
        artist,
        previewUrl,
        source,
        startTime: clampedStart,
        endTime,
        previewDurationSec,
        maxSnippetSec: mediaDurationSec ?? undefined,
      })
    );
  }, [
    artist,
    clampedStart,
    endTime,
    previewDurationSec,
    previewUrl,
    source,
    title,
    trackId,
    mediaDurationSec,
  ]);

  const segmentAt = useCallback(
    (start: number) => {
      const { startTime: s, endTime: e } = rangeFromStartAndDuration(
        start,
        snippetDurationSec,
        previewDurationSec,
        maxDurationSec
      );
      return { startTime: s, endTime: e };
    },
    [maxDurationSec, previewDurationSec, snippetDurationSec]
  );

  const playAt = useCallback(
    (start: number) => {
      void playSegmentFromStart(segmentAt(start));
    },
    [playSegmentFromStart, segmentAt]
  );

  const handleDurationPick = useCallback(
    (sec: number) => {
      const next = clampDurationChoice(sec, durationLimits);
      const s = clampSnippetStart(clampedStart, next, previewDurationSec, maxDurationSec);
      setSnippetDurationSec(next);
      setStartTime(s);
      void playSegmentFromStart(segmentAt(s));
    },
    [clampedStart, durationLimits, maxDurationSec, playSegmentFromStart, previewDurationSec, segmentAt]
  );

  const handleScrubEnd = useCallback(
    (t: number) => {
      playAt(t);
    },
    [playAt]
  );

  const handleTogglePlay = useCallback(() => {
    void toggleSegment(segmentAt(clampedStart));
  }, [clampedStart, segmentAt, toggleSegment]);

  const labelStart = clampedStart;
  const labelEnd = Math.min(previewDurationSec, labelStart + snippetDurationSec);
  const labelDuration = Math.round((labelEnd - labelStart) * 10) / 10;

  return (
    <View style={styles.card}>
      <Text style={styles.sub} numberOfLines={1}>
        {title} · {artist}
      </Text>
      <Text style={styles.hint}>Choisis la durée, puis fais glisser la sélection sur la piste.</Text>

      <SnippetDurationPicker
        valueSec={snippetDurationSec}
        minSec={durationLimits.min}
        maxSec={maxDurationSec}
        onChange={handleDurationPick}
      />
      {mediaDurationSec != null && mediaDurationSec > 0 && maxDurationSec < SNIPPET_DURATION_MAX_SEC ? (
        <Text style={styles.capHint}>
          Adapté à ta vidéo ({Math.ceil(mediaDurationSec)} s) — extrait max {maxDurationSec} s.
        </Text>
      ) : maxDurationSec < SNIPPET_DURATION_MAX_SEC ? (
        <Text style={styles.capHint}>
          Preview courte ({Math.floor(maxDurationSec)}s max) — durées au-delà sont grisées.
        </Text>
      ) : null}

      <SnippetScrubber
        seed={trackId}
        previewDurationSec={previewDurationSec}
        snippetDurationSec={snippetDurationSec}
        startTime={clampedStart}
        onStartTimeChange={setStartTime}
        onScrubEnd={handleScrubEnd}
        playheadTime={playing ? positionSec : undefined}
      />

      <View style={styles.timesRow}>
        <View style={styles.timeCol}>
          <Text style={styles.timeLabel}>Début</Text>
          <Text style={styles.timeValue}>{formatSnippetTime(labelStart)}</Text>
        </View>
        <View style={styles.timeCol}>
          <Text style={styles.timeLabel}>Durée</Text>
          <Text style={styles.timeValue}>{labelDuration} s</Text>
        </View>
        <View style={styles.timeCol}>
          <Text style={styles.timeLabel}>Fin</Text>
          <Text style={styles.timeValue}>{formatSnippetTime(labelEnd)}</Text>
        </View>
      </View>

      <View style={styles.metaRow}>
        <Pressable
          onPress={handleTogglePlay}
          style={styles.playBtn}
          hitSlop={8}
          accessibilityLabel={playing ? "Pause" : "Lire l’extrait"}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Ionicons name={playing ? "pause" : "play"} size={22} color="#fff" />
          )}
        </Pressable>
        <Text style={styles.metaHint}>
          {playing ? "Lecture de l’extrait…" : "Glisse ou appuie sur lecture"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14, paddingVertical: 8 },
  sub: { color: "rgba(255,255,255,0.5)", fontSize: 13, fontWeight: "600" },
  hint: { color: "rgba(255,255,255,0.38)", fontSize: 12, fontWeight: "600", marginTop: -6 },
  capHint: {
    color: "rgba(255,255,255,0.38)",
    fontSize: 11,
    fontWeight: "600",
    marginTop: -4,
  },
  timesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  timeCol: { alignItems: "center", flex: 1 },
  timeLabel: {
    color: "rgba(255,255,255,0.38)",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  timeValue: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  playBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(140,100,255,0.45)",
    borderWidth: 1,
    borderColor: "rgba(200,160,255,0.4)",
  },
  metaHint: {
    color: "rgba(255,255,255,0.45)",
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
  },
});
