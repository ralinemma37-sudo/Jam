import { CardBack } from "@/src/features/jam-cards/components/CardBack";
import type { JamCardBackFeedChrome } from "@/src/features/jam-cards/components/JamCardBackFeed";
import { CardFlip3D } from "@/src/features/jam-cards/components/CardFlip3D";
import { CardFront } from "@/src/features/jam-cards/components/CardFront";
import { useCardFlipController } from "@/src/features/jam-cards/hooks/useCardFlipController";
import type { JamMenuAnchor } from "@/src/components/JamContextMenu";
import type { JamMusicCardData } from "@/src/features/jam-cards/types";
import { CARD_CORNER, CARD_CORNER_FEED } from "@/src/features/jam-cards/theme";
import { previewPlayer, type PreviewPlaybackSnapshot } from "@/src/lib/previewPlayer";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";

const EMPTY_SNAP: PreviewPlaybackSnapshot = {
  key: null,
  isPlaying: false,
  isPaused: false,
  isFinished: false,
  positionMillis: 0,
  durationMillis: 0,
};

type Props = {
  data: JamMusicCardData;
  width: number;
  height: number;
  frontVariant?: "default" | "minimal";
  layout?: "rounded" | "fullscreen";
  previewAudioKey?: string | null;
  previewAudioUrl?: string | null;
  onAuthorPress?: () => void;
  previewChrome?: "corner" | "center";
  cardBackVariant?: "default" | "feed";
  feedBackChrome?: JamCardBackFeedChrome | null;
  onOwnPostMenuPress?: (anchor: JamMenuAnchor) => void;
};

/**
 * Carte musique : flip 3D vers le dos (`CardBack` → commentaires, likes, partage).
 * Face : swipe gauche ou droite → dos ; dos : swipe horizontal → face.
 */
