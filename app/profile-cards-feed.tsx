import {
  JamContextMenu,
  type JamContextMenuItem,
  type JamMenuAnchor,
} from "@/src/components/JamContextMenu";
import { GradientSpinner } from "@/src/components/GradientSpinner";
import { ProfileJamFeedCell } from "@/src/components/profile/ProfileJamFeedCell";
import { isJamCardFeedPost } from "@/src/lib/jamFeedCard";
import { DEFAULT_JAM_AVATAR } from "@/src/lib/jamCardData";
import { fetchLikeCounts } from "@/src/lib/likeCounts";
import { deleteMyPost } from "@/src/lib/postDeletion";
import { getOrCreateProfile } from "@/src/lib/profile";
import { fetchMyProfileJamFeedPosts, type JamProfileFeedPost } from "@/src/lib/posts";
import { fetchMyFeedSavedTrackIds, addFeedSavedTrack, removeFeedSavedTrack } from "@/src/lib/feedSavedTracks";
import { createSocialNotification } from "@/src/lib/socialNotifications";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/colors";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { previewPlayer } from "@/src/lib/previewPlayer";

const AVATARS_BUCKET = "avatars";

async function resolveViewerAvatar(raw: string | null | undefined): Promise<string> {
  try {
    if (!raw) return DEFAULT_JAM_AVATAR;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    const { data, error } = await supabase.storage.from(AVATARS_BUCKET).createSignedUrl(raw, 60 * 60 * 24);
    if (error) return DEFAULT_JAM_AVATAR;
    return data?.signedUrl ?? DEFAULT_JAM_AVATAR;
  } catch {
    return DEFAULT_JAM_AVATAR;
  }
}

