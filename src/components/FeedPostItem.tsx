import { JAM } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

type Post = {
  id: string;
  image_url?: string | null;
  track_title: string | null;
  track_artist: string | null;
  track_preview_url: string | null;
};

type Props = {
  post?: Post;
  isPlaying: boolean;
  onPressPlay: () => void;
  safeTop: number;
  safeBottom: number;
};

const SIDE_PADDING = 10;
const HEADER_SPACE = 44;
const BOTTOM_SPACE = 8;
const CARD_RADIUS = 22;

export default function FeedPostItem(props: Props) {
  const post = props.post;

  if (!post) {
    return <View style={{ flex: 1, backgroundColor: JAM.canvas.sunken }} />;
  }

  const { isPlaying, onPressPlay, safeTop, safeBottom } = props;
  const hasPreview = !!post.track_preview_url;

  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.cardWrap,
          {
            paddingTop: safeTop + HEADER_SPACE,
            paddingBottom: safeBottom + BOTTOM_SPACE,
          },
        ]}
      >
        <View style={styles.card}>
          {post.image_url ? (
            <Image
              source={{ uri: post.image_url }}
              style={styles.image}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.imageFallback}>
              <Text style={styles.fallbackText}>Image indisponible</Text>
            </View>
          )}

          <View pointerEvents="none" style={[styles.scrim, { backgroundColor: "rgba(0,0,0,0.35)" }]} />

          <View style={[styles.overlay, { bottom: 14 + Math.min(10, safeBottom * 0.25) }]}>
            <View style={styles.trackBox}>
              <LinearGradient
                colors={["rgba(28,28,32,0.75)", "rgba(14,14,18,0.88)"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={styles.trackTitle} numberOfLines={1}>
                {post.track_title ? `🎵 ${post.track_title}` : "🎵 Pas de musique"}
              </Text>
              {!!post.track_artist && (
                <Text style={styles.trackArtist} numberOfLines={1}>
                  {post.track_artist}
                </Text>
              )}
            </View>

            <Pressable
              onPress={onPressPlay}
              disabled={!hasPreview}
              style={[styles.playBtn, !hasPreview && styles.playBtnDisabled]}
            >
              <View style={styles.playBtnFill} />
              <Text style={styles.playText}>
                {hasPreview ? (isPlaying ? "⏸" : "▶︎") : "—"}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: JAM.canvas.sunken },

  cardWrap: { flex: 1, paddingHorizontal: SIDE_PADDING },

  card: {
    flex: 1,
    borderRadius: CARD_RADIUS,
    overflow: "hidden",
    backgroundColor: JAM.matte.fill,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: JAM.border.subtle,
  },

  image: { width: "100%", height: "100%" },

  scrim: {
    ...StyleSheet.absoluteFillObject,
    top: "45%",
  },

  imageFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: JAM.matte.fill,
  },

  fallbackText: { color: JAM.text.secondary, fontWeight: "700" },

  overlay: {
    position: "absolute",
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
  },

  trackBox: {
    flex: 1,
    marginRight: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: JAM.radius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: JAM.feedOverlay.pillBorder,
  },

  trackTitle: { color: JAM.text.primary, fontWeight: "900", fontSize: 14 },
  trackArtist: {
    color: JAM.text.secondary,
    marginTop: 2,
    fontSize: 12,
    fontWeight: "700",
  },

  playBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },

  playBtnFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.12)",
  },

  playBtnDisabled: { opacity: 0.45 },
  playText: { color: JAM.text.primary, fontSize: 18, fontWeight: "900" },
});
