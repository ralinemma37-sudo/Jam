import { CreatorBadge } from "@/src/features/jam-cards/components/CreatorBadge";
import type { JamMusicCardData } from "@/src/features/jam-cards/types";
import { JAM_CARDS } from "@/src/features/jam-cards/theme";
import type { PreviewPlaybackSnapshot } from "@/src/lib/previewPlayer";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef } from "react";
import type { JamMenuAnchor } from "@/src/components/JamContextMenu";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

type Props = {
  data: JamMusicCardData;
  /** Conservé pour compatibilité (bouton retour dos). */
  onFlipPress?: () => void;
  /** Face minimaliste (média + auteur en haut), détails musique au dos. */
  variant?: "default" | "minimal";
  /** Tap sur la zone média (sous la bande auteur) : lecture preview. */
  onBodyPress?: () => void;
  /** @deprecated fil : utiliser `feedPlayback` */
  previewPlaying?: boolean;
  /** Fil : état réel du lecteur (icône éphémère / accessibilité). */
  feedPlayback?: PreviewPlaybackSnapshot | null;
  /** Fil : pulse visuel play/pause après tap (nonce incrémenté). */
  feedPreviewFlash?: { nonce: number; variant: "play" | "pause" } | null;
  /**
   * Fil : zone média sans `Pressable` — le tap est géré par `Gesture.Simultaneous(Tap, Pan)`
   * sur la carte (sinon le Pan du flip mange les touches et la pause ne marche pas).
   */
  feedCenterZone?: boolean;
  /** Tap sur la ligne auteur (avatar + nom). */
  onAuthorPress?: () => void;
  /**
   * `corner` : bouton play bas-droite (aperçu compose).
   * `center` : tap sur toute la zone média, icône centrée uniquement en flash court.
   */
  previewChrome?: "corner" | "center";
  /** Menu … (modifier / supprimer) pour l’auteur sur la face avant. */
  onOwnPostMenuPress?: (anchor: JamMenuAnchor) => void;
};

