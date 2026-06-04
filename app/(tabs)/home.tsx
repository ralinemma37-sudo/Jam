import { PostFeedMedia } from "@/src/components/PostFeedMedia";
import { fetchLikeCounts } from "@/src/lib/likeCounts";
import { addFeedSavedTrack, fetchMyFeedSavedTrackIds, removeFeedSavedTrack } from "@/src/lib/feedSavedTracks";
import { openSpotifyTrack } from "@/src/lib/jam/openExternalMusic";
import { deleteMyPost } from "@/src/lib/postDeletion";
import { getOrCreateProfile } from "@/src/lib/profile";
import { fetchMySavedPostIds, setSaved } from "@/src/lib/saved";
import { createSocialNotification } from "@/src/lib/socialNotifications";
import {
  getOrCreateDmConversation,
  messagingTablesMissingHint,
  searchProfilesForMessaging,
  sendMessage,
  type ProfileSearchRow,
} from "@/src/lib/messaging";
import { supabase } from "@/src/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ✅ UI
import CommentsSheet from "@/src/components/CommentsSheet";
import {
  JamContextMenu,
  type JamContextMenuItem,
  type JamMenuAnchor,
} from "@/src/components/JamContextMenu";
import { TodStoryAvatar } from "@/src/components/tod/TodStoryAvatar";
import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { MusicCard } from "@/src/features/jam-cards/components/MusicCard";
import type { JamMusicCardData } from "@/src/features/jam-cards/types";
import { isCreatorAccountType } from "@/src/lib/creatorAccount";
import { buildJamMusicCardData, DEFAULT_JAM_AVATAR } from "@/src/lib/jamCardData";
import { activateJamAudioSession, playSoundSafe } from "@/src/lib/audioSession";
import { previewPlayer } from "@/src/lib/previewPlayer";
import { JAM } from "@/src/theme/colors";
import { LinearGradient } from "expo-linear-gradient";

type Post = {
  id: string;
  user_id: string | null;

  image_path: string | null;
  caption: string | null;

  track_id: string | null;
  track_title: string | null;
  track_artist: string | null;
  track_preview_url: string | null;

  created_at?: string | null;
  expires_at?: string | null;

  post_kind?: string | null;
  media_type?: string | null;

  image_url?: string | null;

  track_cover_url?: string | null;
  card_location_city?: string | null;
  card_location_region?: string | null;
  creation_id?: string | null;

  // ✅ author (enrichi côté client)
  author_display_name?: string | null;
  author_username?: string | null;
  author_avatar_url?: string | null; // url signée finale
  author_account_type?: string | null;
  author_creator_badge_level?: number;
};

type ProfileLite = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  account_type?: string | null;
  creator_badge_level?: number | null;
};


const BUCKET = "posts";
const AVATARS_BUCKET = "avatars";

const SIDE_PADDING = 10;
const HEADER_SPACE = 44;
const CARD_TOP_OFFSET = 10;
const BOTTOM_SPACE = 0;
const CARD_RADIUS = 22;

const HEADER_HEIGHT = 34;
const HEADER_TOP_GAP = 8;

const ACTION_BTN_SIZE = 50;
const ACTION_GAP = 10;
const TAP_EXCLUDE_RIGHT = ACTION_BTN_SIZE + 24;

/** Post affiché comme la carte MusicCard (aperçu compose / fil) : image + pas vidéo, jam ou TOD. */
function isJamCardPost(post: Post | null | undefined): boolean {
  if (!post?.image_url) return false;
  if (post.media_type === "video") return false;
  const kind = post.post_kind ?? "jam";
  return kind === "jam" || kind === "tod";
}

function postToJamCardData(post: Post): JamMusicCardData {
  const rawUser = post.author_username ?? "utilisateur";
  const handle = rawUser.replace(/^@/, "");
  return buildJamMusicCardData(
    {
      id: post.id,
      image_url: post.image_url,
      track_title: post.track_title,
      track_artist: post.track_artist,
      track_cover_url: post.track_cover_url,
      caption: post.caption,
      card_location_city: post.card_location_city,
      card_location_region: post.card_location_region,
      creation_id: post.creation_id,
    },
    {
      displayName: post.author_display_name?.trim() || `@${handle}`,
      handle,
      avatarUrl: post.author_avatar_url ?? DEFAULT_JAM_AVATAR,
      isCreator: isCreatorAccountType(post.author_account_type),
      creatorBadgeLevel: post.author_creator_badge_level ?? 0,
    }
  );
}

/**
 * Avatar: si profile.avatar_url est déjà http(s) => ok
 * sinon => on signe via Storage avatars
 */
async function resolveAvatarUrl(raw: string | null | undefined) {
  try {
    if (!raw) return DEFAULT_JAM_AVATAR;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;

    const { data, error } = await supabase.storage
      .from(AVATARS_BUCKET)
      .createSignedUrl(raw, 60 * 60 * 24);

    if (error) return DEFAULT_JAM_AVATAR;
    return data?.signedUrl ?? DEFAULT_JAM_AVATAR;
  } catch {
    return DEFAULT_JAM_AVATAR;
  }
}


type FeedTab = "proximite" | "amis" | "univers";

type HeaderProps = {
  selected: FeedTab;
  onSelect: (v: FeedTab) => void;
  safeTop: number;
};