export default function ProfileCardsFeedScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ startPostId?: string }>();
  const startPostId = typeof params.startPostId === "string" ? params.startPostId : params.startPostId?.[0];

  const [posts, setPosts] = useState<JamProfileFeedPost[]>([]);
  const postsRef = useRef<JamProfileFeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewportHeight, setViewportHeight] = useState(0);
  const itemHeight = Math.max(1, viewportHeight);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  const [viewerAvatarUrl, setViewerAvatarUrl] = useState(DEFAULT_JAM_AVATAR);

  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const likedIdsRef = useRef<Record<string, boolean>>({});
  const likeCountsRef = useRef<Record<string, number>>({});
  const pendingLikedRef = useRef<Set<string>>(new Set());

  const [savedTrackIds, setSavedTrackIds] = useState<Record<string, boolean>>({});
  const savedTrackIdsRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    savedTrackIdsRef.current = savedTrackIds;
  }, [savedTrackIds]);

  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const [ownerMenuAnchor, setOwnerMenuAnchor] = useState<JamMenuAnchor | null>(null);
  const [ownerMenuPost, setOwnerMenuPost] = useState<JamProfileFeedPost | null>(null);

  const initialScrollIndex = useMemo(() => {
    if (!startPostId || posts.length === 0) return 0;
    const ix = posts.findIndex((p) => p.id === startPostId);
    return ix >= 0 ? ix : 0;
  }, [startPostId, posts]);

  useEffect(() => {
    likedIdsRef.current = likedIds;
  }, [likedIds]);

  useEffect(() => {
    likeCountsRef.current = likeCounts;
  }, [likeCounts]);

  async function getUserId(): Promise<string | null> {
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const uid = await getUserId();
      if (uid) {
        try {
          const prof = await getOrCreateProfile();
          setViewerAvatarUrl(await resolveViewerAvatar(prof?.avatar_url));
        } catch {
          setViewerAvatarUrl(DEFAULT_JAM_AVATAR);
        }
      }

      const rows = await fetchMyProfileJamFeedPosts();
      const jamOnly = rows.filter((p) => isJamCardFeedPost(p));
      postsRef.current = jamOnly;
      setPosts(jamOnly);

      const ids = jamOnly.map((p) => p.id).filter(Boolean);
      if (uid && ids.length > 0) {
        const { data: likeRows } = await supabase
          .from("likes")
          .select("post_id")
          .eq("user_id", uid)
          .in("post_id", ids);
        const likedMap: Record<string, boolean> = {};
        for (const row of likeRows ?? []) {
          const pid = (row as { post_id?: string }).post_id;
          if (pid) likedMap[pid] = true;
        }
        setLikedIds(likedMap);
        const counts = await fetchLikeCounts(ids);
        const countMap: Record<string, number> = {};
        for (const id of ids) countMap[id] = counts[id] ?? 0;
        setLikeCounts(countMap);
      } else {
        setLikedIds({});
        setLikeCounts({});
      }

      try {
        if (uid) {
          const setIds = await fetchMyFeedSavedTrackIds();
          const map: Record<string, boolean> = {};
          for (const tid of setIds) map[tid] = true;
          setSavedTrackIds(map);
        } else {
          setSavedTrackIds({});
        }
      } catch {
        setSavedTrackIds({});
      }

    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Impossible de charger tes cartes.");
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      return () => {
        void previewPlayer.stop();
        void previewPlayer.syncFeedVisible(null, null);
      };
    }, [])
  );

  async function playPostPreview(post: JamProfileFeedPost | null) {
    if (!post?.track_preview_url) {
      await previewPlayer.syncFeedVisible(null, null);
      return;
    }
    if (isJamCardFeedPost(post)) {
      await previewPlayer.syncFeedVisible(`feed-${post.id}`, post.track_preview_url);
      return;
    }
    await previewPlayer.stop();
  }

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: JamProfileFeedPost }[] }) => {
    const first = viewableItems?.[0]?.item;
    void playPostPreview(first ?? null);
  }).current;

  const viewConfig = useMemo(() => ({ itemVisiblePercentThreshold: 55 }), []);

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
          rollbackLikeUi();
          Alert.alert("Like impossible", error.message ?? "Réessaie plus tard.");
          return;
        }
        try {
          const { data: row } = await supabase.from("posts").select("user_id").eq("id", postId).maybeSingle();
          const owner = (row as { user_id?: string } | null)?.user_id;
          if (owner && owner !== userId) {
            void createSocialNotification({
              type: "like",
              recipientUserId: owner,
              actorUserId: userId,
              postId,
            });
          }
        } catch {
          /* ignore */
        }
      } else {
        const { error } = await supabase
          .from("likes")
          .delete()
          .eq("post_id", postId)
          .eq("user_id", userId);
        if (error) {
          rollbackLikeUi();
          Alert.alert("Impossible de retirer le j’aime", error.message ?? "Réessaie plus tard.");
        }
      }
    } catch (e: any) {
      rollbackLikeUi();
      Alert.alert("Like", e?.message ?? "Erreur.");
    }
  }

  async function toggleSaveTrack(post: JamProfileFeedPost) {
    const trackId = post.track_id?.trim();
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
      Alert.alert("Titres enregistrés", e?.message ?? "Action impossible.");
    }
  }

  function buildShareMessage(post: JamProfileFeedPost): string {
    const parts: string[] = [];
    if (post.caption?.trim()) parts.push(post.caption.trim());
    if (post.track_title) {
      parts.push(post.track_artist ? `${post.track_title} — ${post.track_artist}` : post.track_title);
    }
    if (post.image_url) parts.push(post.image_url);
    return parts.join("\n\n") || "Jam";
  }

  async function sharePostExternally(post: JamProfileFeedPost) {
    try {
      await Share.share({ message: buildShareMessage(post) });
    } catch {
      /* ignore */
    }
  }

  function confirmDelete(post: JamProfileFeedPost) {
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
              postsRef.current = postsRef.current.filter((p) => p.id !== post.id);
              void previewPlayer.syncFeedVisible(null, null);
            } catch (e: any) {
              Alert.alert("Erreur", e?.message ?? "Suppression impossible");
            }
          },
        },
      ]
    );
  }

  function openOwnerMenu(post: JamProfileFeedPost, anchor: JamMenuAnchor) {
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
            "La modification arrive dans une prochaine version. En attendant tu peux supprimer et republier."
          ),
      },
      {
        id: "delete",
        label: "Supprimer",
        icon: "trash-outline",
        destructive: true,
        onPress: () => confirmDelete(post),
      },
    ];
  }, [ownerMenuPost]);

  if (loading) {
    return (
      <View style={styles.center}>
        <GradientSpinner size={34} />
      </View>
    );
  }

  if (!loading && posts.length === 0) {
    return (
      <View style={styles.root}>
        <View style={[styles.topBar, { paddingTop: insets.top }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12} accessibilityLabel="Retour">
            <Ionicons name="chevron-back" size={26} color="rgba(255,255,255,0.92)" />
          </Pressable>
          <Text style={styles.topTitle}>Mes cartes</Text>
          <View style={styles.backSpacer} />
        </View>
        <View style={styles.center}>
          <Text style={styles.emptyText}>Aucune carte à afficher.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { paddingTop: insets.top }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12} accessibilityLabel="Retour">
          <Ionicons name="chevron-back" size={26} color="rgba(255,255,255,0.92)" />
        </Pressable>
        <Text style={styles.topTitle}>Mes cartes</Text>
        <View style={styles.backSpacer} />
      </View>

      <View style={styles.listRegion} onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}>
        {viewportHeight === 0 ? null : (
        <FlatList
          key={`pf-${startPostId ?? "all"}-${posts.length}`}
          data={posts}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          decelerationRate="fast"
          pagingEnabled={false}
          snapToInterval={itemHeight}
          snapToAlignment="start"
          disableIntervalMomentum
          initialScrollIndex={posts.length > 0 ? Math.min(initialScrollIndex, posts.length - 1) : undefined}
          viewabilityConfig={viewConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          getItemLayout={(_, index) => ({
            length: itemHeight,
            offset: itemHeight * index,
            index,
          })}
          renderItem={({ item }) => (
            <View style={{ height: itemHeight }}>
              <ProfileJamFeedCell
                post={item}
                safeTop={0}
                safeBottom={insets.bottom}
                cellHeight={itemHeight}
                currentUserId={currentUserId}
                viewerAvatarUrl={viewerAvatarUrl}
                likeCount={likeCounts[item.id] ?? 0}
                liked={!!likedIds[item.id]}
                trackSaved={!!(item.track_id && item.track_id.length > 0 && savedTrackIds[item.track_id])}
                onToggleLike={() => void toggleLike(item.id)}
                onPressShare={() => void sharePostExternally(item)}
                onToggleSaveTrack={() => void toggleSaveTrack(item)}
                onOwnPostMenuPress={(anchor) => openOwnerMenu(item, anchor)}
              />
            </View>
          )}
        />
        )}
      </View>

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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: JAM.canvas.sunken },
  listRegion: { flex: 1 },
  center: {
    flex: 1,
    backgroundColor: JAM.canvas.sunken,
    alignItems: "center",
    justifyContent: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    minHeight: 44,
    zIndex: 20,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  backSpacer: { width: 44 },
  topTitle: {
    flex: 1,
    textAlign: "center",
    color: "rgba(255,255,255,0.92)",
    fontWeight: "800",
    fontSize: 16,
  },
  emptyText: {
    color: "rgba(255,255,255,0.55)",
    fontWeight: "700",
    fontSize: 15,
    textAlign: "center",
    paddingHorizontal: 24,
  },
});
