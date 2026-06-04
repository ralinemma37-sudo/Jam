import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  Image,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ResizeMode, Video } from "expo-av";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import CommentsSheet from "@/src/components/CommentsSheet";
import {
  JamContextMenu,
  type JamContextMenuItem,
  type JamMenuAnchor,
} from "@/src/components/JamContextMenu";
import { fetchMyLikedPostIds, setPostLike } from "@/src/lib/likes";
import { deleteMyPost } from "@/src/lib/postDeletion";
import { fetchMyVisibleProfileJamPosts } from "@/src/lib/posts";
import { fetchMySavedPostIds, fetchMySavedPosts, setSaved } from "@/src/lib/saved";
import { supabase } from "@/src/lib/supabase";
import { COLORS, JAM } from "@/src/theme/colors";

const { height: SCREEN_HEIGHT } = Dimensions.get("window");

// ⚠️ bucket utilisé pour les images de posts.
// Dans ton FEED tu utilises "posts". Si chez toi c’est "post-images", remplace ici.
const POSTS_BUCKET = "posts";

// Layout type feed
const SIDE_PADDING = 10;
const HEADER_SPACE = 44;
const CARD_TOP_OFFSET = 16;
const CARD_RADIUS = 22;
const BOTTOM_SPACE = 2;

const ACTION_BTN_SIZE = 50;
const ACTION_GAP = 10;

type ViewerPost = {
  id: string;
  user_id?: string | null;
  image_path?: string | null;
  image_url?: string | null;

  caption?: string | null;
  track_title?: string | null;
  track_artist?: string | null;

  created_at?: string | null;
  expires_at?: string | null;

  is_kept?: boolean | null;
  is_archived?: boolean | null;

  post_kind?: string | null;
  media_type?: string | null;
};

function formatTrack(p: ViewerPost) {
  if (p.track_title && p.track_artist) return `🎵 ${p.track_title} — ${p.track_artist}`;
  if (p.track_title) return `🎵 ${p.track_title}`;
  return "🎵 Sans musique";
}

async function resolvePostImageUrlFromPath(path: string | null | undefined) {
  try {
    if (!path) return null;
    const { data, error } = await supabase.storage.from(POSTS_BUCKET).createSignedUrl(path, 60 * 60);
    if (error) return null;
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

async function fetchSinglePostById(postId: string): Promise<ViewerPost[]> {
  if (!postId) return [];

  const { data, error } = await supabase
    .from("posts")
    .select(
      "id,user_id,image_path,expires_at,caption,track_title,track_artist,created_at,is_kept,is_archived,post_kind,media_type"
    )
    .eq("id", postId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return [];

  const signed = await resolvePostImageUrlFromPath((data as any).image_path);
  return [{ ...(data as any), image_url: signed } as ViewerPost];
}

async function fetchMyGalleryPosts(): Promise<ViewerPost[]> {
  const rows = await fetchMyVisibleProfileJamPosts();
  return rows.map(
    (r) =>
      ({
        id: r.id,
        user_id: r.user_id,
        image_path: r.image_path,
        image_url: r.image_url,
        caption: r.caption,
        track_title: r.track_title,
        track_artist: r.track_artist,
        created_at: r.created_at,
        expires_at: r.expires_at,
        post_kind: r.post_kind,
        media_type: r.media_type,
      }) as ViewerPost
  );
}

type ActionMenuProps = {
  liked: boolean;
  saved: boolean;
  onToggleLike: () => void;
  onOpenComments: () => void;
  onShare: () => void;
  onToggleSave: () => void;
};

function ActionMenu({ liked, saved, onToggleLike, onOpenComments, onShare, onToggleSave }: ActionMenuProps) {
  const menuAnim = useRef(new Animated.Value(liked ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(menuAnim, {
      toValue: liked ? 1 : 0,
      duration: 170,
      easing: liked ? Easing.out(Easing.quad) : Easing.in(Easing.quad),
      useNativeDriver: false, // height
    }).start();
  }, [liked, menuAnim]);

  const extraButtonsHeight = (ACTION_BTN_SIZE + ACTION_GAP) * 3;

  const extraHeight = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, extraButtonsHeight],
  });

  const extraOpacity = menuAnim.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0, 1],
  });

  const extraTranslateY = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });

  const menuBgOpacity = menuAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  return (
    <View style={styles.actionAnchor} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={[styles.menuBackplate, { opacity: menuBgOpacity }]} />

      <Animated.View
        style={[
          styles.extraButtonsWrap,
          {
            height: extraHeight,
            opacity: extraOpacity,
            transform: [{ translateY: extraTranslateY }],
          },
        ]}
        pointerEvents={liked ? "auto" : "none"}
      >
        <Pressable style={styles.actionBtn} onPress={onOpenComments}>
          <Ionicons name="chatbubble-outline" size={24} color="white" />
        </Pressable>

        <Pressable style={styles.actionBtn} onPress={onShare}>
          <Ionicons name="arrow-redo-outline" size={24} color="white" />
        </Pressable>

        <Pressable style={styles.actionBtn} onPress={onToggleSave}>
          <Ionicons name={saved ? "bookmark" : "bookmark-outline"} size={24} color="white" />
        </Pressable>
      </Animated.View>

      <Pressable style={[styles.actionBtn, styles.heartBtn]} onPress={onToggleLike}>
        <Ionicons name={liked ? "heart" : "heart-outline"} size={26} color={liked ? "#ff2d55" : "white"} />
      </Pressable>
    </View>
  );
}

