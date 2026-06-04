import { CreatorBadge } from "@/src/features/jam-cards/components/CreatorBadge";
import { CardBackContent } from "@/src/features/jam-cards/components/CardBackContent";
import type { JamCardBackFeedChrome } from "@/src/features/jam-cards/components/JamCardBackFeed";
import type { JamCardLocation, JamComment, JamMusicCardData } from "@/src/features/jam-cards/types";
import { JAM_CARDS } from "@/src/features/jam-cards/theme";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import React, { useEffect, useMemo, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type { JamCardBackFeedChrome };

const FALLBACK_FEED_VIEWER_AVATAR =
  "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414";

/** Dos fil (`JamCardBackFeed`) même sans `feedBackChrome` (ex. prototype cartes). */
function defaultFeedBackChrome(data: JamMusicCardData): JamCardBackFeedChrome {
  return {
    postId: data.id,
    currentUserId: null,
    currentUserAvatarUrl: FALLBACK_FEED_VIEWER_AVATAR,
    likeCount: Math.max(0, data.reactionsCount ?? 0),
    liked: false,
    onToggleLike: () => {},
    onShare: () => {},
    trackSaveCount: Math.max(0, data.savesCount ?? 0),
    feedSaveTrack: { saved: false, onPress: () => {} },
  };
}

type Props = {
  data: JamMusicCardData;
  onFlipPress: () => void;
  showSwipeHint?: boolean;
  /** `feed` = `JamCardBackFeed` ; `default` = dos premium (vibe, légende, lieu…). */
  variant?: "default" | "feed";
  /** Chrome du dos fil ; avec `feed`, défaut dérivé de `data` si absent. */
  feedBackChrome?: JamCardBackFeedChrome | null;
  /**
   * Taille fixe de la face (flip 3D). Utilisé pour `feed` et pour le dos `default` dans la carte.
   */
  slotSize?: { width: number; height: number };
};

const WARM_COLORS = [...JAM.uiWarmGradient] as [string, string, string, string];
const WARM_START = JAM.uiWarmGradientStart;
const WARM_END = JAM.uiWarmGradientEnd;

function resolveLocation(data: JamMusicCardData): JamCardLocation | null {
  if (data.location) return data.location;
  if (data.vagueRegion) {
    return { city: "Près de toi", regionLine: data.vagueRegion };
  }
  return null;
}

function Block({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: object;
}) {
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(380)} style={style}>
      {children}
    </Animated.View>
  );
}

