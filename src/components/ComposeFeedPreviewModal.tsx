import { CardBack } from "@/src/features/jam-cards/components/CardBack";
import type { JamCardBackFeedChrome } from "@/src/features/jam-cards/components/JamCardBackFeed";
import { CardFlip3D } from "@/src/features/jam-cards/components/CardFlip3D";
import { MusicCard } from "@/src/features/jam-cards/components/MusicCard";
import { useCardFlipController } from "@/src/features/jam-cards/hooks/useCardFlipController";
import type { JamMusicCardData } from "@/src/features/jam-cards/types";
import { CARD_CORNER } from "@/src/features/jam-cards/theme";
import { previewPlayer } from "@/src/lib/previewPlayer";
import { ResizeMode, Video } from "expo-av";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CreatorBadge } from "@/src/features/jam-cards/components/CreatorBadge";

/** Référence fil (`home`) pour la cible de hauteur ; bandeau aperçu un peu resserré pour ~+10 % de carte. */
const HEADER_TOP_GAP = 8;
const HEADER_HEIGHT = 44;
const HEADER_SPACE_FEED = 44;
const HEADER_SPACE_PREVIEW = 30;
const CARD_TOP_OFFSET = 6;
const H_MARGIN = 14;

const CARD_TOP_OFFSET_FEED = 10;

function tabBarHeight(): number {
  return Platform.OS === "ios" ? 90 : 64;
}

type Props = {
  visible: boolean;
  onClose: () => void;
  cardData: JamMusicCardData;
  mediaType: "image" | "video";
  videoUri: string | null;
  /** Preview Spotify sur la face (image uniquement). */
  trackPreviewUrl: string | null;
  /** Avatar du viewer (dos fil / commentaires dans l’aperçu). */
  viewerAvatarUrl: string;
};

/**
 * Aperçu : carte entre zones haut / bas type fil, hauteur ~+10 % vs l’ancienne marge large.
 */