export default function PostViewerScreen() {
  const insets = useSafeAreaInsets();

  const params = useLocalSearchParams<{
    source?: "saved" | "gallery" | "archives" | "single";
    postId?: string;
  }>();

  const source = (params.source ?? "saved") as "saved" | "gallery" | "archives" | "single";
  const postId = params.postId ?? "";

  const [posts, setPosts] = useState<ViewerPost[]>([]);
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);
  const [commentsPostOwnerId, setCommentsPostOwnerId] = useState<string | null>(null);

  const listRef = useRef<FlatList<ViewerPost>>(null);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [dotsMenuOpen, setDotsMenuOpen] = useState(false);
  const [dotsMenuAnchor, setDotsMenuAnchor] = useState<JamMenuAnchor | null>(null);
  const [dotsMenuPost, setDotsMenuPost] = useState<ViewerPost | null>(null);
  const dotsBtnRefs = useRef<Record<string, View | null>>({});

  const initialIndex = useMemo(() => {
    const idx = posts.findIndex((p) => p.id === postId);
    return idx >= 0 ? idx : 0;
  }, [posts, postId]);

  const load = useCallback(async () => {
    try {
      setLoading(true);

      const { data: auth } = await supabase.auth.getUser();
      setMyUserId(auth.user?.id ?? null);

      let data: ViewerPost[] = [];
      if (source === "single") {
        if (!postId) throw new Error("Post introuvable");
        data = await fetchSinglePostById(postId);
      } else if (source === "gallery") {
        data = await fetchMyGalleryPosts();
      } else {
        data = (await fetchMySavedPosts()) as any as ViewerPost[];
      }

      setPosts(data);

      const ids = data.map((p) => p.id);
      const likedSet = await fetchMyLikedPostIds(ids);
      const savedSet = await fetchMySavedPostIds(ids);

      const lmap: Record<string, boolean> = {};
      const smap: Record<string, boolean> = {};
      for (const id of ids) {
        lmap[id] = likedSet.has(id);
        smap[id] = savedSet.has(id);
      }
      setLikedMap(lmap);
      setSavedMap(smap);
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  }, [source, postId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!loading && posts.length > 0) {
      requestAnimationFrame(() => {
        try {
          listRef.current?.scrollToIndex({ index: initialIndex, animated: false });
        } catch {}
      });
    }
  }, [loading, posts.length, initialIndex]);

  async function toggleLike(id: string) {
    const wasLiked = !!likedMap[id];
    setLikedMap((prev) => ({ ...prev, [id]: !wasLiked }));
    try {
      await setPostLike(id, !wasLiked);
    } catch (e: any) {
      setLikedMap((prev) => ({ ...prev, [id]: wasLiked }));
      Alert.alert("Erreur", e?.message ?? "Erreur like");
    }
  }

  async function toggleSave(id: string) {
    const next = !savedMap[id];
    setSavedMap((prev) => ({ ...prev, [id]: next }));
    try {
      await setSaved(id, next);
    } catch (e: any) {
      setSavedMap((prev) => ({ ...prev, [id]: !next }));
      Alert.alert("Erreur", e?.message ?? "Erreur sauvegarde");
    }
  }

  function openComments(id: string, ownerId: string | null) {
    setCommentsPostId(id);
    setCommentsPostOwnerId(ownerId);
    setCommentsOpen(true);
  }

  function closeComments() {
    setCommentsOpen(false);
    setCommentsPostId(null);
    setCommentsPostOwnerId(null);
  }

  async function sharePost(item: ViewerPost) {
    try {
      const title = item.track_title
        ? `${item.track_title}${item.track_artist ? " — " + item.track_artist : ""}`
        : "Un post Jam";
      await Share.share({ message: `Écoute ça sur Jam 🎵\n${title}` });
    } catch {}
  }

  async function toggleKept(item: ViewerPost) {
    try {
      const next = !item.is_kept;
      const { error } = await supabase.from("posts").update({ is_kept: next }).eq("id", item.id);
      if (error) throw new Error(error.message);
      setPosts((prev) => prev.map((p) => (p.id === item.id ? { ...p, is_kept: next } : p)));
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }

  async function toggleArchived(item: ViewerPost) {
    try {
      const next = !item.is_archived;
      const { error } = await supabase.from("posts").update({ is_archived: next }).eq("id", item.id);
      if (error) throw new Error(error.message);
      setPosts((prev) => prev.map((p) => (p.id === item.id ? { ...p, is_archived: next } : p)));
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }

  async function deletePost(item: ViewerPost) {
    Alert.alert("Supprimer ce Jam ?", "Il disparaîtra de ton profil, du fil et des autres vues.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            if (!myUserId) throw new Error("Non connecté");
            await deleteMyPost(item.id, item.image_path);
            setPosts((prev) => prev.filter((p) => p.id !== item.id));
            router.back();
          } catch (e: any) {
            Alert.alert("Erreur", e?.message ?? "Erreur suppression");
          }
        },
      },
    ]);
  }

  function openDotsMenu(item: ViewerPost) {
    dotsBtnRefs.current[item.id]?.measureInWindow((x, y, width, height) => {
      setDotsMenuPost(item);
      setDotsMenuAnchor({ x, y, width, height });
      setDotsMenuOpen(true);
    });
  }

  const dotsMenuItems = useMemo((): JamContextMenuItem[] => {
    const item = dotsMenuPost;
    if (!item) return [];
    return [
      {
        id: "kept",
        label: item.is_kept ? "Retirer de mon profil" : "Enregistrer sur mon profil",
        icon: item.is_kept ? "person-remove-outline" : "person-add-outline",
        onPress: () => void toggleKept(item),
      },
      {
        id: "archive",
        label: item.is_archived ? "Désarchiver" : "Archiver",
        icon: item.is_archived ? "albums-outline" : "archive-outline",
        onPress: () => void toggleArchived(item),
      },
      {
        id: "delete",
        label: "Supprimer",
        icon: "trash-outline",
        destructive: true,
        onPress: () => void deletePost(item),
      },
    ];
  }, [dotsMenuPost]);

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: JAM.canvas.sunken }} edges={["top"]}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: JAM.canvas.sunken }}>
      <FlatList
        ref={listRef}
        data={posts}
        keyExtractor={(p) => p.id}
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        pagingEnabled={false}
        snapToInterval={SCREEN_HEIGHT}
        snapToAlignment="start"
        disableIntervalMomentum
        getItemLayout={(_, index) => ({ length: SCREEN_HEIGHT, offset: SCREEN_HEIGHT * index, index })}
        renderItem={({ item }) => {
          const liked = !!likedMap[item.id];
          const saved = !!savedMap[item.id];
          const isMine = !!myUserId && item.user_id === myUserId;

          return (
            <View style={{ height: SCREEN_HEIGHT }}>
              <View
                style={[
                  styles.cardWrap,
                  {
                    paddingTop: insets.top + HEADER_SPACE + CARD_TOP_OFFSET,
                    paddingBottom: insets.bottom + BOTTOM_SPACE,
                  },
                ]}
              >
                {/* ✅ CARD arrondie comme feed */}
                <View style={styles.card}>
                  {item.image_url ? (
                    item.media_type === "video" ? (
                      <Video
                        source={{ uri: item.image_url }}
                        style={styles.image}
                        resizeMode={ResizeMode.COVER}
                        shouldPlay
                        isLooping
                        isMuted={false}
                      />
                    ) : (
                      <Image source={{ uri: item.image_url }} style={styles.image} resizeMode="cover" />
                    )
                  ) : (
                    <View style={[styles.image, styles.missing]}>
                      <Text style={{ color: COLORS.textMuted }}>Média non disponible</Text>
                    </View>
                  )}

                  {/* Top back + dots */}
                  <View style={styles.topOverlay} pointerEvents="box-none">
                    <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
                      <Text style={styles.backText}>←</Text>
                    </Pressable>

                    <View style={{ flex: 1 }} />

                    {isMine ? (
                      <View
                        ref={(node) => {
                          dotsBtnRefs.current[item.id] = node;
                        }}
                        collapsable={false}
                      >
                        <Pressable onPress={() => openDotsMenu(item)} style={styles.dotsBtn} hitSlop={12}>
                          <Ionicons name="ellipsis-horizontal" size={18} color="white" />
                        </Pressable>
                      </View>
                    ) : (
                      <View style={{ width: 42 }} />
                    )}
                  </View>

                  {/* Track / caption */}
                  <View style={styles.musicOverlay} pointerEvents="none">
                    <View style={styles.trackBox}>
                      <Text style={styles.trackTitle} numberOfLines={1}>
                        {formatTrack(item)}
                      </Text>
                      {!!item.is_kept && (
                        <Text style={styles.keptLine} numberOfLines={1}>
                          ENREGISTRÉ
                        </Text>
                      )}
                      {!!item.caption && (
                        <Text style={styles.caption} numberOfLines={3}>
                          {item.caption}
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* ✅ Action menu comme feed */}
                  <ActionMenu
                    liked={liked}
                    saved={saved}
                    onToggleLike={() => void toggleLike(item.id)}
                    onOpenComments={() => openComments(item.id, item.user_id ?? null)}
                    onShare={() => void sharePost(item)}
                    onToggleSave={() => void toggleSave(item.id)}
                  />
                </View>
              </View>
            </View>
          );
        }}
      />

      <CommentsSheet
        visible={commentsOpen}
        postId={commentsPostId}
        postOwnerId={commentsPostOwnerId}
        currentUserId={myUserId}
        safeBottom={insets.bottom}
        onClose={closeComments}
      />

      <JamContextMenu
        visible={dotsMenuOpen}
        anchor={dotsMenuAnchor}
        title="Options"
        items={dotsMenuItems}
        onClose={() => {
          setDotsMenuOpen(false);
          setDotsMenuPost(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cardWrap: { flex: 1, paddingHorizontal: SIDE_PADDING },

  card: {
    flex: 1,
    borderRadius: CARD_RADIUS,
    overflow: "hidden",
    backgroundColor: JAM.matte.fill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
  },

  image: { width: "100%", height: "100%" },
  missing: { alignItems: "center", justifyContent: "center", backgroundColor: COLORS.card },

  topOverlay: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
  },

  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { color: "white", fontWeight: "900", fontSize: 18 },

  dotsBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },

  musicOverlay: {
    position: "absolute",
    left: 12,
    right: 86,
    bottom: 16,
  },

  trackBox: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
  },

  trackTitle: { color: "white", fontWeight: "900", fontSize: 14 },
  keptLine: { marginTop: 4, color: "rgba(154,215,255,0.95)", fontWeight: "900", fontSize: 11 },
  caption: { marginTop: 6, color: "rgba(255,255,255,0.92)", fontWeight: "700", fontSize: 13 },

  actionAnchor: {
    position: "absolute",
    right: 12,
    bottom: 16,
    alignItems: "center",
    justifyContent: "flex-end",
  },

  menuBackplate: {
    position: "absolute",
    bottom: 0,
    width: ACTION_BTN_SIZE + 16,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    height: (ACTION_BTN_SIZE + ACTION_GAP) * 4,
  },

  extraButtonsWrap: {
    width: ACTION_BTN_SIZE,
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
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
  },

  heartBtn: { backgroundColor: "rgba(255,255,255,0.10)" },
});
