import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AudioWaveform } from "@/src/components/audio-snippet/AudioWaveform";
import { SnippetTimeline } from "@/src/components/audio-snippet/SnippetTimeline";
import {
  buildSnippetSelection,
  clampSnippetRange,
  defaultSnippetRange,
  formatSnippetTime,
  snippetDuration,
} from "@/src/lib/audioSnippet/snippetMath";
import type { AudioSnippetSelection, AudioSnippetSource } from "@/src/lib/audioSnippet/types";
import {
  DEFAULT_MAX_SNIPPET_SEC,
  DEFAULT_PREVIEW_DURATION_SEC,
} from "@/src/lib/audioSnippet/types";
import { useSnippetPlayback } from "@/src/lib/audioSnippet/useSnippetPlayback";

export type AudioSnippetSelectorProps = {
  visible: boolean;
  trackId: string;
  title: string;
  artist: string;
  previewUrl: string;
  source: AudioSnippetSource;
  maxSnippetSec?: number;
  initialSnippet?: AudioSnippetSelection | null;
  onClose: () => void;
  onValidate: (snippet: AudioSnippetSelection) => void;
};

export function AudioSnippetSelector({
  visible,
  trackId,
  title,
  artist,
  previewUrl,
  source,
  maxSnippetSec = DEFAULT_MAX_SNIPPET_SEC,
  initialSnippet,
  onClose,
  onValidate,
}: AudioSnippetSelectorProps) {
  const insets = useSafeAreaInsets();
  const { loading, playing, positionSec, loadedDurationSec, toggleSegment, pause, unload } =
    useSnippetPlayback(visible ? previewUrl : null);

  const previewDurationSec = useMemo(
    () =>
      Math.max(
        5,
        loadedDurationSec ?? initialSnippet?.previewDurationSec ?? DEFAULT_PREVIEW_DURATION_SEC
      ),
    [initialSnippet?.previewDurationSec, loadedDurationSec]
  );

  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(10);

  useEffect(() => {
    if (!visible) return;
    if (initialSnippet && initialSnippet.trackId === trackId) {
      setStartTime(initialSnippet.startTime);
      setEndTime(initialSnippet.endTime);
      return;
    }
    const d = defaultSnippetRange(previewDurationSec, maxSnippetSec);
    setStartTime(d.startTime);
    setEndTime(d.endTime);
  }, [visible, trackId, initialSnippet, previewDurationSec, maxSnippetSec]);

  useEffect(() => {
    if (!visible) void unload();
  }, [visible, unload]);

  const selectedDuration = snippetDuration(startTime, endTime);

  const handleRangeChange = useCallback(
    (s: number, e: number) => {
      const next = clampSnippetRange({
        startTime: s,
        endTime: e,
        previewDurationSec,
        maxSnippetSec,
      });
      setStartTime(next.startTime);
      setEndTime(next.endTime);
    },
    [maxSnippetSec, previewDurationSec]
  );

  const handleReset = useCallback(() => {
    const d = defaultSnippetRange(previewDurationSec, maxSnippetSec);
    setStartTime(d.startTime);
    setEndTime(d.endTime);
    void pause();
  }, [maxSnippetSec, pause, previewDurationSec]);

  const handleListen = useCallback(() => {
    void toggleSegment({ startTime, endTime });
  }, [endTime, startTime, toggleSegment]);

  const handleValidate = useCallback(() => {
    const snippet = buildSnippetSelection({
      trackId,
      title,
      artist,
      previewUrl,
      source,
      startTime,
      endTime,
      previewDurationSec,
    });
    void pause();
    onValidate(snippet);
  }, [
    artist,
    endTime,
    onValidate,
    pause,
    previewDurationSec,
    previewUrl,
    source,
    startTime,
    title,
    trackId,
  ]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.closeBtn}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
          <View style={styles.headerText}>
            <Text style={styles.heading}>Choisis ton extrait</Text>
            <Text style={styles.sub} numberOfLines={1}>
              {title} · {artist}
            </Text>
          </View>
        </View>

        <Text style={styles.hint}>Sélectionne le passage que tu veux utiliser.</Text>

        <View style={styles.waveBlock}>
          <AudioWaveform
            seed={trackId}
            previewDurationSec={previewDurationSec}
            startTime={startTime}
            endTime={endTime}
            playheadTime={playing ? positionSec : undefined}
          />
          <SnippetTimeline
            previewDurationSec={previewDurationSec}
            maxSnippetSec={maxSnippetSec}
            startTime={startTime}
            endTime={endTime}
            playheadTime={playing ? positionSec : undefined}
            onChange={handleRangeChange}
          />
        </View>

        <View style={styles.timesRow}>
          <View style={styles.timeCell}>
            <Text style={styles.timeLabel}>Début</Text>
            <Text style={styles.timeValue}>{formatSnippetTime(startTime)}</Text>
          </View>
          <View style={styles.timeCell}>
            <Text style={styles.timeLabel}>Fin</Text>
            <Text style={styles.timeValue}>{formatSnippetTime(endTime)}</Text>
          </View>
          <View style={styles.timeCell}>
            <Text style={styles.timeLabel}>Durée</Text>
            <Text style={styles.timeValue}>{Math.round(selectedDuration)}s</Text>
          </View>
        </View>

        <Text style={styles.limitHint}>Max {maxSnippetSec}s · preview ~{Math.round(previewDurationSec)}s</Text>

        <View style={styles.actions}>
          <Pressable
            onPress={() => void handleListen()}
            style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed && styles.pressed]}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Ionicons name={playing ? "pause" : "play"} size={18} color="#fff" />
                <Text style={styles.btnPrimaryText}>{playing ? "Pause" : "Écouter"}</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={handleReset}
            style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
          >
            <Text style={styles.btnGhostText}>Réinitialiser</Text>
          </Pressable>

          <Pressable
            onPress={handleValidate}
            style={({ pressed }) => [styles.btn, styles.btnValidate, pressed && styles.pressed]}
          >
            <Text style={styles.btnValidateText}>Valider cet extrait</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0a0a0e",
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 8,
  },
  closeBtn: { padding: 4 },
  headerText: { flex: 1 },
  heading: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  sub: { color: "rgba(255,255,255,0.5)", fontSize: 14, marginTop: 4, fontWeight: "600" },
  hint: { color: "rgba(255,255,255,0.45)", fontSize: 14, marginBottom: 20, fontWeight: "600" },
  waveBlock: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  timesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 20,
    gap: 8,
  },
  timeCell: { flex: 1, alignItems: "center" },
  timeLabel: { color: "rgba(255,255,255,0.4)", fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  timeValue: { color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 4 },
  limitHint: {
    textAlign: "center",
    color: "rgba(255,255,255,0.32)",
    fontSize: 12,
    marginTop: 12,
    fontWeight: "600",
  },
  actions: { marginTop: 28, gap: 10 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  btnPrimary: { backgroundColor: "rgba(140,100,255,0.35)", borderWidth: 1, borderColor: "rgba(180,150,255,0.4)" },
  btnPrimaryText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  btnGhost: { backgroundColor: "rgba(255,255,255,0.06)" },
  btnGhostText: { color: "rgba(255,255,255,0.75)", fontWeight: "700", fontSize: 15 },
  btnValidate: { backgroundColor: "#fff", marginTop: 4 },
  btnValidateText: { color: "#0a0a0e", fontWeight: "900", fontSize: 16 },
  pressed: { opacity: 0.82 },
});