export function CardFront({
  data,
  variant = "default",
  onBodyPress,
  previewPlaying = false,
  feedPlayback = null,
  feedPreviewFlash = null,
  feedCenterZone = false,
  onAuthorPress,
  previewChrome = "corner",
  onOwnPostMenuPress,
}: Props) {
  const showPreview = Boolean(onBodyPress);
  const centerChrome = previewChrome === "center";
  const flashOpacity = useRef(new Animated.Value(0)).current;
  const ownMenuRef = useRef<View>(null);

  useEffect(() => {
    if (!feedPreviewFlash?.nonce) return;
    flashOpacity.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(flashOpacity, { toValue: 1, duration: 130, useNativeDriver: true }),
      Animated.delay(500),
      Animated.timing(flashOpacity, { toValue: 0, duration: 340, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [feedPreviewFlash?.nonce, feedPreviewFlash?.variant, flashOpacity]);

  const authorInner = (
    <>
      <Image source={{ uri: data.author.avatarUrl }} style={styles.avatar} />
      <View style={styles.authorTexts}>
        <Text style={styles.authorName} numberOfLines={1}>
          {data.author.displayName}
        </Text>
      </View>
    </>
  );

  const a11yPlayback = feedPlayback ?? null;
  const a11yPlaying = centerChrome ? !!a11yPlayback?.isPlaying : previewPlaying;
  const a11yFinished = centerChrome ? !!a11yPlayback?.isFinished : false;

  return (
    <View style={styles.root}>
      <Image source={{ uri: data.imageUrl }} style={StyleSheet.absoluteFillObject} contentFit="cover" />

      <LinearGradient
        pointerEvents="none"
        colors={["rgba(0,0,0,0.78)", "rgba(0,0,0,0.35)", "transparent"]}
        locations={[0, 0.35, 0.65]}
        style={styles.gradientTop}
      />

      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.15)", "rgba(0,0,0,0.75)"]}
        locations={[0.35, 0.65, 1]}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />

      {feedCenterZone && centerChrome ? (
        <View
          style={[styles.bodyHit, styles.bodyHitCenter]}
          accessibilityRole="button"
          accessibilityLabel={
            a11yFinished
              ? "Rejouer la musique depuis le début"
              : a11yPlaying
                ? "Mettre en pause la musique"
                : "Lire la musique"
          }
        >
          {feedPreviewFlash && feedPreviewFlash.nonce > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.feedFlashOverlay, { opacity: flashOpacity }]}
            >
              <Ionicons
                name={feedPreviewFlash.variant === "play" ? "play" : "pause"}
                size={44}
                color="rgba(255,255,255,0.96)"
                style={styles.feedFlashIconShadow}
              />
            </Animated.View>
          ) : null}
        </View>
      ) : null}

      {showPreview && !centerChrome ? (
        <Pressable
          onPress={onBodyPress}
          style={styles.bodyHit}
          accessibilityRole="button"
          accessibilityLabel={previewPlaying ? "Pause la musique" : "Lire la musique"}
        >
          <View style={styles.previewFab} pointerEvents="none">
            <Ionicons name={previewPlaying ? "pause" : "play"} size={22} color="rgba(255,255,255,0.95)" />
          </View>
        </Pressable>
      ) : null}

      <View style={styles.topBand}>
        <View style={styles.authorRow}>
          {onAuthorPress ? (
            <Pressable onPress={onAuthorPress} hitSlop={8} style={styles.authorRowInner} accessibilityRole="button">
              {authorInner}
            </Pressable>
          ) : (
            <View style={styles.authorRowInner}>{authorInner}</View>
          )}
        </View>
        {onOwnPostMenuPress ? (
          <View ref={ownMenuRef} collapsable={false}>
            <Pressable
              onPress={() => {
                ownMenuRef.current?.measureInWindow((x, y, width, height) => {
                  onOwnPostMenuPress({ x, y, width, height });
                });
              }}
              hitSlop={10}
              style={styles.ownPostMenuBtn}
              accessibilityLabel="Options de la publication"
            >
              <Ionicons name="ellipsis-horizontal" size={18} color="rgba(255,255,255,0.92)" />
            </Pressable>
          </View>
        ) : data.showCreatorBadge ? (
          <CreatorBadge compact />
        ) : (
          <View style={{ width: 8 }} />
        )}
      </View>

      {variant === "default" ? (
        <View style={styles.bottom}>
          <Text style={styles.moods} numberOfLines={1}>
            {data.moods.map((m) => `#${m}`).join("  ")}
          </Text>
          <Text style={styles.title} numberOfLines={2}>
            {data.trackTitle}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {data.artistName}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: JAM_CARDS.card,
  },
  gradientTop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 160,
  },
  bodyHit: {
    ...StyleSheet.absoluteFillObject,
    top: 56,
    zIndex: 2,
  },
  bodyHitCenter: {
    alignItems: "center",
    justifyContent: "center",
  },
  feedFlashOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  /** Léger relief pour rester lisible sur une image claire (sans pastille). */
  feedFlashIconShadow: {
    textShadowColor: "rgba(0,0,0,0.75)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  previewFab: {
    position: "absolute",
    right: 16,
    bottom: 20,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  topBand: {
    position: "absolute",
    left: 14,
    right: 14,
    top: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    zIndex: 3,
  },
  authorRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
  authorRowInner: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 },
  authorTexts: { flex: 1, minWidth: 0 },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 18,
    paddingBottom: 20,
    zIndex: 1,
  },
  moods: { color: "rgba(255,255,255,0.7)", fontWeight: "700", fontSize: 12, marginBottom: 6 },
  title: { color: "#fff", fontWeight: "900", fontSize: 24, letterSpacing: -0.4, marginBottom: 4 },
  artist: { color: "rgba(255,255,255,0.85)", fontWeight: "700", fontSize: 16, marginBottom: 12 },
  avatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  authorName: { color: "#fff", fontWeight: "800", fontSize: 14, flexShrink: 1 },
  ownPostMenuBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.2)",
  },
});