export function ComposeFeedPreviewModal({
  visible,
  onClose,
  cardData,
  mediaType,
  videoUri,
  trackPreviewUrl,
  viewerAvatarUrl,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: sw, height: sh } = useWindowDimensions();

  const previewFeedChrome = useMemo((): JamCardBackFeedChrome => {
    return {
      postId: null,
      currentUserId: null,
      currentUserAvatarUrl: viewerAvatarUrl,
      likeCount: 1248,
      liked: false,
      onToggleLike: () => {},
      onShare: () => {},
      trackSaveCount: 1248,
      feedSaveTrack: { saved: false, onPress: () => {} },
    };
  }, [viewerAvatarUrl]);

  useEffect(() => {
    if (!visible) void previewPlayer.stop();
  }, [visible]);

  const topChromeFull = insets.top + HEADER_TOP_GAP + HEADER_HEIGHT + HEADER_SPACE_FEED + CARD_TOP_OFFSET_FEED;
  const bottomChromeFull = insets.bottom + tabBarHeight() + 10;
  const oldInnerH = sh - topChromeFull - bottomChromeFull - 16;

  const topChrome = insets.top + HEADER_TOP_GAP + HEADER_HEIGHT + HEADER_SPACE_PREVIEW + CARD_TOP_OFFSET;
  const bottomChrome = insets.bottom + tabBarHeight() + 2;
  const slotH = sh - topChrome - bottomChrome - 4;

  const cardW = Math.max(280, sw - H_MARGIN * 2 - 8);
  const cardH = Math.min(
    slotH - 2,
    Math.max(400, Math.ceil(Math.max(380, oldInnerH) * 1.1))
  );

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.rootFill}>
        <View
          style={[
            styles.cardSlot,
            {
              paddingTop: topChrome,
              paddingBottom: bottomChrome,
              paddingHorizontal: H_MARGIN,
            },
          ]}
        >
          {mediaType === "video" && videoUri ? (
            <VideoPreviewWithBack
              cardData={cardData}
              cardWidth={cardW}
              cardHeight={cardH}
              videoUri={videoUri}
              feedBackChrome={previewFeedChrome}
            />
          ) : (
            <MusicCard
              data={cardData}
              width={cardW}
              height={cardH}
              frontVariant="minimal"
              layout="rounded"
              previewAudioKey={mediaType === "image" && trackPreviewUrl ? "compose-feed-preview" : null}
              previewAudioUrl={mediaType === "image" ? trackPreviewUrl : null}
              cardBackVariant="feed"
              feedBackChrome={previewFeedChrome}
            />
          )}
        </View>

        <View
          style={[styles.overlayChrome, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}
          pointerEvents="box-none"
        >
          <View style={styles.topBar} pointerEvents="box-none">
            <Pressable onPress={onClose} style={styles.closePill} hitSlop={14}>
              <Text style={styles.closeText}>Fermer</Text>
            </Pressable>
            <Text style={styles.title} pointerEvents="none">
              Aperçu fil
            </Text>
            <View style={{ width: 76 }} pointerEvents="none" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function VideoPreviewWithBack({
  cardData,
  cardWidth,
  cardHeight,
  videoUri,
  feedBackChrome,
}: {
  cardData: JamMusicCardData;
  cardWidth: number;
  cardHeight: number;
  videoUri: string;
  feedBackChrome: JamCardBackFeedChrome;
}) {
  const [showBack, setShowBack] = useState(false);

  const { progress, direction, panFlip, animateToFlipped } = useCardFlipController({
    setShowBack,
    cardWidth,
  });

  const toggleFlip = useCallback(() => {
    const next = !showBack;
    setShowBack(next);
    animateToFlipped(next);
  }, [showBack, animateToFlipped]);

  const r = CARD_CORNER;
  const shell = [
    styles.videoShellShadow,
    styles.videoCardStock,
    { width: cardWidth, height: cardHeight, borderRadius: r, overflow: "hidden" as const },
  ];

  const rim = (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFillObject, { borderRadius: r }, styles.videoRimHighlight]}
    />
  );

  const slotSize = { width: cardWidth, height: cardHeight };

  const frontFace = (
    <View style={shell} collapsable={false}>
        <View style={styles.videoFaceRoot}>
          <Video
            source={{ uri: videoUri }}
            style={StyleSheet.absoluteFillObject}
            resizeMode={ResizeMode.COVER}
            isLooping
            shouldPlay
            isMuted={false}
          />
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
          <View style={styles.topBand}>
            <View style={styles.authorRow}>
              <Image source={{ uri: cardData.author.avatarUrl }} style={styles.avatar} />
              <View style={styles.authorTexts}>
                <Text style={styles.authorName} numberOfLines={1}>
                  {cardData.author.displayName}
                </Text>
                <Text style={styles.handle} numberOfLines={1}>
                  @{cardData.author.handle}
                </Text>
              </View>
            </View>
            {cardData.showCreatorBadge ? (
              <CreatorBadge compact />
            ) : (
              <View style={{ width: 8 }} />
            )}
          </View>
        </View>
        {rim}
    </View>
  );

  const backFace = (
    <View style={shell} collapsable={false}>
        <View style={{ flex: 1, width: "100%", height: "100%" }}>
          <CardBack
            data={cardData}
            onFlipPress={toggleFlip}
            showSwipeHint
            variant="feed"
            feedBackChrome={feedBackChrome}
            slotSize={slotSize}
          />
        </View>
        {rim}
    </View>
  );

  return (
    <GestureDetector gesture={panFlip}>
      <View style={[styles.videoFlipSlot, { width: cardWidth, height: cardHeight }]}>
        <CardFlip3D
          width={cardWidth}
          height={cardHeight}
          borderRadius={r}
          progress={progress}
          direction={direction}
          isFlipped={showBack}
          front={frontFace}
          back={backFace}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  rootFill: { flex: 1, backgroundColor: "#000" },
  cardSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  overlayChrome: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    zIndex: 20,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
  },
  closePill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.2)",
  },
  closeText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  title: { color: "#fff", fontWeight: "900", fontSize: 15, textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 8 },
  videoFlipSlot: {
    alignSelf: "center",
    overflow: "visible",
  },
  videoShellShadow: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.42,
    shadowRadius: 22,
    elevation: 16,
  },
  videoCardStock: {
    backgroundColor: "#000",
  },
  videoRimHighlight: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.09)",
  },
  videoFaceRoot: { flex: 1, backgroundColor: "#000" },
  gradientTop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 160,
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
  },
  authorRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
  authorTexts: { flex: 1, minWidth: 0 },
  avatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  authorName: { color: "#fff", fontWeight: "800", fontSize: 14, flexShrink: 1 },
  handle: { color: "rgba(255,255,255,0.5)", fontSize: 13, fontWeight: "600", marginTop: 1 },
});

