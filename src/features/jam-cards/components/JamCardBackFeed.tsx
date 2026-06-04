import { CreatorBadge } from "@/src/features/jam-cards/components/CreatorBadge";
import type { JamMusicCardData } from "@/src/features/jam-cards/types";
import { addComment, deleteMyComment, fetchComments } from "@/src/lib/comments";
import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { createSocialNotification } from "@/src/lib/socialNotifications";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import MaskedView from "@react-native-masked-view/masked-view";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const AVATARS_BUCKET = "avatars";
const DEFAULT_AVATAR =
  "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414";

const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];

/** Fond dos carte — même teinte que le cœur « trou » pour un contour dégradé sans cercle. */
const CARD_BACK_BG = "#0a0a0c";
/** Réserve sous le scroll quand le composer est en position absolue (carte flip). */
const COMPOSER_DOCK_RESERVE = 58;
/** Cœur « J’aime » : plus grand, contour dégradé, intérieur creux (trou proche du bord = anneau fin). */
const FEED_MAIN_HEART = 44;
const FEED_MAIN_HEART_HOLE = 39;

function FeedMainLikeHeart({ liked }: { liked: boolean }) {
  const s = FEED_MAIN_HEART;
  const hole = FEED_MAIN_HEART_HOLE;
  const mask = (
    <View
      style={{
        flex: 1,
        backgroundColor: "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons name="heart" size={s} color="#000" />
    </View>
  );

  if (liked) {
    return (
      <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }}>
        <MaskedView style={{ width: s, height: s }} maskElement={mask}>
          <LinearGradient
            colors={BRAND}
            start={JAM.gradientStart}
            end={JAM.gradientEnd}
            style={{ width: s, height: s }}
          />
        </MaskedView>
      </View>
    );
  }

  return (
    <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }}>
      <MaskedView style={StyleSheet.absoluteFillObject} maskElement={mask}>
        <LinearGradient
          colors={BRAND}
          start={JAM.gradientStart}
          end={JAM.gradientEnd}
          style={{ width: s, height: s }}
        />
      </MaskedView>
      <Ionicons name="heart" size={hole} color={CARD_BACK_BG} />
    </View>
  );
}

async function resolveAvatarUrl(raw: string | null | undefined): Promise<string> {
  try {
    if (!raw) return DEFAULT_AVATAR;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    const { data, error } = await supabase.storage
      .from(AVATARS_BUCKET)
      .createSignedUrl(raw, 60 * 60 * 24);
    if (error) return DEFAULT_AVATAR;
    return data?.signedUrl ?? DEFAULT_AVATAR;
  } catch {
    return DEFAULT_AVATAR;
  }
}

function formatCommentTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const sec = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (sec < 60) return "à l’instant";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}j`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function formatCountFr(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString("fr-FR");
}

type DbComment = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  parent_id?: string | null;
};

type ProfileMini = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
};

export type JamCardBackFeedChrome = {
  postId: string | null;
  currentUserId: string | null;
  currentUserAvatarUrl: string;
  likeCount: number;
  liked: boolean;
  onToggleLike: () => void;
  onShare: () => void;
  /** Affichage « X enregistrés » (titres sauvegardés globaux — mock / futur agrégat). */
  trackSaveCount: number;
  feedSaveTrack: { saved: boolean; onPress: () => void } | null;
};

type Props = {
  data: JamMusicCardData;
  onBack: () => void;
  chrome: JamCardBackFeedChrome;
  /**
   * Taille fixe de la face (flip 3D / parent en `transform`) : sans ça, KAV + ScrollView
   * peuvent rester à 0 px de hauteur sur iOS.
   */
  slotSize?: { width: number; height: number };
  /** Après un commentaire posté et liste rechargée. */
  onCommentPosted?: () => void;
};

type CommentRowUi = {
  id: string;
  authorUserId: string;
  avatarUrl: string;
  handle: string;
  time: string;
  body: string;
  likeCount: number;
  likedByMe: boolean;
};

export function JamCardBackFeed({ data, onBack, chrome, slotSize, onCommentPosted }: Props) {
  const insets = useSafeAreaInsets();
  const meta = data.trackMeta;
  const genreYear =
    [meta?.genre, meta?.year?.toString()].filter(Boolean).join(" • ") || null;
  const caption = data.caption?.trim() ?? "";
  const art = data.albumCoverUrl?.trim() || data.imageUrl;

  const [keyboardInset, setKeyboardInset] = useState(0);
  const [composerLift, setComposerLift] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const cardWrapRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);

  const keyboardTopFromEvent = useCallback((end: { screenY: number; height: number }) => {
    const windowH = Dimensions.get("window").height;
    return Math.max(end.screenY, windowH - end.height);
  }, []);

  const syncComposerAboveKeyboard = useCallback(
    (keyboardTop: number) => {
      if (slotSize == null) return;
      cardWrapRef.current?.measureInWindow((_x, y, _w, height) => {
        setComposerLift(Math.max(0, y + height - keyboardTop));
      });
    },
    [slotSize]
  );

  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const frameEvt = Platform.OS === "ios" ? "keyboardWillChangeFrame" : null;
    const onShow = (e: { endCoordinates: { screenY: number; height: number } }) => {
      setKeyboardOpen(true);
      const keyboardTop = keyboardTopFromEvent(e.endCoordinates);
      if (slotSize != null) {
        syncComposerAboveKeyboard(keyboardTop);
        requestAnimationFrame(() => syncComposerAboveKeyboard(keyboardTop));
      } else {
        setKeyboardInset(e.endCoordinates.height);
      }
    };
    const onHide = () => {
      setKeyboardOpen(false);
      setKeyboardInset(0);
      setComposerLift(0);
    };
    const subShow = Keyboard.addListener(showEvt, onShow);
    const subHide = Keyboard.addListener(hideEvt, onHide);
    const subDidShow =
      Platform.OS === "ios"
        ? Keyboard.addListener("keyboardDidShow", (e) => onShow(e))
        : null;
    const subFrame = frameEvt
      ? Keyboard.addListener(frameEvt, (e) => {
          if (e.endCoordinates.height <= 0) {
            onHide();
            return;
          }
          onShow(e);
        })
      : null;
    return () => {
      subShow.remove();
      subHide.remove();
      subDidShow?.remove();
      subFrame?.remove();
    };
  }, [slotSize, syncComposerAboveKeyboard, keyboardTopFromEvent]);

  useEffect(() => {
    if (!keyboardOpen || slotSize == null) return;
    const t = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(t);
  }, [keyboardOpen, slotSize, composerLift]);

  const [loading, setLoading] = useState(false);
  const [comments, setComments] = useState<CommentRowUi[]>([]);
  const [likesBroken, setLikesBroken] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const pid = chrome.postId;
    if (!pid) {
      setComments([]);
      return;
    }
    setLoading(true);
    setLikesBroken(false);
    try {
      const rows = await fetchComments(pid);
      const roots = rows.filter((r) => !r.parent_id);
      const userIds = Array.from(new Set(roots.map((r) => r.user_id)));
      let profMap = new Map<string, ProfileMini>();
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", userIds);
        for (const p of profs ?? []) {
          profMap.set((p as ProfileMini).id, p as ProfileMini);
        }
      }

      const avatarCache = new Map<string, string>();
      for (const uid of userIds) {
        const pr = profMap.get(uid);
        avatarCache.set(uid, await resolveAvatarUrl(pr?.avatar_url));
      }

      const ids = roots.map((r) => r.id);
      let likeCount: Record<string, number> = {};
      let myLikes = new Set<string>();
      const uid = chrome.currentUserId;

      if (ids.length > 0 && uid) {
        const { data: likeRows, error: lkErr } = await supabase
          .from("comment_likes")
          .select("comment_id, user_id")
          .in("comment_id", ids);
        if (lkErr && /comment_likes|42P01/i.test(lkErr.message)) {
          setLikesBroken(true);
        } else if (!lkErr) {
          for (const r of likeRows ?? []) {
            const row = r as { comment_id?: string; user_id?: string };
            const cid = row.comment_id;
            if (!cid) continue;
            likeCount[cid] = (likeCount[cid] ?? 0) + 1;
            if (row.user_id === uid) myLikes.add(cid);
          }
        }
      }

      const rootsSorted = [...roots].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      const list: CommentRowUi[] = rootsSorted.map((r) => {
        const pr = profMap.get(r.user_id);
        const handle = (pr?.username?.trim() || pr?.display_name?.trim() || "user").replace(/^@/, "");
        return {
          id: r.id,
          authorUserId: r.user_id,
          avatarUrl: avatarCache.get(r.user_id) ?? DEFAULT_AVATAR,
          handle,
          time: formatCommentTime(r.created_at),
          body: r.content,
          likeCount: likeCount[r.id] ?? 0,
          likedByMe: myLikes.has(r.id),
        };
      });
      setComments(list);
    } catch (e: any) {
      console.warn("[JamCardBackFeed] comments", e?.message ?? e);
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [chrome.postId, chrome.currentUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleCommentLike(commentId: string) {
    const uid = chrome.currentUserId;
    if (!uid || likesBroken) return;
    const prev = comments.find((c) => c.id === commentId);
    if (!prev) return;
    const nextLiked = !prev.likedByMe;
    const nextCount = Math.max(0, prev.likeCount + (nextLiked ? 1 : -1));
    setComments((cs) => cs.map((c) => (c.id === commentId ? { ...c, likedByMe: nextLiked, likeCount: nextCount } : c)));
    try {
      if (nextLiked) {
        const { error } = await supabase.from("comment_likes").insert({ comment_id: commentId, user_id: uid });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("comment_likes")
          .delete()
          .eq("comment_id", commentId)
          .eq("user_id", uid);
        if (error) throw error;
      }
    } catch {
      setComments((cs) =>
        cs.map((c) => (c.id === commentId ? { ...c, likedByMe: prev.likedByMe, likeCount: prev.likeCount } : c))
      );
    }
  }

  function confirmDeleteComment(commentId: string) {
    Alert.alert("Supprimer le commentaire", "Ce commentaire sera définitivement supprimé.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await deleteMyComment(commentId);
              await load();
            } catch (e: any) {
              Alert.alert("Erreur", e?.message ?? "Suppression impossible");
            }
          })();
        },
      },
    ]);
  }

  async function sendComment() {
    const text = draft.trim();
    const pid = chrome.postId;
    if (!text || !pid) return;
    if (!chrome.currentUserId) {
      Alert.alert("Connexion", "Connecte-toi pour commenter.");
      return;
    }
    setSending(true);
    try {
      await addComment(pid, text);
      setDraft("");
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (user) {
        const { data: postRow } = await supabase.from("posts").select("user_id").eq("id", pid).maybeSingle();
        const ownerId = (postRow as { user_id?: string } | null)?.user_id;
        if (ownerId && ownerId !== user.id) {
          void createSocialNotification({
            type: "comment",
            recipientUserId: ownerId,
            actorUserId: user.id,
            postId: pid,
          });
        }
      }
      await load();
      onCommentPosted?.();
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Envoi impossible");
    } finally {
      setSending(false);
    }
  }

  const likeLine = useMemo(() => formatCountFr(chrome.likeCount), [chrome.likeCount]);
  const savesLine = useMemo(() => formatCountFr(chrome.trackSaveCount), [chrome.trackSaveCount]);

  const columnStyle =
    slotSize != null
      ? {
          width: slotSize.width,
          height: slotSize.height,
          flexDirection: "column" as const,
          backgroundColor: CARD_BACK_BG,
          position: "relative" as const,
        }
      : { flex: 1, flexDirection: "column" as const };

  /** Scroll : zone au-dessus de la barre commentaire (composer fixée en bas de la carte). */
  const scrollStyle =
    slotSize != null
      ? [styles.scroll, { width: slotSize.width, flex: 1, minHeight: 0 }]
      : styles.scroll;

  /**
   * Pas d’inset safe-area complet (~34) dans la carte — léger retrait du bord pour respirer.
   */
  const composerBottomPad = 8;

  const scrollInner = (
    <>
        {/* Barre actions */}
        <View style={styles.topActions}>
          <Pressable onPress={onBack} style={styles.iconBtn} hitSlop={12} accessibilityLabel="Retour">
            <Ionicons name="chevron-back" size={26} color="rgba(255,255,255,0.92)" />
          </Pressable>
          <Pressable onPress={chrome.onShare} style={styles.iconBtn} hitSlop={12} accessibilityLabel="Partager">
            <Ionicons name="share-outline" size={22} color="rgba(255,255,255,0.92)" />
          </Pressable>
        </View>

        {/* Piste + enregistrer */}
        <View style={styles.trackBlock}>
          <Image source={{ uri: art }} style={styles.cover} contentFit="cover" />
          <View style={styles.trackMid}>
            <Text style={styles.trackTitle} numberOfLines={2}>
              {data.trackTitle}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {data.artistName}
            </Text>
            {genreYear ? (
              <View style={styles.genrePill}>
                <Text style={styles.genrePillText}>{genreYear}</Text>
              </View>
            ) : null}
            {data.showCreatorBadge ? (
              <View style={{ marginTop: 6, alignSelf: "flex-start" }}>
                <CreatorBadge compact />
              </View>
            ) : null}
          </View>
          {chrome.feedSaveTrack ? (
            <View style={styles.saveCol}>
              <LinearGradient
                colors={BRAND}
                start={JAM.gradientStart}
                end={JAM.gradientEnd}
                style={styles.saveRing}
              >
                <Pressable
                  onPress={chrome.feedSaveTrack.onPress}
                  style={({ pressed }) => [
                    styles.saveInner,
                    pressed ? { opacity: 0.9 } : null,
                  ]}
                  accessibilityLabel={chrome.feedSaveTrack.saved ? "Retirer des titres enregistrés" : "Enregistrer"}
                >
                  <Ionicons
                    name={chrome.feedSaveTrack.saved ? "bookmark" : "bookmark-outline"}
                    size={22}
                    color="#fff"
                  />
                </Pressable>
              </LinearGradient>
              <Text style={styles.saveCount}>{savesLine} enregistrés</Text>
            </View>
          ) : (
            <View style={{ width: 56 }} />
          )}
        </View>

        <View style={styles.divider} />

        {/* Description */}
        <Text style={[styles.description, !caption && styles.descriptionMuted]}>
          {caption.length > 0 ? caption : "Pas de description pour ce Jam."}
        </Text>

        <View style={styles.divider} />

        {/* Likes */}
        <View style={styles.likeZone}>
          <Pressable
            onPress={chrome.onToggleLike}
            style={styles.likePress}
            accessibilityLabel={chrome.liked ? "Retirer le j’aime" : "J’aime"}
          >
            <FeedMainLikeHeart liked={chrome.liked} />
          </Pressable>
          <Text style={styles.likeBig}>{likeLine}</Text>
          <Text style={styles.likeLabel}>J’aime</Text>
        </View>

        <View style={styles.divider} />

        {/* Commentaires */}
        <View style={styles.commentsHeader}>
          <Text style={styles.commentsTitle}>
            COMMENTAIRES ({comments.length})
          </Text>
          <Pressable style={styles.sortRow} hitSlop={8}>
            <Text style={styles.sortText}>Plus récents</Text>
            <Ionicons name="chevron-down" size={14} color="rgba(255,255,255,0.45)" />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color="rgba(255,255,255,0.4)" style={{ marginVertical: 16 }} />
        ) : comments.length === 0 ? (
          <Text style={styles.noComments}>Aucun commentaire pour l’instant.</Text>
        ) : (
          <View style={styles.commentList}>
            {comments.map((c) => {
              const isMine =
                !!chrome.currentUserId && c.authorUserId === chrome.currentUserId;
              return (
                <View key={c.id} style={styles.commentRow}>
                  <Image source={{ uri: c.avatarUrl }} style={styles.cmtAvatar} />
                  <View style={styles.cmtBody}>
                    <View style={styles.cmtMeta}>
                      <Text style={styles.cmtHandle} numberOfLines={1}>
                        {c.handle}
                      </Text>
                      <Text style={styles.cmtDot}> · </Text>
                      <Text style={styles.cmtTime}>{c.time}</Text>
                    </View>
                    <Text style={styles.cmtText}>{c.body}</Text>
                  </View>
                  <View style={styles.cmtActions}>
                    {isMine ? (
                      <Pressable
                        onPress={() => confirmDeleteComment(c.id)}
                        style={styles.cmtActionBtn}
                        hitSlop={8}
                        accessibilityLabel="Supprimer mon commentaire"
                      >
                        <Ionicons name="trash-outline" size={17} color="rgba(255,255,255,0.42)" />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => void toggleCommentLike(c.id)}
                      disabled={likesBroken || !chrome.currentUserId}
                      style={styles.cmtLikeCol}
                      hitSlop={8}
                      accessibilityLabel={c.likedByMe ? "Retirer le j’aime" : "J’aime"}
                    >
                      <Ionicons
                        name={c.likedByMe ? "heart" : "heart-outline"}
                        size={16}
                        color={c.likedByMe ? "#ff4d8a" : "rgba(255,255,255,0.35)"}
                      />
                      <Text style={styles.cmtLikeNum}>{c.likeCount > 0 ? String(c.likeCount) : ""}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
    </>
  );

  const composerEl = (
    <View
      style={[
        styles.composerDock,
        { paddingBottom: slotSize != null ? composerBottomPad : composerBottomPad + Math.max(insets.bottom, 8) },
        slotSize != null
          ? {
              position: "absolute",
              left: 0,
              right: 0,
              width: slotSize.width,
              bottom: composerLift,
            }
          : null,
      ]}
    >
      <View style={styles.composer}>
        <Image source={{ uri: chrome.currentUserAvatarUrl }} style={styles.composerAvatar} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Écris ton commentaire..."
          placeholderTextColor="rgba(255,255,255,0.32)"
          style={styles.composerInput}
          multiline
          maxLength={2000}
          editable={!sending && !!chrome.postId}
          onFocus={() => {
            if (slotSize == null) return;
            setTimeout(() => {
              scrollRef.current?.scrollToEnd({ animated: true });
            }, 120);
          }}
        />
        <Pressable
          onPress={() => void sendComment()}
          disabled={sending || !draft.trim() || !chrome.postId}
          style={({ pressed }) => [styles.sendGradWrap, pressed ? { opacity: 0.88 } : null]}
          accessibilityLabel="Envoyer"
        >
          <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.sendGrad}>
            {sending ? (
              <ActivityIndicator color="#0b0b10" size="small" />
            ) : (
              <Ionicons name="paper-plane" size={20} color="#0b0b10" />
            )}
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );

  const backScroll = (
    <View ref={cardWrapRef} style={columnStyle} collapsable={false}>
      <ScrollView
        ref={scrollRef}
        style={scrollStyle}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom:
              slotSize != null
                ? COMPOSER_DOCK_RESERVE + 12 + (keyboardOpen ? composerLift : 0)
                : 10 + keyboardInset,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
        bounces={false}
        automaticallyAdjustKeyboardInsets={slotSize == null && Platform.OS === "ios"}
      >
        {scrollInner}
      </ScrollView>
      {composerEl}
    </View>
  );

  if (slotSize != null) {
    return (
      <View
        style={{
          width: slotSize.width,
          height: slotSize.height,
          backgroundColor: CARD_BACK_BG,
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
      keyboardVerticalOffset={Platform.OS === "ios" ? Math.max(8, insets.top) : 0}
    >
      {backScroll}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#0a0a0c",
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 8 },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  trackBlock: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 4,
  },
  cover: {
    width: 72,
    height: 72,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  trackMid: { flex: 1, minWidth: 0, paddingTop: 2 },
  trackTitle: {
    color: "#fff",
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  artist: {
    marginTop: 4,
    color: "rgba(255,255,255,0.52)",
    fontSize: 15,
    fontWeight: "600",
  },
  genrePill: {
    alignSelf: "flex-start",
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
  },
  genrePillText: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 12,
    fontWeight: "700",
  },
  saveCol: { alignItems: "center", width: 72 },
  saveRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    padding: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  saveInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#121218",
    alignItems: "center",
    justifyContent: "center",
  },
  saveCount: {
    marginTop: 6,
    fontSize: 10,
    fontWeight: "700",
    color: "rgba(255,255,255,0.55)",
    textAlign: "center",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginVertical: 14,
  },
  description: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "500",
  },
  descriptionMuted: {
    color: "rgba(255,255,255,0.35)",
    fontStyle: "italic",
  },
  likeZone: {
    alignItems: "center",
    paddingVertical: 8,
  },
  likePress: {
    marginBottom: 2,
    paddingVertical: 10,
    paddingHorizontal: 20,
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  likeBig: {
    marginTop: 6,
    fontSize: 20,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: -0.3,
  },
  likeLabel: {
    marginTop: 3,
    fontSize: 13,
    fontWeight: "600",
    color: "rgba(255,255,255,0.48)",
  },
  commentsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  commentsTitle: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "rgba(255,255,255,0.55)",
  },
  sortRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  sortText: { fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.42)" },
  noComments: {
    color: "rgba(255,255,255,0.35)",
    fontSize: 14,
    marginBottom: 12,
  },
  commentList: { gap: 14, marginBottom: 4 },
  commentRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  cmtAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.08)" },
  cmtBody: { flex: 1, minWidth: 0 },
  cmtText: {
    marginTop: 5,
    color: "rgba(255,255,255,0.94)",
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "500",
  },
  cmtMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 0,
  },
  cmtHandle: {
    color: "rgba(255,255,255,0.42)",
    fontWeight: "600",
    fontSize: 12,
    maxWidth: "72%",
  },
  cmtDot: { color: "rgba(255,255,255,0.28)", fontSize: 12, fontWeight: "600" },
  cmtTime: { color: "rgba(255,255,255,0.32)", fontSize: 12, fontWeight: "600" },
  cmtActions: { alignItems: "center", gap: 6 },
  cmtActionBtn: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  cmtLikeCol: { alignItems: "center", gap: 2, minWidth: 28 },
  cmtLikeNum: { fontSize: 11, fontWeight: "700", color: "rgba(255,255,255,0.45)" },
  composerDock: {
    paddingHorizontal: 16,
    paddingTop: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.1)",
    backgroundColor: CARD_BACK_BG,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingTop: 2,
  },
  composerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginBottom: 0,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "rgba(255,255,255,0.06)",
    color: "#fff",
    fontSize: 15,
    fontWeight: "500",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
    marginBottom: 0,
  },
  sendGradWrap: { marginBottom: 0 },
  sendGrad: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
