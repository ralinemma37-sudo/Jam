import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AudioSnippetEditor } from "@/src/components/audio-snippet/AudioSnippetEditor";
import type { AudioSnippetSelection, AudioSnippetSource } from "@/src/lib/audioSnippet/types";

export type AudioSnippetEditorModalProps = {
  visible: boolean;
  trackId: string;
  title: string;
  artist: string;
  previewUrl: string;
  source: AudioSnippetSource;
  initialSnippet?: AudioSnippetSelection | null;
  mediaDurationSec?: number | null;
  onClose: () => void;
  onConfirm: (snippet: AudioSnippetSelection) => void;
};

export function AudioSnippetEditorModal({
  visible,
  trackId,
  title,
  artist,
  previewUrl,
  source,
  initialSnippet,
  mediaDurationSec,
  onClose,
  onConfirm,
}: AudioSnippetEditorModalProps) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<AudioSnippetSelection | null>(initialSnippet ?? null);

  useEffect(() => {
    if (!visible) return;
    setDraft((prev) => {
      if (!initialSnippet) return null;
      if (
        prev &&
        prev.trackId === initialSnippet.trackId &&
        prev.startTime === initialSnippet.startTime &&
        prev.endTime === initialSnippet.endTime &&
        prev.duration === initialSnippet.duration
      ) {
        return prev;
      }
      return initialSnippet;
    });
  }, [visible, initialSnippet]);

  const handleConfirm = useCallback(() => {
    if (draft) onConfirm(draft);
    else onClose();
  }, [draft, onClose, onConfirm]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
          <Text style={styles.headerTitle}>Choisis ton extrait</Text>
          <View style={{ width: 26 }} />
        </View>

        {visible ? (
          <AudioSnippetEditor
            trackId={trackId}
            title={title}
            artist={artist}
            previewUrl={previewUrl}
            source={source}
            initialSnippet={initialSnippet}
            mediaDurationSec={mediaDurationSec}
            onSnippetChange={setDraft}
          />
        ) : null}

        <Pressable
          onPress={handleConfirm}
          style={({ pressed }) => [styles.doneBtn, pressed && { opacity: 0.9 }]}
        >
          <Text style={styles.doneBtnText}>Terminé</Text>
        </Pressable>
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
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  headerTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "800",
  },
  doneBtn: {
    marginTop: 16,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
    backgroundColor: "#fff",
  },
  doneBtnText: {
    color: "#0a0a0e",
    fontWeight: "900",
    fontSize: 16,
  },
});