function FeedHeader({ selected, onSelect, safeTop }: HeaderProps) {
  const { width: winW } = useWindowDimensions();
  const segmentBarWidth = Math.min(232, Math.max(168, winW - 108));
  const tabs: { key: FeedTab; label: string }[] = [
    { key: "proximite", label: "Proximité" },
    { key: "amis", label: "Amis" },
    { key: "univers", label: "Univers" },
  ];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.headerWrap,
        { top: safeTop + HEADER_TOP_GAP, height: HEADER_HEIGHT },
      ]}
    >
      <Pressable
        onPress={() => router.push("/search")}
        style={({ pressed }) => [styles.headerSearchBtn, pressed ? { opacity: 0.72 } : null]}
        hitSlop={12}
        accessibilityLabel="Rechercher"
      >
        <Ionicons name="search-outline" size={22} color="rgba(255,255,255,0.92)" />
      </Pressable>

      <View style={[styles.headerSegmentOuter, { width: segmentBarWidth }]}>
        <View style={styles.headerSegmentTrack}>
          <View style={styles.headerSegmentRow}>
            {tabs.map((t) => {
              const active = selected === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => onSelect(t.key)}
                  style={styles.headerSegmentCell}
                  hitSlop={4}
                >
                  {active ? (
                    <LinearGradient
                      colors={[...PASTEL_GRADIENT]}
                      start={JAM.gradientStart}
                      end={JAM.gradientEnd}
                      style={styles.headerSegmentRing}
                    >
                      <View style={styles.headerSegmentInner}>
                        <Text style={styles.headerSegmentTextOn}>{t.label}</Text>
                      </View>
                    </LinearGradient>
                  ) : (
                    <View style={styles.headerSegmentInnerOff}>
                      <Text style={styles.headerSegmentTextOff}>{t.label}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * ✅ Bouton follow simple :
 * idle (outline) -> checked (✅) -> gone (null)
 */
function FollowMorphButton({
  state,
  onPress,
}: {
  state: "idle" | "checked" | "gone";
  onPress: () => void;
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (state === "checked") {
      opacity.setValue(1);
      scale.setValue(1);

      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.06,
          duration: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(170),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 140,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    }

    if (state === "idle") {
      opacity.setValue(1);
      scale.setValue(1);
    }
  }, [state, opacity, scale]);

  if (state === "gone") return null;

  return (
    <Animated.View style={{ opacity, transform: [{ scale }] }}>
      <Pressable onPress={onPress} disabled={state !== "idle"} hitSlop={10}>
        {state === "idle" ? (
          <LinearGradient
            colors={[...PASTEL_GRADIENT]}
            start={JAM.gradientStart}
            end={JAM.gradientEnd}
            style={styles.followGradientOuter}
          >
            <View style={styles.followGradientInner}>
              <Text style={styles.followText}>S’abonner</Text>
            </View>
          </LinearGradient>
        ) : (
          <LinearGradient
            colors={[...PASTEL_GRADIENT]}
            start={JAM.gradientStart}
            end={JAM.gradientEnd}
            style={styles.followChecked}
          >
            <Ionicons name="checkmark" size={16} color="#0b0b10" />
          </LinearGradient>
        )}
      </Pressable>
    </Animated.View>
  );
}


type FeedPostItemProps = {
  post: Post;
  safeTop: number;
  safeBottom: number;

  isPaused: boolean;
  liked: boolean;

  isCaptionExpanded: boolean;
  onToggleCaption: () => void;

  onSingleTap: () => void;
  onDoubleTapLike: () => void;
  onToggleLike: () => void;
  onPressComment: () => void;
  onPressShare: () => void;
  onPressSave: () => void;
  onPressSavePost: () => void;

  currentUserId: string | null;
  likeCount: number;
  trackSaved: boolean;
  postSaved: boolean;

  isMine: boolean;
  onPressDeleteOwn?: () => void;
  /** Menu … sur la face carte Jam (auteur). */
  onOwnJamCardMenu?: (anchor: JamMenuAnchor) => void;

  /** Hauteur de la cellule FlatList (viewport). */
  cellHeight: number;

  viewerAvatarUrl: string;
  onToggleSaveTrack: () => void;
};

function FeedPostItem({
  post,
  safeTop,
  safeBottom,
  isPaused,
  liked,
  isCaptionExpanded,
  onToggleCaption,

  onSingleTap,
  onDoubleTapLike,
  onToggleLike,
  onPressComment,
  onPressShare,
  onPressSave,
  onPressSavePost,

  currentUserId,
  likeCount,
  trackSaved,
  postSaved,

  isMine,
  onPressDeleteOwn,
  onOwnJamCardMenu,
  cellHeight,

  viewerAvatarUrl,
  onToggleSaveTrack,
}: FeedPostItemProps) {
  const menuAnim = useRef(new Animated.Value(liked ? 1 : 0)).current;
  const { width: winW } = useWindowDimensions();

  /** Découple l’animation du flash `liked` (ex. requête feed / état optimiste). */
  const [actionRailOpen, setActionRailOpen] = useState(!!liked);

  /** Nouveau post dans la cellule : aligner tout de suite (sans attendre le délai de fermeture). */
  useEffect(() => {
    setActionRailOpen(!!liked);
  }, [post.id]);

  /** Même post : like = ouverture immédiate ; unlike (ou glitch court) = fermeture après délai. */
  useEffect(() => {
    if (liked) {
      setActionRailOpen(true);
      return;
    }
    const t = setTimeout(() => setActionRailOpen(false), 320);
    return () => clearTimeout(t);
  }, [liked]);

  // ✅ Follow state
  const [isMe, setIsMe] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);

  // ✅ Follow UI simple
  const [followUi, setFollowUi] = useState<"idle" | "checked" | "gone">("idle");

  useEffect(() => {
    Animated.timing(menuAnim, {
      toValue: actionRailOpen ? 1 : 0,
      duration: 170,
      easing: actionRailOpen ? Easing.out(Easing.quad) : Easing.in(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [actionRailOpen, post.id, menuAnim]);

  // ✅ Follow check
  useEffect(() => {
    void refreshFollow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, post.user_id]);

  async function refreshFollow() {
    try {
      if (!currentUserId || !post.user_id) return;

      const me = currentUserId === post.user_id;
      setIsMe(me);

      if (me) {
        setIsFollowing(false);
        setFollowUi("gone");
        return;
      }

      const { data, error } = await supabase
        .from("follows")
        .select("follower_id")
        .eq("follower_id", currentUserId)
        .eq("following_id", post.user_id)
        .maybeSingle();

      if (error) {
        console.log("[FOLLOW] check error:", error.message);
        setIsFollowing(false);
        setFollowUi("idle");
        return;
      }

      const following = !!data;
      setIsFollowing(following);
      setFollowUi(following ? "gone" : "idle");
    } catch {
      setIsFollowing(false);
      setFollowUi("idle");
    }
  }

  async function followOnce() {
    try {
      if (!currentUserId || !post.user_id) return;
      if (currentUserId === post.user_id) return;

      // TikTok-like: pas d’unfollow depuis le feed
      if (isFollowing) return;

      const { error } = await supabase.from("follows").insert({
        follower_id: currentUserId,
        following_id: post.user_id,
      });

      const dup =
        !!error &&
        (String(error.code) === "23505" ||
          String(error.message).toLowerCase().includes("duplicate") ||
          String(error.message).toLowerCase().includes("unique"));

      if (error && !dup) throw new Error(error.message);

      setIsFollowing(true);
      setFollowUi("checked"); // ✅ direct

      if (!error) {
        void createSocialNotification({
          type: "follow",
          recipientUserId: post.user_id,
          actorUserId: currentUserId,
        });
      }

      setTimeout(() => {
        setFollowUi("gone");
      }, 450);
    } catch (e: any) {
      console.log("[FOLLOW] follow error:", e?.message ?? e);
      setFollowUi("idle");
    }
  }

  const extraButtonsHeight = (ACTION_BTN_SIZE + ACTION_GAP) * 4;

  const extraHeight = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, extraButtonsHeight],
  });

  const extraOpacity = menuAnim.interpolate({
    inputRange: [0, 0.15, 1],
    outputRange: [0, 0, 1],
  });

  const extraTranslateY = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });

  const authorName =
    post.author_display_name ||
    (post.author_username ? `@${post.author_username}` : "Utilisateur");

  const caption = post.caption?.trim() ?? "";
  const captionIsLong = caption.length > 92;

  function openAuthorProfile() {
    if (!post.user_id) return;
    router.push(`/user/${post.user_id}`);
  }

  const padT = safeTop + HEADER_SPACE + CARD_TOP_OFFSET;
  const padB = Math.max(0, safeBottom + BOTTOM_SPACE - 8);
  const musicH = Math.max(280, cellHeight - padT - padB);
  const musicW = winW - SIDE_PADDING * 2;

  if (isJamCardPost(post)) {
    const jamData = postToJamCardData(post);
    const feedBackChrome = {
      postId: post.id,
      currentUserId,
      currentUserAvatarUrl: viewerAvatarUrl,
      likeCount,
      liked,
      onToggleLike,
      onShare: onPressShare,
      trackSaveCount: 0,
      feedSaveTrack:
        post.track_id != null && post.track_id.length > 0
          ? { saved: trackSaved, onPress: onToggleSaveTrack }
          : null,
    };
    return (
      <View style={styles.screen}>
        <View style={[styles.cardWrap, { paddingTop: padT, paddingBottom: padB, paddingHorizontal: SIDE_PADDING }]}>
          <View style={styles.jamCardShell}>
            <MusicCard
              data={jamData}
              width={musicW}
              height={musicH}
              frontVariant="minimal"
              layout="rounded"
              previewChrome="center"
              previewAudioKey={post.track_preview_url ? `feed-${post.id}` : null}
              previewAudioUrl={post.track_preview_url}
              onAuthorPress={openAuthorProfile}
              cardBackVariant="feed"
              feedBackChrome={feedBackChrome}
              onOwnPostMenuPress={onOwnJamCardMenu}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.cardWrap,
          {
            paddingTop: safeTop + HEADER_SPACE + CARD_TOP_OFFSET,
            paddingBottom: Math.max(0, safeBottom + BOTTOM_SPACE - 8),
          },
        ]}
      >
        <View style={styles.card}>
          {isMine && onPressDeleteOwn ? (
            <Pressable
              onPress={onPressDeleteOwn}
              style={[
                styles.feedOwnPostMenu,
                { top: safeTop + HEADER_SPACE + CARD_TOP_OFFSET + 8, right: 12 },
              ]}
              hitSlop={12}
              accessibilityLabel="Supprimer mon Jam"
            >
              <View style={styles.feedOwnPostMenuInner}>
                <Ionicons name="trash-outline" size={18} color="#fff" />
              </View>
            </Pressable>
          ) : null}

          {post.image_url ? (
            <PostFeedMedia
              uri={post.image_url}
              mediaType={post.media_type === "video" ? "video" : "image"}
              imageStyle={styles.image}
              isPaused={isPaused}
              onSingleTap={onSingleTap}
              onDoubleTapLike={onDoubleTapLike}
            />
          ) : (
            <View style={styles.imageFallback}>
              <Text style={styles.fallbackText}>Image indisponible</Text>
            </View>
          )}

          {isPaused && (
            <View style={styles.pausedOverlay} pointerEvents="none">
              <View style={styles.pausedCircle}>
                <Ionicons name="play" size={26} color="white" />
              </View>
            </View>
          )}

          {post.post_kind === "tod" || post.track_title ? (
            <View style={styles.trackOverlayTop} pointerEvents="none">
              {post.post_kind === "tod" ? (
                <Text style={styles.todBadge}>TOD</Text>
              ) : null}
              {post.track_title ? (
                <Text style={styles.trackTitleTop} numberOfLines={2}>
                  {post.track_title}
                </Text>
              ) : null}
              {post.track_artist ? (
                <Text style={styles.trackArtistTop} numberOfLines={1}>
                  {post.track_artist}
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* ✅ Bottom-left overlay */}
          <View
            pointerEvents="box-none"
            style={[
              styles.bottomLeftOverlay,
              { bottom: 14 + Math.min(10, safeBottom * 0.25) },
            ]}
          >
            <View style={styles.authorRowNoCard}>
              <View style={styles.authorInfoTap}>
                {post.user_id ? (
                  <TodStoryAvatar userId={post.user_id} uri={post.author_avatar_url} size={28} />
                ) : null}
                <Pressable
                  onPress={openAuthorProfile}
                  style={({ pressed }) => [pressed && { opacity: 0.85 }]}
                  hitSlop={10}
                >
                  <Text style={styles.authorName} numberOfLines={1}>
                    {authorName}
                  </Text>
                </Pressable>
              </View>

              {!isMe && (
                <FollowMorphButton state={followUi} onPress={followOnce} />
              )}
            </View>

            {!!caption && (
              <View style={{ marginTop: 8 }}>
                <Text
                  style={styles.captionText}
                  numberOfLines={isCaptionExpanded ? 0 : 2}
                >
                  {caption}
                </Text>

                {captionIsLong && !isCaptionExpanded ? (
                  <Pressable onPress={onToggleCaption} hitSlop={10}>
                    <Text style={styles.readMore}>Lire la suite…</Text>
                  </Pressable>
                ) : captionIsLong && isCaptionExpanded ? (
                  <Pressable onPress={onToggleCaption} hitSlop={10}>
                    <Text style={styles.readMore}>Réduire</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>

          {/* Actions right */}
          <View
            style={[
              styles.actionAnchor,
              { bottom: 16 + Math.min(10, safeBottom * 0.25) },
            ]}
            pointerEvents="box-none"
          >
            <Animated.View
              style={[
                styles.extraButtonsWrap,
                {
                  height: extraHeight,
                  opacity: extraOpacity,
                  transform: [{ translateY: extraTranslateY }],
                },
              ]}
              pointerEvents={actionRailOpen ? "auto" : "none"}
            >
              <Pressable style={styles.actionBtn} onPress={onPressSavePost}>
                <Ionicons
                  name={postSaved ? "bookmark" : "bookmark-outline"}
                  size={24}
                  color="#ffffff"
                />
              </Pressable>

              <Pressable style={styles.actionBtn} onPress={onPressComment}>
                <Ionicons name="chatbubble-outline" size={24} color="white" />
              </Pressable>

              <Pressable style={styles.actionBtn} onPress={onPressShare}>
                <Ionicons name="paper-plane-outline" size={24} color="white" />
              </Pressable>

              <Pressable style={styles.actionBtn} onPress={onPressSave}>
                <Ionicons
                  name={trackSaved ? "musical-notes" : "musical-notes-outline"}
                  size={24}
                  color="#ffffff"
                />
              </Pressable>
            </Animated.View>

            <View style={styles.heartCol} collapsable={false}>
              <Pressable
                style={styles.actionBtn}
                onPress={onToggleLike}
                hitSlop={12}
              >
                <Ionicons
                  name={liked ? "heart" : "heart-outline"}
                  size={26}
                  color={liked ? "#ff2d55" : "white"}
                />
              </Pressable>
              <Text style={styles.likeCountText}>{likeCount > 999 ? "999+" : likeCount}</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export default function FeedScreen() {
  const insets = useSafeAreaInsets();
  const [selectedTab, setSelectedTab] = useState<FeedTab>("univers");

  const [posts, setPosts] = useState<Post[]>([]);
  const postsRef = useRef<Post[]>([]);

  const soundRef = useRef<Audio.Sound | null>(null);
  const playingIdRef = useRef<string | null>(null);
  const pausedIdRef = useRef<string | null>(null);
  const [pausedPostId, setPausedPostId] = useState<string | null>(null);

  const [viewportHeight, setViewportHeight] = useState(0);
  const itemHeight = Math.max(1, viewportHeight);

  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  /** Toujours aligné sur le dernier état (évite double tap / cœur avec closure `likedIds` périmée). */
  const likedIdsRef = useRef<Record<string, boolean>>({});
  const likeCountsRef = useRef<Record<string, number>>({});

  const userIdRef = useRef<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [viewerAvatarUrl, setViewerAvatarUrl] = useState(DEFAULT_JAM_AVATAR);

  const [expandedCaptions, setExpandedCaptions] = useState<
    Record<string, boolean>
  >({});

  // ✅ Bottom sheet comments
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);
  const [commentsPostOwnerId, setCommentsPostOwnerId] = useState<string | null>(null);

  /** Titres enregistrés via la note (table `user_feed_saved_tracks`). */
  const [savedTrackIds, setSavedTrackIds] = useState<Record<string, boolean>>({});
  const savedTrackIdsRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    savedTrackIdsRef.current = savedTrackIds;
  }, [savedTrackIds]);

  /** Posts enregistrés (table `saved_posts`). */
  const [savedPostIds, setSavedPostIds] = useState<Record<string, boolean>>({});
  const savedPostIdsRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    savedPostIdsRef.current = savedPostIds;
  }, [savedPostIds]);

  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const [ownerMenuAnchor, setOwnerMenuAnchor] = useState<JamMenuAnchor | null>(null);
  const [ownerMenuPost, setOwnerMenuPost] = useState<Post | null>(null);

  const [shareSheetPost, setShareSheetPost] = useState<Post | null>(null);
  const [shareJamView, setShareJamView] = useState<"root" | "jam">("root");
  const [shareJamQuery, setShareJamQuery] = useState("");
  const [shareJamResults, setShareJamResults] = useState<ProfileSearchRow[]>([]);
  const [shareJamLoading, setShareJamLoading] = useState(false);
  const [shareSending, setShareSending] = useState(false);

  /** Like en cours d’envoi : évite que loadFeed écrase l’état avant que Supabase renvoie la ligne. */
  const pendingLikedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    likedIdsRef.current = likedIds;
  }, [likedIds]);

  useEffect(() => {
    likeCountsRef.current = likeCounts;
  }, [likeCounts]);

  useEffect(() => {
    void activateJamAudioSession();
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      return () => {
        void stopAudio();
      };
    }, [])
  );

  useEffect(() => {
    return () => {
      void stopAudio();
    };
  }, []);

  async function ensureMe() {
    const { data } = await supabase.auth.getUser();
    const uid = data?.user?.id ?? null;
    userIdRef.current = uid;
    setCurrentUserId(uid);
  }

  async function getUserId() {
    if (userIdRef.current) return userIdRef.current;
    const { data: sessionData } = await supabase.auth.getSession();
    const fromSession = sessionData?.session?.user?.id ?? null;
    if (fromSession) {
      userIdRef.current = fromSession;
      setCurrentUserId(fromSession);
      return fromSession;
    }
    const { data } = await supabase.auth.getUser();
    const uid = data?.user?.id ?? null;
    userIdRef.current = uid;
    setCurrentUserId(uid);
    return uid;
  }

  const loadFeed = useCallback(async () => {
    try {
    await getUserId();

    try {
      const uid = await getUserId();
      if (uid) {
        const prof = await getOrCreateProfile();
        setViewerAvatarUrl(await resolveAvatarUrl(prof.avatar_url));
      }
    } catch {
      setViewerAvatarUrl(DEFAULT_JAM_AVATAR);
    }

    const nowIso = new Date().toISOString();

    let postsQuery = supabase
      .from("posts")
      .select(
        "id, user_id, image_path, caption, track_id, track_title, track_artist, track_preview_url, track_cover_url, card_location_city, card_location_region, creation_id, created_at, expires_at, post_kind, media_type"
      )
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false });

    if (selectedTab === "amis") {
      const uid = await getUserId();
      if (!uid) {
        console.log("[FEED] Amis: pas d’utilisateur connecté");
        postsRef.current = [];
        setPosts([]);
        return;
      }

      const { data: fol, error: fErr } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", uid);

      if (fErr) {
        console.log("[FEED] Amis follows error:", fErr.message);
        setPosts([]);
        return;
      }

      const followingIds = Array.from(
        new Set(
          (fol ?? [])
            .map((r: { following_id?: string | null }) => r.following_id)
            .filter((id): id is string => typeof id === "string" && id.length > 0)
        )
      );

      if (followingIds.length > 0) {
        postsQuery = postsQuery.in("user_id", followingIds);
      }
      /* Aucun follow : même flux que l’univers (fallback), sans casser l’onglet Amis */
    }

    const { data, error } = await postsQuery;

    if (error) {
      console.log("[FEED] Supabase error:", error.message);
      postsRef.current = [];
      setPosts([]);
      return;
    }

    const rows = (data ?? []) as Post[];
    const cleanRows = rows.filter(
      (p) => p && typeof p.id === "string" && p.id.length > 0
    );

    const withImageUrls: Post[] = await Promise.all(
      cleanRows.map(async (p) => {
        if (!p.image_path) return { ...p, image_url: null };

        const { data: signed, error: signErr } = await supabase.storage
          .from(BUCKET)
          .createSignedUrl(p.image_path, 60 * 30);

        if (signErr) {
          console.log(
            "[FEED] Signed URL error:",
            signErr.message,
            "path=",
            p.image_path
          );
          return { ...p, image_url: null };
        }

        return { ...p, image_url: signed?.signedUrl ?? null };
      })
    );

    const userIds = Array.from(
      new Set(withImageUrls.map((p) => p.user_id).filter(Boolean))
    ) as string[];

    let profileMap: Record<string, ProfileLite> = {};
    if (userIds.length > 0) {
      let profiles: ProfileLite[] | null = null;
      let pErr: { message: string } | null = null;

      const profRes = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, account_type, creator_badge_level")
        .in("id", userIds);

      if (profRes.error?.message?.includes("account_type")) {
        const fallback = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", userIds);
        profiles = (fallback.data ?? []) as ProfileLite[];
        pErr = fallback.error;
      } else {
        profiles = (profRes.data ?? []) as ProfileLite[];
        pErr = profRes.error;
      }

      if (pErr) {
        console.log("[FEED] profiles error:", pErr.message);
      } else {
        (profiles ?? []).forEach((pr) => {
          profileMap[pr.id] = pr;
        });
      }
    }

    const enriched: Post[] = await Promise.all(
      withImageUrls.map(async (p) => {
        if (!p.user_id) return p;

        const pr = profileMap[p.user_id];
        if (!pr) return p;

        const avatarFinal = await resolveAvatarUrl(pr.avatar_url);

        return {
          ...p,
          author_display_name: pr.display_name,
          author_username: pr.username,
          author_avatar_url: avatarFinal,
          author_account_type: pr.account_type ?? null,
          author_creator_badge_level: pr.creator_badge_level ?? 0,
        };
      })
    );

    postsRef.current = enriched;
    setPosts(enriched);

    const ids = enriched.map((p) => p.id).filter(Boolean);
    const meForLikes = await getUserId();
    if (meForLikes && ids.length > 0) {
      const { data: likeRows } = await supabase
        .from("likes")
        .select("post_id")
        .eq("user_id", meForLikes)
        .in("post_id", ids);
      const likedMap: Record<string, boolean> = {};
      for (const row of likeRows ?? []) {
        const pid = (row as { post_id?: string }).post_id;
        if (pid) likedMap[pid] = true;
      }
      setLikedIds((prev) => {
        const merged: Record<string, boolean> = { ...prev };
        for (const id of ids) {
          const onServer = !!likedMap[id];
          if (onServer) pendingLikedRef.current.delete(id);
          merged[id] = onServer || pendingLikedRef.current.has(id);
        }
        return merged;
      });
    } else if (ids.length > 0) {
      // Pas d’utilisateur prêt pour la requête likes : ne pas vider likedIds (sinon le menu « like » clignote).
      setLikedIds((prev) => {
        const merged: Record<string, boolean> = { ...prev };
        for (const id of ids) {
          merged[id] = !!(prev[id] || pendingLikedRef.current.has(id));
        }
        return merged;
      });
    } else {
      postsRef.current = [];
      setLikedIds({});
    }

    try {
      const counts = await fetchLikeCounts(ids);
      const countMap: Record<string, number> = {};
      for (const id of ids) countMap[id] = counts[id] ?? 0;
      setLikeCounts(countMap);
    } catch {
      setLikeCounts({});
    }

    try {
      const mePl = await getUserId();
      if (mePl) {
        const setIds = await fetchMyFeedSavedTrackIds();
        const map: Record<string, boolean> = {};
        for (const tid of setIds) map[tid] = true;
        setSavedTrackIds(map);
      } else {
        setSavedTrackIds({});
      }
    } catch {
      /* garde l’état courant si la table n’est pas encore migrée */
    }

    try {
      const meSv = await getUserId();
      if (meSv && ids.length > 0) {
        const savedIds = await fetchMySavedPostIds(ids);
        const pmap: Record<string, boolean> = {};
        for (const pid of savedIds) pmap[pid] = true;
        setSavedPostIds(pmap);
      } else {
        setSavedPostIds({});
      }
    } catch {
      /* ignore */
    }

    } catch (e) {
      console.warn("[FEED] loadFeed:", e);
    }
  }, [selectedTab]);

  useEffect(() => {
    if (!shareSheetPost || shareJamView !== "jam") return;
    const t = setTimeout(() => {
      void (async () => {
        const me = await getUserId();
        if (!me) return;
        setShareJamLoading(true);
        try {
          const rows = await searchProfilesForMessaging(me, shareJamQuery);
          setShareJamResults(rows);
        } catch (e: any) {
          const hint = messagingTablesMissingHint(e);
          if (hint) Alert.alert("Messagerie", hint);
          else console.warn("[SHARE] search:", e?.message ?? e);
          setShareJamResults([]);
        } finally {
          setShareJamLoading(false);
        }
      })();
    }, 280);
    return () => clearTimeout(t);
  }, [shareJamQuery, shareJamView, shareSheetPost?.id]);

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;
      void (async () => {
        await ensureMe();
        if (!cancelled) await loadFeed();
      })();
      return () => {
        cancelled = true;
      };
    }, [loadFeed])
  );

  function confirmDeleteOwnPost(post: Post) {
    Alert.alert(
      "Supprimer ce Jam ?",
      "Il disparaîtra de ton profil, du fil et des autres vues.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteMyPost(post.id, post.image_path);
              setPosts((prev) => prev.filter((p) => p.id !== post.id));
              if (playingIdRef.current === post.id) void stopAudio();
            } catch (e: any) {
              Alert.alert("Erreur", e?.message ?? "Suppression impossible");
            }
          },
        },
      ]
    );
  }

  function openJamCardOwnerMenu(post: Post, anchor: JamMenuAnchor) {
    setOwnerMenuPost(post);
    setOwnerMenuAnchor(anchor);
    setOwnerMenuOpen(true);
  }

  const ownerMenuItems = useMemo((): JamContextMenuItem[] => {
    const post = ownerMenuPost;
    if (!post) return [];
    return [
      {
        id: "edit",
        label: "Modifier",
        icon: "pencil-outline",
        onPress: () =>
          Alert.alert(
            "Bientôt disponible",
            "La modification depuis le fil arrive dans une prochaine version. En attendant tu peux supprimer et republier."
          ),
      },
      {
        id: "delete",
        label: "Supprimer",
        icon: "trash-outline",
        destructive: true,
        onPress: () => confirmDeleteOwnPost(post),
      },
    ];
  }, [ownerMenuPost]);

  async function stopLegacyFeedSound() {
    const s = soundRef.current;
    soundRef.current = null;
    playingIdRef.current = null;
    pausedIdRef.current = null;
    setPausedPostId(null);
    if (!s) return;
    try {
      await s.stopAsync();
      await s.unloadAsync();
    } catch {}
  }

  async function stopAudio() {
    void previewPlayer.stop();
    await stopLegacyFeedSound();
  }

  async function playPostPreview(post: Post | null) {
    if (!post?.track_preview_url) {
      await previewPlayer.syncFeedVisible(null, null);
      await stopLegacyFeedSound();
      return;
    }

    if (isJamCardPost(post)) {
      await stopLegacyFeedSound();
      await previewPlayer.syncFeedVisible(`feed-${post.id}`, post.track_preview_url);
      return;
    }

    void previewPlayer.stop();

    if (
      playingIdRef.current === post.id &&
      pausedIdRef.current !== post.id
    )
      return;

    if (
      playingIdRef.current === post.id &&
      pausedIdRef.current === post.id &&
      soundRef.current
    ) {
      try {
        await playSoundSafe(soundRef.current);
        pausedIdRef.current = null;
        setPausedPostId(null);
        return;
      } catch {}
    }

    const prev = soundRef.current;
    soundRef.current = null;
    playingIdRef.current = null;
    pausedIdRef.current = null;
    setPausedPostId(null);
    if (prev) {
      try {
        await prev.stopAsync();
      } catch {}
    }

    try {
      await activateJamAudioSession();
      const { sound } = await Audio.Sound.createAsync(
        { uri: post.track_preview_url },
        {
          shouldPlay: true,
          isLooping: true,
          progressUpdateIntervalMillis: 200,
        }
      );
      if (prev) void prev.unloadAsync().catch(() => {});

      soundRef.current = sound;
      playingIdRef.current = post.id;
      pausedIdRef.current = null;
      setPausedPostId(null);
    } catch (e: any) {
      console.log("[FEED] autoplay error:", e?.message ?? e);
      playingIdRef.current = null;
      pausedIdRef.current = null;
      setPausedPostId(null);
      if (prev) void prev.unloadAsync().catch(() => {});
    }
  }

  async function togglePauseResume(post: Post) {
    if (!soundRef.current || playingIdRef.current !== post.id) {
      await playPostPreview(post);
      return;
    }

    try {
      const status = await soundRef.current.getStatusAsync();
      if (!status.isLoaded) return;

      if (status.isPlaying) {
        await soundRef.current.pauseAsync();
        pausedIdRef.current = post.id;
        setPausedPostId(post.id);
      } else {
        await playSoundSafe(soundRef.current);
        pausedIdRef.current = null;
        setPausedPostId(null);
      }
    } catch {}
  }

  async function toggleLike(postId: string) {
    const currentlyLiked = !!likedIdsRef.current[postId];
    const prevCount = likeCountsRef.current[postId] ?? 0;
    const nextLiked = !currentlyLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    if (nextLiked) pendingLikedRef.current.add(postId);
    else pendingLikedRef.current.delete(postId);

    likedIdsRef.current = { ...likedIdsRef.current, [postId]: nextLiked };
    likeCountsRef.current = { ...likeCountsRef.current, [postId]: nextCount };
    setLikedIds({ ...likedIdsRef.current });
    setLikeCounts({ ...likeCountsRef.current });

    function rollbackLikeUi() {
      if (currentlyLiked) pendingLikedRef.current.add(postId);
      else pendingLikedRef.current.delete(postId);
      likedIdsRef.current = { ...likedIdsRef.current, [postId]: currentlyLiked };
      likeCountsRef.current = { ...likeCountsRef.current, [postId]: prevCount };
      setLikedIds({ ...likedIdsRef.current });
      setLikeCounts({ ...likeCountsRef.current });
    }

    const userId = await getUserId();
    if (!userId) {
      rollbackLikeUi();
      return;
    }

    try {
      if (nextLiked) {
        const { error } = await supabase.from("likes").insert({
          post_id: postId,
          user_id: userId,
        });
        const dup =
          !!error &&
          (String(error.code) === "23505" ||
            String(error.message).toLowerCase().includes("duplicate") ||
            String(error.message).toLowerCase().includes("unique"));
        if (error && !dup) {
          Alert.alert("Like impossible", error.message ?? "Réessaie plus tard.");
          rollbackLikeUi();
          return;
        }
        try {
          const { data: row } = await supabase
            .from("posts")
            .select("user_id")
            .eq("id", postId)
            .maybeSingle();
          const owner = (row as { user_id?: string } | null)?.user_id;
          if (owner && owner !== userId) {
            void createSocialNotification({
              type: "like",
              recipientUserId: owner,
              actorUserId: userId,
              postId,
            });
          }
        } catch (sideErr) {
          console.warn("[LIKE] notification side-effect:", sideErr);
        }
      } else {
        const { error } = await supabase
          .from("likes")
          .delete()
          .eq("post_id", postId)
          .eq("user_id", userId);
        if (error) {
          Alert.alert("Impossible de retirer le j’aime", error.message ?? "Réessaie plus tard.");
          rollbackLikeUi();
        }
      }
    } catch (e: any) {
      Alert.alert("Like", e?.message ?? "Erreur inattendue.");
      rollbackLikeUi();
    }
  }

  function openShareSheet(post: Post) {
    setShareSheetPost(post);
    setShareJamView("root");
    setShareJamQuery("");
    setShareJamResults([]);
  }

  function closeShareSheet() {
    setShareSheetPost(null);
    setShareJamView("root");
    setShareJamQuery("");
    setShareJamResults([]);
    setShareSending(false);
  }

  function buildExternalShareMessage(post: Post): string {
    const parts: string[] = [];
    if (post.caption?.trim()) parts.push(post.caption.trim());
    if (post.track_title) {
      parts.push(
        post.track_artist ? `${post.track_title} — ${post.track_artist}` : post.track_title
      );
    }
    if (post.image_url) parts.push(post.image_url);
    return parts.join("\n\n") || "Jam";
  }

  async function sharePostExternally(post: Post) {
    try {
      await Share.share({ message: buildExternalShareMessage(post) });
    } catch {
      /* annulation */
    }
  }

  async function sharePostToJamFriend(other: ProfileSearchRow) {
    const post = shareSheetPost;
    if (!post || shareSending) return;
    const me = await getUserId();
    if (!me) {
      Alert.alert("Partage", "Connecte-toi pour envoyer sur Jam.");
      return;
    }
    setShareSending(true);
    try {
      const convId = await getOrCreateDmConversation(me, other.id);
      const lines: string[] = ["📎 Publication Jam"];
      if (post.track_title) {
        lines.push(
          post.track_artist ? `${post.track_title} — ${post.track_artist}` : post.track_title
        );
      }
      if (post.caption?.trim()) lines.push(post.caption.trim());
      if (post.image_url) lines.push(post.image_url);
      const content = lines.join("\n");
      await sendMessage(convId, me, content);
      const who = other.display_name?.trim() || other.username || "ton ami";
      Alert.alert("Envoyé", `Partagé avec ${who}.`);
      closeShareSheet();
    } catch (e: any) {
      const hint = messagingTablesMissingHint(e);
      Alert.alert("Partage", hint ?? e?.message ?? "Impossible d’envoyer.");
    } finally {
      setShareSending(false);
    }
  }

  async function toggleSaveTrack(post: Post) {
    const trackId = post.track_id;
    if (!trackId) {
      Alert.alert("Titres enregistrés", "Ce post n’a pas de morceau associé.");
      return;
    }
    const saved = !!savedTrackIdsRef.current[trackId];
    try {
      if (saved) {
        await removeFeedSavedTrack(trackId);
        setSavedTrackIds((prev) => {
          const next = { ...prev };
          delete next[trackId];
          return next;
        });
      } else {
        await addFeedSavedTrack({
          trackId,
          trackTitle: post.track_title ?? "Sans titre",
          trackArtist: post.track_artist ?? "",
          trackPreviewUrl: post.track_preview_url,
        });
        setSavedTrackIds((prev) => ({ ...prev, [trackId]: true }));
      }
    } catch (e: any) {
      const m = String(e?.message ?? "").toLowerCase();
      const hint =
        m.includes("user_feed_saved_tracks") ||
        m.includes("schema cache") ||
        m.includes("does not exist") ||
        m.includes("42p01") ||
        m.includes("permission denied") ||
        (m.includes("relation") && m.includes("user_feed_saved"))
          ? "Mets à jour Supabase (20260410_feed_saved_tracks.sql + 20260411_feed_saved_tracks_grants.sql), recharge le cache API si besoin, puis réessaie."
          : null;
      Alert.alert("Titres enregistrés", hint ?? e?.message ?? "Action impossible.");
    }
  }

  async function toggleSavePost(post: Post) {
    const me = await getUserId();
    if (!me) {
      Alert.alert("Posts enregistrés", "Connecte-toi pour enregistrer une publication.");
      return;
    }
    const id = post.id;
    const was = !!savedPostIdsRef.current[id];
    try {
      setSavedPostIds((p) => ({ ...p, [id]: !was }));
      await setSaved(id, !was);
    } catch (e: any) {
      setSavedPostIds((p) => ({ ...p, [id]: was }));
      Alert.alert("Posts enregistrés", e?.message ?? "Impossible d’enregistrer.");
    }
  }

  async function likeOnly(postId: string) {
    if (likedIdsRef.current[postId]) return;
    await toggleLike(postId);
  }

  function openComments(postId: string, postOwnerId: string | null) {
    setCommentsPostId(postId);
    setCommentsPostOwnerId(postOwnerId);
    setCommentsOpen(true);
  }

  function closeComments() {
    setCommentsOpen(false);
    setCommentsPostId(null);
    setCommentsPostOwnerId(null);
  }

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    const first = viewableItems?.[0]?.item as Post | undefined;
    void playPostPreview(first ?? null);
  }).current;

  const viewConfig = useMemo(() => ({ itemVisiblePercentThreshold: 55 }), []);

  return (
    <View
      style={{ flex: 1, backgroundColor: JAM.canvas.sunken }}
      onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
    >
      <FeedHeader
        selected={selectedTab}
        onSelect={setSelectedTab}
        safeTop={insets.top}
      />

      <JamContextMenu
        visible={ownerMenuOpen}
        anchor={ownerMenuAnchor}
        title="Ta publication"
        items={ownerMenuItems}
        onClose={() => {
          setOwnerMenuOpen(false);
          setOwnerMenuPost(null);
        }}
      />

      <CommentsSheet
        visible={commentsOpen}
        postId={commentsPostId}
        postOwnerId={commentsPostOwnerId}
        currentUserId={currentUserId}
        safeBottom={insets.bottom}
        onClose={closeComments}
      />

      <Modal
        visible={!!shareSheetPost}
        transparent
        animationType="fade"
        onRequestClose={closeShareSheet}
      >
        <View style={styles.shareModalRoot}>
          <Pressable style={styles.shareBackdrop} onPress={closeShareSheet} />
          <View style={styles.shareSheetOverlay} pointerEvents="box-none">
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              style={styles.shareSheetWrap}
            >
            <View style={[styles.shareSheet, { paddingBottom: insets.bottom + 16 }]}>
              {shareJamView === "root" ? (
                <>
                  <Text style={styles.shareSheetTitle}>Partager</Text>
                  <Pressable
                    style={styles.shareSheetRow}
                    onPress={() => setShareJamView("jam")}
                  >
                    <Ionicons name="chatbubbles-outline" size={22} color="#111" />
                    <Text style={styles.shareSheetRowText}>Envoyer sur Jam</Text>
                    <Ionicons name="chevron-forward" size={20} color="#888" />
                  </Pressable>
                  <Pressable
                    style={styles.shareSheetRow}
                    onPress={() => {
                      if (shareSheetPost) void sharePostExternally(shareSheetPost);
                    }}
                  >
                    <Ionicons name="share-outline" size={22} color="#111" />
                    <Text style={styles.shareSheetRowText}>Autres apps…</Text>
                  </Pressable>
                  {shareSheetPost?.track_id ? (
                    <Pressable
                      style={[styles.shareSheetRow, { alignItems: "flex-start" }]}
                      onPress={() => {
                        const t = shareSheetPost.track_id;
                        if (t) void openSpotifyTrack(t);
                      }}
                    >
                      <Ionicons name={"logo-spotify" as keyof typeof Ionicons.glyphMap} size={22} color="#1DB954" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.shareSheetRowText}>Ouvrir sur Spotify</Text>
                        <Text style={styles.shareSheetHint} numberOfLines={2}>
                          Ajoute le titre à une playlist depuis l’app Spotify.
                        </Text>
                      </View>
                    </Pressable>
                  ) : null}
                  <Pressable style={styles.shareSheetCancel} onPress={closeShareSheet}>
                    <Text style={styles.shareSheetCancelText}>Annuler</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Pressable
                    style={styles.shareJamBack}
                    onPress={() => {
                      setShareJamView("root");
                      setShareJamQuery("");
                    }}
                  >
                    <Ionicons name="chevron-back" size={22} color="#111" />
                    <Text style={styles.shareJamBackText}>Retour</Text>
                  </Pressable>
                  <Text style={styles.shareSheetTitle}>Choisir un ami</Text>
                  <TextInput
                    value={shareJamQuery}
                    onChangeText={setShareJamQuery}
                    placeholder="Pseudo ou nom…"
                    placeholderTextColor="#999"
                    style={styles.shareJamInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  {shareJamLoading ? (
                    <ActivityIndicator style={{ marginVertical: 20 }} />
                  ) : (
                    <FlatList
                      data={shareJamResults}
                      keyExtractor={(r) => r.id}
                      keyboardShouldPersistTaps="handled"
                      style={{ maxHeight: 280 }}
                      renderItem={({ item: row }) => (
                        <Pressable
                          style={styles.shareJamRow}
                          disabled={shareSending}
                          onPress={() => void sharePostToJamFriend(row)}
                        >
                          <PersonAvatar uri={row.avatarDisplayUrl} size={40} />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.shareJamName} numberOfLines={1}>
                              {row.display_name?.trim() || row.username || "—"}
                            </Text>
                            {row.username ? (
                              <Text style={styles.shareJamUser} numberOfLines={1}>
                                @{row.username}
                              </Text>
                            ) : null}
                          </View>
                          {shareSending ? (
                            <ActivityIndicator size="small" />
                          ) : (
                            <Ionicons name="send-outline" size={20} color="#111" />
                          )}
                        </Pressable>
                      )}
                      ListEmptyComponent={
                        <Text style={styles.shareJamEmpty}>Aucun résultat.</Text>
                      }
                    />
                  )}
                </>
              )}
            </View>
            </KeyboardAvoidingView>
          </View>
        </View>
      </Modal>

      {viewportHeight === 0 ? null : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          decelerationRate="fast"
          pagingEnabled={false}
          snapToInterval={itemHeight}
          snapToAlignment="start"
          disableIntervalMomentum
          viewabilityConfig={viewConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          getItemLayout={(_, index) => ({
            length: itemHeight,
            offset: itemHeight * index,
            index,
          })}
          renderItem={({ item }) => (
            <View style={{ height: itemHeight }}>
              <FeedPostItem
                post={item}
                safeTop={insets.top}
                safeBottom={insets.bottom}
                cellHeight={itemHeight}
                isPaused={pausedPostId === item.id}
                liked={!!likedIds[item.id]}
                isCaptionExpanded={!!expandedCaptions[item.id]}
                onToggleCaption={() =>
                  setExpandedCaptions((prev) => ({
                    ...prev,
                    [item.id]: !prev[item.id],
                  }))
                }
                currentUserId={currentUserId}
                likeCount={likeCounts[item.id] ?? 0}
                trackSaved={
                  !!(item.track_id && item.track_id.length > 0 && savedTrackIds[item.track_id])
                }
                onSingleTap={() => void togglePauseResume(item)}
                onDoubleTapLike={() => void likeOnly(item.id)}
                onToggleLike={() => void toggleLike(item.id)}
                onPressComment={() => openComments(item.id, item.user_id)}
                onPressShare={() => openShareSheet(item)}
                onPressSave={() => void toggleSaveTrack(item)}
                onPressSavePost={() => void toggleSavePost(item)}
                postSaved={!!savedPostIds[item.id]}
                isMine={!!currentUserId && !!item.user_id && item.user_id === currentUserId}
                onPressDeleteOwn={
                  currentUserId && item.user_id === currentUserId
                    ? () => confirmDeleteOwnPost(item)
                    : undefined
                }
                onOwnJamCardMenu={
                  currentUserId && item.user_id === currentUserId && isJamCardPost(item)
                    ? (anchor) => openJamCardOwnerMenu(item, anchor)
                    : undefined
                }
                viewerAvatarUrl={viewerAvatarUrl}
                onToggleSaveTrack={() => void toggleSaveTrack(item)}
              />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: JAM.canvas.sunken,
    alignItems: "center",
    justifyContent: "center",
  },

  screen: { flex: 1, backgroundColor: JAM.canvas.sunken },
  cardWrap: { flex: 1, paddingHorizontal: SIDE_PADDING },

  card: {
    flex: 1,
    borderRadius: CARD_RADIUS,
    overflow: "hidden",
    backgroundColor: JAM.matte.fill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
  },

  jamCardShell: {
    flex: 1,
    position: "relative",
    alignItems: "stretch",
    justifyContent: "center",
    overflow: "visible",
  },

  image: { width: "100%", height: "100%" },

  imageFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: JAM.matte.fill,
  },
  fallbackText: { color: "rgba(255,255,255,0.6)", fontWeight: "700" },

  pausedOverlay: {
    position: "absolute",
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  pausedCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "rgba(0,0,0,0.38)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },

  trackOverlayTop: {
    position: "absolute",
    left: 12,
    top: 12,
    right: TAP_EXCLUDE_RIGHT + 28,
    zIndex: 11,
  },
  todBadge: {
    alignSelf: "flex-start",
    marginBottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
    color: "#0b0b10",
    fontWeight: "900",
    fontSize: 11,
    backgroundColor: "rgba(154,215,255,0.92)",
  },
  trackTitleTop: {
    color: "#ffffff",
    fontWeight: "900",
    fontSize: 15,
    lineHeight: 20,
    textShadowColor: "rgba(0,0,0,0.75)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  trackArtistTop: {
    marginTop: 3,
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 13,
    opacity: 0.95,
    textShadowColor: "rgba(0,0,0,0.75)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },

  bottomLeftOverlay: {
    position: "absolute",
    left: 12,
    right: TAP_EXCLUDE_RIGHT + 36,
    zIndex: 12,
  },

  authorRowNoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    alignSelf: "flex-start",
  },

  authorInfoTap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  authorAvatar: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  authorName: {
    color: "white",
    fontWeight: "900",
    fontSize: 13,
    maxWidth: 170,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 10,
  },

  // ✅ follow outline gradient
  followGradientOuter: {
    borderRadius: 999,
    padding: 1.8,
    marginLeft: 2,
  },
  followGradientInner: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "rgba(0,0,0,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 86,
  },
  followText: {
    color: "white",
    fontWeight: "900",
    fontSize: 11,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 10,
  },

  // ✅ checked state (same pill)
  followChecked: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginLeft: 2,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 54,
  },

  captionText: {
    color: "white",
    fontWeight: "800",
    fontSize: 13,
    lineHeight: 18,
    textShadowColor: "rgba(0,0,0,0.50)",
    textShadowRadius: 10,
  },
  readMore: {
    marginTop: 6,
    color: "rgba(255,255,255,0.72)",
    fontWeight: "900",
    fontSize: 12,
    textShadowColor: "rgba(0,0,0,0.50)",
    textShadowRadius: 10,
  },

  actionAnchor: {
    position: "absolute",
    right: 12,
    alignItems: "center",
    justifyContent: "flex-end",
    zIndex: 12,
    elevation: 12,
  },
  extraButtonsWrap: {
    width: 58,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "flex-end",
    marginBottom: ACTION_GAP,
    gap: ACTION_GAP,
  },
  actionBtn: {
    width: ACTION_BTN_SIZE,
    height: ACTION_BTN_SIZE,
    borderRadius: ACTION_BTN_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  heartCol: { alignItems: "center", gap: 2 },
  likeCountText: {
    color: "white",
    fontWeight: "900",
    fontSize: 11,
    minWidth: 18,
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 8,
  },

  headerWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSegmentOuter: {
    alignSelf: "center",
    height: 26,
  },
  headerSegmentTrack: {
    flex: 1,
    height: 26,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    justifyContent: "center",
    padding: 2,
  },
  headerSegmentRow: {
    flexDirection: "row",
    alignItems: "center",
    height: "100%",
    gap: 2,
  },
  headerSegmentCell: {
    flex: 1,
    height: "100%",
    alignItems: "stretch",
    justifyContent: "center",
  },
  headerSegmentRing: {
    flex: 1,
    borderRadius: 999,
    padding: 1.5,
  },
  headerSegmentInner: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  headerSegmentInnerOff: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  headerSegmentTextOn: {
    color: "rgba(255,255,255,0.95)",
    fontWeight: "800",
    fontSize: 10,
    letterSpacing: 0.12,
  },
  headerSegmentTextOff: {
    color: "rgba(255,255,255,0.48)",
    fontWeight: "700",
    fontSize: 10,
    letterSpacing: 0.08,
  },
  headerSearchBtn: {
    position: "absolute",
    left: 10,
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 51,
  },

  shareModalRoot: { flex: 1 },
  shareBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  shareSheetOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
  },
  shareSheetWrap: { width: "100%" },
  shareSheet: {
    backgroundColor: "#f6f6f8",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  shareSheetTitle: {
    fontWeight: "900",
    fontSize: 17,
    color: "#111",
    marginBottom: 12,
  },
  shareSheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#ddd",
  },
  shareSheetRowText: { flex: 1, fontWeight: "800", fontSize: 16, color: "#111" },
  shareSheetHint: {
    marginTop: 4,
    fontWeight: "600",
    fontSize: 12,
    color: "#666",
    lineHeight: 16,
  },
  shareSheetCancel: { marginTop: 8, paddingVertical: 14, alignItems: "center" },
  shareSheetCancelText: { fontWeight: "800", fontSize: 16, color: "#666" },
  shareJamBack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 8,
    alignSelf: "flex-start",
  },
  shareJamBackText: { fontWeight: "800", fontSize: 16, color: "#111" },
  shareJamInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: "600",
    color: "#111",
    marginBottom: 8,
    backgroundColor: "white",
  },
  shareJamRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e5e5",
  },
  shareJamName: { fontWeight: "800", fontSize: 15, color: "#111" },
  shareJamUser: { fontSize: 13, color: "#666", marginTop: 2 },
  shareJamEmpty: {
    textAlign: "center",
    color: "#888",
    paddingVertical: 24,
    fontWeight: "600",
  },

  feedOwnPostMenu: {
    position: "absolute",
    zIndex: 30,
  },
  feedOwnPostMenuInner: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
});