export function MusicCard({
  data,
  width,
  height,
  frontVariant = "default",
  layout = "rounded",
  previewAudioKey,
  previewAudioUrl,
  onAuthorPress,
  previewChrome = "corner",
  cardBackVariant = "feed",
  feedBackChrome = null,
  onOwnPostMenuPress,
}: Props) {
  const immersive = layout === "fullscreen";
  const radius = immersive ? CARD_CORNER_FEED : CARD_CORNER;
  const centerPreview = previewChrome === "center";
  const feedBorder = layout === "rounded";

  const [showBack, setShowBack] = useState(false);

  const { progress, direction, panFlip, animateToFlipped } = useCardFlipController({
    setShowBack,
    cardWidth: width,
  });

  const toggleFlip = useCallback(() => {
    const next = !showBack;
    setShowBack(next);
    animateToFlipped(next);
  }, [showBack, animateToFlipped]);

  const [feedSnap, setFeedSnap] = useState<PreviewPlaybackSnapshot>(EMPTY_SNAP);
  const [feedFlash, setFeedFlash] = useState<{ nonce: number; variant: "play" | "pause" } | null>(null);
  const flashNonce = useRef(0);
  const feedTapRunRef = useRef<() => void>(() => {});

  const [previewPlaying, setPreviewPlaying] = useState(
    () =>
      !!previewAudioKey &&
      (centerPreview ? previewPlayer.isActivelyPlaying(previewAudioKey) : false)
  );

  useEffect(() => {
    setShowBack(false);
    progress.value = 0;
  }, [data.id, progress]);

  useEffect(() => {
    if (!previewAudioKey) {
      setFeedSnap(EMPTY_SNAP);
      setFeedFlash(null);
      setPreviewPlaying(false);
      return;
    }
    if (centerPreview) {
      const tick = () => {
        setFeedSnap(previewPlayer.getSnapshotForKey(previewAudioKey));
        setPreviewPlaying(previewPlayer.isActivelyPlaying(previewAudioKey));
      };
      tick();
      return previewPlayer.subscribe(tick);
    }
    const tickCorner = () => {
      setPreviewPlaying(
        previewPlayer.getPlayingKey() === previewAudioKey &&
          previewPlayer.isActivelyPlaying(previewAudioKey)
      );
    };
    tickCorner();
    return previewPlayer.subscribe(tickCorner);
  }, [centerPreview, previewAudioKey]);

  const onPreviewBodyPress = useCallback(async () => {
    if (!previewAudioKey || !previewAudioUrl) return;
    if (centerPreview) {
      const wasPlaying = previewPlayer.isActivelyPlaying(previewAudioKey);
      await previewPlayer.feedTapToggle(previewAudioKey, previewAudioUrl);
      const s = previewPlayer.getSnapshotForKey(previewAudioKey);
      setFeedSnap(s);
      flashNonce.current += 1;
      const nowPlaying = s.isPlaying !== wasPlaying ? s.isPlaying : !wasPlaying;
      setFeedFlash({ nonce: flashNonce.current, variant: nowPlaying ? "pause" : "play" });
      return;
    }
    await previewPlayer.toggle(previewAudioKey, previewAudioUrl);
    setPreviewPlaying(previewPlayer.isActivelyPlaying(previewAudioKey));
  }, [centerPreview, previewAudioKey, previewAudioUrl]);

  feedTapRunRef.current = () => {
    void onPreviewBodyPress().catch((e) => console.warn("[MusicCard] feed tap", e));
  };

  const invokeFeedTapOnJS = useCallback(() => {
    try {
      feedTapRunRef.current();
    } catch (e) {
      console.warn("[MusicCard] feed tap", e);
    }
  }, []);

  const tapFeedPreview = useMemo(() => {
    if (!centerPreview || !previewAudioKey || !previewAudioUrl) return null;
    return Gesture.Tap()
      .maxDuration(420)
      .maxDistance(28)
      .onEnd(() => {
        "worklet";
        if (progress.value >= 0.5) return;
        runOnJS(invokeFeedTapOnJS)();
      });
  }, [centerPreview, previewAudioKey, previewAudioUrl, invokeFeedTapOnJS, progress]);

  const cardGestures = useMemo(() => {
    if (tapFeedPreview != null) {
      return Gesture.Simultaneous(tapFeedPreview, panFlip);
    }
    return panFlip;
  }, [tapFeedPreview, panFlip]);

  const feedCenterZone = centerPreview && !!previewAudioKey && !!previewAudioUrl;
  const slotSize = useMemo(() => ({ width, height }), [width, height]);

  const shell = [
    immersive ? styles.shellShadowImmersive : styles.shellShadowFeed,
    styles.cardStock,
    feedBorder && styles.cardOuterFeed,
    { width, height, borderRadius: radius, overflow: "hidden" as const },
  ];

  const rim = (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFillObject, { borderRadius: radius }, styles.rimHighlight]}
    />
  );

  const frontShell = (
    <View style={shell} collapsable={false}>
      <View style={styles.faceFill}>
        <CardFront
          data={data}
          onFlipPress={toggleFlip}
          variant={frontVariant}
          onBodyPress={!centerPreview && previewAudioKey && previewAudioUrl ? onPreviewBodyPress : undefined}
          previewPlaying={previewAudioKey && previewAudioUrl ? previewPlaying : false}
          feedPlayback={centerPreview && previewAudioKey ? feedSnap : null}
          feedPreviewFlash={centerPreview ? feedFlash : null}
          feedCenterZone={feedCenterZone}
          onAuthorPress={onAuthorPress}
          previewChrome={previewChrome}
          onOwnPostMenuPress={onOwnPostMenuPress}
        />
      </View>
      {rim}
    </View>
  );

  const frontFace = frontShell;

  const backFace = (
    <View style={shell} collapsable={false}>
      <View style={styles.faceFill}>
        <CardBack
          data={data}
          onFlipPress={toggleFlip}
          showSwipeHint={cardBackVariant !== "feed"}
          variant={cardBackVariant}
          feedBackChrome={feedBackChrome}
          slotSize={slotSize}
        />
      </View>
      {rim}
    </View>
  );

  return (
    <GestureDetector gesture={cardGestures}>
      <View style={[styles.cardRoot, { width, height }]}>
        <CardFlip3D
          width={width}
          height={height}
          borderRadius={radius}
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
  cardRoot: {
    overflow: "visible",
    alignSelf: "center",
  },
  faceFill: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  shellShadowFeed: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.42,
    shadowRadius: 22,
    elevation: 16,
  },
  shellShadowImmersive: {
    shadowColor: "#2d1b4e",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.52,
    shadowRadius: 26,
    elevation: 22,
  },
  cardStock: {
    backgroundColor: "#0e0e12",
  },
  cardOuterFeed: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.14)",
  },
  rimHighlight: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.09)",
  },
});
