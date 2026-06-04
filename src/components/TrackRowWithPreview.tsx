import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Audio } from "expo-av";

import { activateJamAudioSession } from "@/src/lib/audioSession";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { normalizeHttpPreviewUrl } from "@/src/lib/trackPreviewUrl";

let globalPreview: Audio.Sound | null = null;

/** Arrête l’aperçu des lignes playlist / titres likés (avant lecture aléatoire, etc.). */
export async function stopTrackRowGlobalPreview() {
  await stopGlobalPreview();
}

async function stopGlobalPreview() {
  const s = globalPreview;
  globalPreview = null;
  if (!s) return;
  try {
    await s.stopAsync();
  } catch {
    /* ignore */
  }
  try {
    await s.unloadAsync();
  } catch {
    /* ignore */
  }
}

type Props = {
  title: string;
  artist: string;
  previewUrl: string | null | undefined;
  coverUrl?: string | null;
  /** Bouton retirer (playlist / titres likés). */
  onRemove?: () => void;
  removeIcon?: keyof typeof Ionicons.glyphMap;
  /** Réorganisation (appui long). */
  onLongPress?: () => void;
  isDragging?: boolean;
  showDragHandle?: boolean;
  /** Menu ⋯ (visiteur : partager, Spotify, ajouter à une playlist). */
  onMenuPress?: () => void;
  menuBtnRef?: (node: View | null) => void;
};

export function TrackRowWithPreview({
  title,
  artist,
  previewUrl,
  coverUrl,
  onRemove,
  removeIcon = "close-circle-outline",
  onLongPress,
  isDragging = false,
  showDragHandle = false,
  onMenuPress,
  menuBtnRef,
}: Props) {
  const resolvedPreview = useMemo(() => normalizeHttpPreviewUrl(previewUrl), [previewUrl]);
  const art = typeof coverUrl === "string" && coverUrl.trim().length > 0 ? coverUrl.trim() : null;
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const mySoundRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    return () => {
      if (mySoundRef.current && globalPreview === mySoundRef.current) {
        void stopGlobalPreview();
      }
      mySoundRef.current = null;
    };
  }, []);

  const togglePlay = useCallback(async () => {
    if (!resolvedPreview) {
      Alert.alert("Aperçu", "Pas d’extrait audio pour ce titre.");
      return;
    }

    if (playing && mySoundRef.current) {
      await stopGlobalPreview();
      setPlaying(false);
      mySoundRef.current = null;
      return;
    }

    setLoading(true);
    try {
      await activateJamAudioSession();

      await stopGlobalPreview();

      const { sound } = await Audio.Sound.createAsync(
        { uri: resolvedPreview },
        { shouldPlay: true, isLooping: false }
      );

      globalPreview = sound;
      mySoundRef.current = sound;
      setPlaying(true);

      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          void stopGlobalPreview();
          setPlaying(false);
          mySoundRef.current = null;
        }
      });
    } catch {
      Alert.alert("Lecture", "Impossible de lire l’aperçu.");
      setPlaying(false);
    } finally {
      setLoading(false);
    }
  }, [playing, resolvedPreview]);

  return (
    <View style={[styles.row, isDragging && styles.rowDragging]}>
      <Pressable
        onPress={() => void togglePlay()}
        onLongPress={onLongPress}
        delayLongPress={180}
        disabled={loading || (!resolvedPreview && !onLongPress)}
        style={({ pressed }) => [
          styles.rowMain,
          pressed && resolvedPreview && !isDragging ? { opacity: 0.88 } : null,
        ]}
        accessibilityLabel={playing ? "Pause" : "Lecture aperçu"}
      >
      <View style={styles.coverWrap}>
        {art ? (
          <Image source={{ uri: art }} style={styles.cover} contentFit="cover" />
        ) : (
          <View style={[styles.cover, styles.coverFallback]}>
            <Ionicons name="musical-note" size={20} color="rgba(255,255,255,0.28)" />
          </View>
        )}
        <View style={styles.coverOverlay}>
          {loading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons
              name={playing ? "pause" : "play"}
              size={16}
              color={resolvedPreview ? "#fff" : "rgba(255,255,255,0.35)"}
            />
          )}
        </View>
      </View>

      <View style={styles.textCol}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.artist} numberOfLines={1}>
          {artist}
        </Text>
      </View>

      {showDragHandle ? (
        <View style={styles.dragHandle} accessibilityLabel="Réorganiser">
          <Ionicons name="reorder-three" size={22} color="rgba(255,255,255,0.38)" />
        </View>
      ) : null}
      </Pressable>

      {onRemove ? (
        <Pressable
          onPress={onRemove}
          hitSlop={10}
          style={styles.trailingBtn}
          accessibilityLabel="Retirer"
        >
          <Ionicons name={removeIcon} size={22} color="rgba(255,255,255,0.45)" />
        </Pressable>
      ) : null}

      {onMenuPress ? (
        <View ref={menuBtnRef} collapsable={false}>
          <Pressable
            onPress={onMenuPress}
            hitSlop={10}
            style={styles.trailingBtn}
            accessibilityLabel="Options du titre"
          >
            <Ionicons name="ellipsis-horizontal" size={20} color="rgba(255,255,255,0.45)" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.06)",
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  rowDragging: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 10,
    borderBottomColor: "transparent",
    transform: [{ scale: 1.02 }],
  },
  dragHandle: {
    width: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  coverWrap: {
    width: 48,
    height: 48,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  cover: { width: 48, height: 48 },
  coverFallback: { alignItems: "center", justifyContent: "center" },
  coverOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  textCol: { flex: 1, minWidth: 0 },
  title: { color: "rgba(255,255,255,0.95)", fontWeight: "700", fontSize: 15 },
  artist: { color: "rgba(255,255,255,0.5)", marginTop: 3, fontSize: 13, fontWeight: "500" },
  trailingBtn: { padding: 4, marginLeft: 4 },
});