function SectionLabel({ title, feed }: { title: string; feed: boolean }) {
  return (
    <View style={styles.sectionLabelRow}>
      {feed ? (
        <View style={styles.sectionAccentBarFeed} />
      ) : (
        <LinearGradient
          colors={WARM_COLORS}
          start={WARM_START}
          end={WARM_END}
          style={styles.sectionAccentBar}
        />
      )}
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

export function CardBack({
  data,
  onFlipPress,
  showSwipeHint = true,
  variant = "default",
  feedBackChrome = null,
  slotSize,
}: Props) {
  const isFeed = variant === "feed";
  const insets = useSafeAreaInsets();
  const location = useMemo(() => resolveLocation(data), [data]);
  const meta = data.trackMeta;
  const metaParts = [meta?.genre, meta?.year?.toString(), meta?.durationLabel].filter(Boolean) as string[];
  const showTrackBadge = data.showTrackSelectedBadge !== false;
  const art = data.albumCoverUrl?.trim();

  const legendText = data.caption?.trim() ?? "";
  const pctMock = Math.max(0, Math.min(100, Math.round(data.vibeScorePercent)));

  const [keyboardInset, setKeyboardInset] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const subShow = Keyboard.addListener(showEvt, (e) => setKeyboardInset(e.endCoordinates.height));
    const subHide = Keyboard.addListener(hideEvt, () => setKeyboardInset(0));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  if (isFeed) {
    const chrome = feedBackChrome ?? defaultFeedBackChrome(data);
    return (
      <CardBackContent
        post={data}
        onFlipBack={onFlipPress}
        slotSize={slotSize}
        likeCount={chrome.likeCount}
        liked={chrome.liked}
        onLike={chrome.onToggleLike}
        onShare={chrome.onShare}
        trackSaveCount={chrome.trackSaveCount}
        feedSaveTrack={chrome.feedSaveTrack}
        currentUserId={chrome.currentUserId}
        currentUserAvatarUrl={chrome.currentUserAvatarUrl}
        postId={chrome.postId}
      />
    );
  }

  const inFlipSlot = slotSize != null;
  const scrollKbInset = inFlipSlot ? false : Platform.OS === "ios";

  const backScroll = (
    <>
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(255,145,0,0.08)", "rgba(18, 18, 22, 0.97)", "rgba(168,85,247,0.07)"]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 28 + keyboardInset }]}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        bounces={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={scrollKbInset}
      >
        <Block delay={60} style={styles.block}>
          <View style={styles.musicTopRow}>
            <Text style={styles.blockEyebrow}>Piste</Text>
            <Pressable hitSlop={12} style={styles.moreBtn} accessibilityLabel="Plus d’options">
              <Ionicons name="ellipsis-horizontal" size={18} color="rgba(255,255,255,0.35)" />
            </Pressable>
          </View>
          <View style={styles.musicRow}>
            {art ? (
              <Image source={{ uri: art }} style={styles.cover} contentFit="cover" />
            ) : (
              <View style={[styles.cover, styles.coverPlaceholder]}>
                <Ionicons name="musical-notes" size={30} color="rgba(255,255,255,0.22)" />
              </View>
            )}
            <View style={styles.musicTexts}>
              <Text style={styles.trackTitle} numberOfLines={2}>
                {data.trackTitle}
              </Text>
              <Text style={styles.artistName} numberOfLines={1}>
                {data.artistName}
              </Text>
              {metaParts.length > 0 ? (
                <Text style={styles.metaLine} numberOfLines={1}>
                  {metaParts.join(" · ")}
                </Text>
              ) : null}
              <View style={styles.badgeRow}>
                {showTrackBadge ? (
                  <LinearGradient
                    colors={WARM_COLORS}
                    start={WARM_START}
                    end={WARM_END}
                    style={styles.trackPillBorder}
                  >
                    <View style={styles.trackPillInner}>
                      <Ionicons name="musical-notes" size={13} color="rgba(255,255,255,0.85)" />
                      <Text style={styles.trackPillText}>Track sélectionné</Text>
                    </View>
                  </LinearGradient>
                ) : null}
                {data.showCreatorBadge ? (
                  <View style={styles.creatorWrap}>
                    <CreatorBadge compact />
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        </Block>

        <Block delay={120} style={styles.block}>
          <View style={styles.vibeHeader}>
            <LinearGradient colors={WARM_COLORS} start={WARM_START} end={WARM_END} style={styles.vibeOrb}>
              <Ionicons name="heart-outline" size={22} color="rgba(255,255,255,0.92)" />
            </LinearGradient>
            <View style={styles.vibeTextCol}>
              <View style={styles.vibePercentRow}>
                <Text style={styles.vibePercent}>{pctMock}%</Text>
                <Text style={styles.vibeLabel}>vibe positive</Text>
              </View>
              <View style={styles.progressTrack}>
                <LinearGradient
                  colors={WARM_COLORS}
                  start={WARM_START}
                  end={WARM_END}
                  style={[styles.progressFill, { width: `${pctMock}%` }]}
                />
              </View>
              <Text style={styles.vibeSub}>
                {pctMock >= 75
                  ? "Cette musique transmet une énergie positive ✨"
                  : pctMock >= 55
                    ? "Une vibe lumineuse — idéale pour partager un moment."
                    : "Ambiance nuancée, entre calme et émotion."}
              </Text>
            </View>
          </View>
        </Block>

        <Block delay={180} style={styles.block}>
          <SectionLabel title="Ta légende" feed={false} />
          <Text style={[styles.legendBody, legendText.length === 0 ? styles.legendPlaceholder : null]}>
            {legendText.length > 0 ? legendText : "Ta légende apparaîtra ici."}
          </Text>
        </Block>

        {location ? (
          <Block delay={240} style={styles.block}>
            <Pressable style={styles.locPress} accessibilityRole="button">
              <View style={styles.locLeft}>
                <View style={styles.pinWrap}>
                  <Ionicons name="location-outline" size={18} color="rgba(255,255,255,0.5)" />
                </View>
                <View style={styles.locTexts}>
                  <Text style={styles.locCity}>{location.city}</Text>
                  <Text style={styles.locRegion} numberOfLines={2}>
                    {location.regionLine}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.28)" />
            </Pressable>
          </Block>
        ) : null}

        <Block delay={300} style={styles.block}>
          <SectionLabel title="Commentaires" feed={false} />
          <View style={styles.commentCard}>
            <View style={styles.commentMain}>
              {data.comments.length === 0 ? (
                <>
                  <Text style={styles.commentAuthor}>Jam</Text>
                  <Text style={styles.commentPreview}>Les commentaires de ton entourage apparaîtront ici.</Text>
                </>
              ) : (
                <>
                  {data.comments.slice(0, 2).map((c: JamComment, i: number) => (
                    <View key={c.id} style={[styles.commentItem, i > 0 ? styles.commentItemFollow : null]}>
                      <Text style={styles.commentAuthor}>{c.authorDisplay}</Text>
                      <Text style={styles.commentPreview}>{c.body}</Text>
                    </View>
                  ))}
                  {data.comments.length > 2 ? (
                    <Text style={styles.commentMore}>+{data.comments.length - 2} autre(s)…</Text>
                  ) : null}
                </>
              )}
            </View>
            <LinearGradient colors={WARM_COLORS} start={WARM_START} end={WARM_END} style={styles.mascotGrad}>
              <Ionicons name="star-outline" size={22} color="rgba(255,255,255,0.88)" />
            </LinearGradient>
          </View>
        </Block>

        <Block delay={360} style={styles.footerBlock}>
          <Pressable onPress={onFlipPress} style={styles.flipBtn} accessibilityRole="button">
            <LinearGradient
              colors={["rgba(255,255,255,0.1)", "rgba(255,255,255,0.04)"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />
            <Text style={styles.flipBtnText}>← Retour face</Text>
          </Pressable>
        </Block>

        {showSwipeHint ? (
          <Animated.View entering={FadeInDown.delay(420).duration(360)} style={styles.hintRow}>
            <Text style={styles.hintText}>Swipe de n’importe quel côté pour retourner la carte</Text>
          </Animated.View>
        ) : null}
      </ScrollView>
    </>
  );

  if (inFlipSlot) {
    return (
      <View
        style={{
          width: slotSize.width,
          height: slotSize.height,
          backgroundColor: "#000000",
          overflow: "hidden",
        }}
        collapsable={false}
      >
        {backScroll}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? Math.max(12, insets.top + 8) : 0}
    >
      {backScroll}
    </KeyboardAvoidingView>
  );
}

const BLOCK_R = 20;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
    overflow: "hidden",
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
  },
  block: {
    backgroundColor: JAM_CARDS.block,
    borderRadius: BLOCK_R,
    padding: 16,
    marginBottom: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM_CARDS.border,
  },
  blockEyebrow: {
    color: JAM_CARDS.muted2,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  musicTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  moreBtn: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  musicRow: {
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-start",
  },
  cover: {
    width: 92,
    height: 92,
    borderRadius: 18,
    backgroundColor: JAM_CARDS.card,
  },
  coverPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  musicTexts: { flex: 1, minWidth: 0 },
  trackTitle: {
    color: JAM_CARDS.text,
    fontSize: 21,
    fontWeight: "900",
    letterSpacing: -0.5,
    lineHeight: 26,
  },
  artistName: {
    marginTop: 6,
    color: JAM_CARDS.muted,
    fontSize: 15,
    fontWeight: "700",
  },
  metaLine: {
    marginTop: 8,
    color: JAM_CARDS.muted2,
    fontSize: 13,
    fontWeight: "600",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    alignItems: "center",
  },
  trackPillBorder: {
    borderRadius: 999,
    padding: 1,
  },
  trackPillInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(12,12,16,0.92)",
  },
  trackPillText: {
    color: "rgba(244,244,248,0.92)",
    fontSize: 12,
    fontWeight: "800",
  },
  creatorWrap: { alignSelf: "flex-start" },
  vibeHeader: {
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-start",
  },
  vibeOrb: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  vibeTextCol: { flex: 1, minWidth: 0 },
  vibePercentRow: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    gap: 8,
  },
  vibePercent: {
    fontSize: 34,
    fontWeight: "900",
    color: "#7D00FF",
    letterSpacing: -1.2,
  },
  vibeLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: JAM_CARDS.text,
  },
  progressTrack: {
    marginTop: 12,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  vibeSub: {
    marginTop: 12,
    color: JAM_CARDS.muted,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "600",
  },
  sectionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  sectionAccentBar: {
    width: 3,
    height: 18,
    borderRadius: 2,
  },
  sectionAccentBarFeed: {
    width: 3,
    height: 18,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  sectionTitle: {
    color: JAM_CARDS.text,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  legendBody: {
    color: "rgba(244,244,248,0.9)",
    fontSize: 15,
    lineHeight: 23,
    fontWeight: "600",
  },
  legendPlaceholder: {
    color: JAM_CARDS.muted2,
    fontWeight: "600",
  },
  locPress: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  locLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 },
  pinWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  locTexts: { flex: 1, minWidth: 0 },
  locCity: {
    color: JAM_CARDS.text,
    fontSize: 17,
    fontWeight: "900",
  },
  locRegion: {
    marginTop: 4,
    color: JAM_CARDS.muted,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  commentCard: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
    marginTop: 4,
  },
  commentMain: { flex: 1, minWidth: 0 },
  commentAuthor: {
    color: "rgba(244,244,248,0.88)",
    fontSize: 15,
    fontWeight: "800",
  },
  commentPreview: {
    marginTop: 6,
    color: JAM_CARDS.text,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "600",
  },
  commentItem: {
    marginBottom: 4,
  },
  commentItemFollow: {
    marginTop: 12,
  },
  commentMore: {
    marginTop: 8,
    color: JAM_CARDS.muted2,
    fontSize: 12,
    fontWeight: "700",
  },
  mascotGrad: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
  },
  footerBlock: {
    marginTop: 4,
    marginBottom: 6,
  },
  flipBtn: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: JAM_CARDS.borderStrong,
  },
  flipBtnText: {
    color: JAM_CARDS.text,
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  hintRow: {
    paddingHorizontal: 8,
    paddingTop: 6,
    alignItems: "center",
  },
  hintText: {
    color: JAM_CARDS.muted2,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    textAlign: "center",
    lineHeight: 16,
  },
});
