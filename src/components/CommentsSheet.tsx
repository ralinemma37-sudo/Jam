import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { createSocialNotification } from "@/src/lib/socialNotifications";
import { supabase } from "@/src/lib/supabase";

const AVATARS_BUCKET = "avatars";
const DEFAULT_AVATAR =
  "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414";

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

function formatRelativeShort(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const sec = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (sec < 45) return "à l’instant";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} j`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

type CommentRow = {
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

export type CommentsSheetProps = {
  visible: boolean;
  postId: string | null;
  onClose: () => void;
  /** Auteur du post : peut supprimer les commentaires. */
  postOwnerId?: string | null;
  currentUserId?: string | null;
  safeBottom?: number;
};

type ListRow = {
  comment: CommentRow;
  depth: number;
  avatarUrl: string;
  authorLabel: string;
  likeCount: number;
  likedByMe: boolean;
};

function buildOrderedRows(rows: CommentRow[]): { comment: CommentRow; depth: number }[] {
  const sorted = [...rows].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  const roots = sorted.filter((r) => !r.parent_id);
  const out: { comment: CommentRow; depth: number }[] = [];
  for (const r of roots) {
    out.push({ comment: r, depth: 0 });
    const replies = sorted.filter((x) => x.parent_id === r.id);
    for (const rep of replies) out.push({ comment: rep, depth: 1 });
  }
  const shown = new Set(out.map((x) => x.comment.id));
  for (const r of sorted) {
    if (!shown.has(r.id) && r.parent_id) {
      out.push({ comment: r, depth: 1 });
      shown.add(r.id);
    }
  }
  return out;
}

export default function CommentsSheet({
  visible,
  postId,
  onClose,
  postOwnerId = null,
  currentUserId: currentUserIdProp = null,
  safeBottom: safeBottomProp,
}: CommentsSheetProps) {
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(0)).current;
  const listRef = useRef<FlatList<ListRow>>(null);

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<ListRow[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [meId, setMeId] = useState<string | null>(currentUserIdProp);
  const [replyTo, setReplyTo] = useState<{ id: string; label: string } | null>(null);
  const [likesBroken, setLikesBroken] = useState(false);

  const bottomPad = safeBottomProp ?? Math.max(12, insets.bottom + 10);

  useEffect(() => {
    setMeId(currentUserIdProp);
  }, [currentUserIdProp]);

  useEffect(() => {
    if (!visible) {
      slideAnim.setValue(0);
      return;
    }
    Animated.timing(slideAnim, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [visible, slideAnim]);

  useEffect(() => {
    if (!visible) return;
    const subShow = Keyboard.addListener("keyboardDidShow", () => {
      setTimeout(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      }, 60);
    });
    return () => subShow.remove();
  }, [visible]);

  const loadComments = useCallback(async (pid: string) => {
    try {
      setLoading(true);
      setLikesBroken(false);

      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id ?? null;
      setMeId(uid);

      const resWithParent = await supabase
        .from("comments")
        .select("id, post_id, user_id, content, created_at, parent_id")
        .eq("post_id", pid)
        .order("created_at", { ascending: true });

      let commentRows: CommentRow[];
      if (resWithParent.error) {
        const m = resWithParent.error.message.toLowerCase();
        if (m.includes("parent_id") || m.includes("column")) {
          const resFlat = await supabase
            .from("comments")
            .select("id, post_id, user_id, content, created_at")
            .eq("post_id", pid)
            .order("created_at", { ascending: true });
          if (resFlat.error) throw new Error(resFlat.error.message);
          commentRows = (resFlat.data ?? []) as CommentRow[];
        } else {
          throw new Error(resWithParent.error.message);
        }
      } else {
        commentRows = (resWithParent.data ?? []) as CommentRow[];
      }
      const userIds = Array.from(new Set(commentRows.map((c) => c.user_id)));

      const profilesMap = new Map<string, ProfileMini>();
      if (userIds.length > 0) {
        const { data: profs, error: pErr } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", userIds);
        if (pErr) throw new Error(pErr.message);
        for (const p of (profs ?? []) as ProfileMini[]) {
          profilesMap.set(p.id, p);
        }
      }

      const avatarCache = new Map<string, string>();
      for (const uid of userIds) {
        const pr = profilesMap.get(uid);
        const url = await resolveAvatarUrl(pr?.avatar_url);
        avatarCache.set(uid, url);
      }

      const ordered = buildOrderedRows(commentRows);
      const ids = ordered.map((o) => o.comment.id);

      let likeCount: Record<string, number> = {};
      let myLikes = new Set<string>();

      if (ids.length > 0 && uid) {
        const { data: likeRows, error: lkErr } = await supabase
          .from("comment_likes")
          .select("comment_id, user_id")
          .in("comment_id", ids);

        if (lkErr) {
          if (/comment_likes|schema cache|42P01/i.test(lkErr.message)) {
            setLikesBroken(true);
          }
        } else {
          for (const r of likeRows ?? []) {
            const row = r as { comment_id?: string; user_id?: string };
            const cid = row.comment_id;
            if (!cid) continue;
            likeCount[cid] = (likeCount[cid] ?? 0) + 1;
            if (row.user_id === uid) myLikes.add(cid);
          }
        }
      }

      const list: ListRow[] = ordered.map(({ comment: c, depth }) => {
        const p = profilesMap.get(c.user_id);
        const label =
          (p?.display_name && p.display_name.trim()) ||
          (p?.username && `@${p.username}`) ||
          "Utilisateur";
        return {
          comment: c,
          depth,
          avatarUrl: avatarCache.get(c.user_id) ?? DEFAULT_AVATAR,
          authorLabel: label,
          likeCount: likeCount[c.id] ?? 0,
          likedByMe: myLikes.has(c.id),
        };
      });

      setRows(list);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 80);
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible && postId) {
      void loadComments(postId);
    } else {
      setRows([]);
      setText("");
      setSending(false);
      setReplyTo(null);
    }
  }, [visible, postId, loadComments]);

  async function toggleCommentLike(commentId: string) {
    const uid = meId;
    if (!uid || likesBroken) return;
    const prev = rows.find((r) => r.comment.id === commentId);
    if (!prev) return;
    const nextLiked = !prev.likedByMe;
    const nextCount = Math.max(0, prev.likeCount + (nextLiked ? 1 : -1));

    setRows((rs) =>
      rs.map((r) =>
        r.comment.id === commentId
          ? { ...r, likedByMe: nextLiked, likeCount: nextCount }
          : r
      )
    );

    try {
      if (nextLiked) {
        const { error } = await supabase.from("comment_likes").insert({
          comment_id: commentId,
          user_id: uid,
        });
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
      setRows((rs) =>
        rs.map((r) =>
          r.comment.id === commentId
            ? { ...r, likedByMe: prev.likedByMe, likeCount: prev.likeCount }
            : r
        )
      );
      Alert.alert(
        "J’aime",
        "La table « comment_likes » est peut‑être absente. Applique la migration 20260407_comment_replies_and_likes.sql sur Supabase."
      );
    }
  }

  function confirmDelete(commentId: string) {
    Alert.alert("Supprimer le commentaire ?", undefined, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: () => void deleteComment(commentId),
      },
    ]);
  }

  async function deleteComment(commentId: string) {
    try {
      const { error } = await supabase.from("comments").delete().eq("id", commentId);
      if (error) throw new Error(error.message);
      if (postId) await loadComments(postId);
    } catch (e: any) {
      Alert.alert("Suppression", e?.message ?? "Impossible de supprimer.");
    }
  }

  async function send() {
    const pid = postId;
    const body = text.trim();
    if (!pid || !body) return;

    try {
      setSending(true);
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Non connecté");

      const insert: Record<string, unknown> = {
        post_id: pid,
        user_id: user.id,
        content: body,
      };
      if (replyTo?.id) insert.parent_id = replyTo.id;

      const { error } = await supabase.from("comments").insert(insert);
      if (error) throw new Error(error.message);

      const { data: postRow } = await supabase
        .from("posts")
        .select("user_id")
        .eq("id", pid)
        .maybeSingle();
      const ownerId = (postRow as { user_id?: string } | null)?.user_id;
      if (ownerId && ownerId !== user.id) {
        void createSocialNotification({
          type: "comment",
          recipientUserId: ownerId,
          actorUserId: user.id,
          postId: pid,
        });
      }

      setText("");
      setReplyTo(null);
      await loadComments(pid);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setSending(false);
    }
  }

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [900, 0],
  });

  return (
    <Modal visible={visible} animationType="none" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={StyleSheet.absoluteFill}
      >
        <Animated.View
          style={[
            styles.sheet,
            {
              height: "72%",
              paddingBottom: bottomPad,
              transform: [{ translateY }],
            },
          ]}
          pointerEvents="auto"
        >
          <View style={styles.sheetHeader}>
            <View style={styles.dragHandle} />
            <View style={styles.headerRow}>
              <Text style={styles.title}>Commentaires</Text>
              <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color="white" />
              </Pressable>
            </View>
          </View>

          <View style={styles.body}>
            {loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color="white" />
              </View>
            ) : (
              <FlatList
                ref={listRef}
                data={rows}
                keyExtractor={(c) => c.comment.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 10, flexGrow: 1 }}
                ListEmptyComponent={
                  <Text style={styles.empty}>Sois le premier à commenter 👀</Text>
                }
                renderItem={({ item }) => {
                  const c = item.comment;
                  const canDelete =
                    !!meId &&
                    (c.user_id === meId ||
                      (!!postOwnerId && postOwnerId === meId));
                  const timeLabel = formatRelativeShort(c.created_at);

                  return (
                    <View style={[styles.threadRow, { marginLeft: item.depth * 14 }]}>
                      <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
                      <View style={styles.threadMain}>
                        <View style={styles.threadMeta}>
                          <Text style={styles.author} numberOfLines={1}>
                            {item.authorLabel}
                          </Text>
                          <Text style={styles.metaDot}> · </Text>
                          <Text style={styles.timeLabel}>{timeLabel}</Text>
                          <View style={{ flex: 1 }} />
                          {canDelete ? (
                            <Pressable onPress={() => confirmDelete(c.id)} hitSlop={10}>
                              <Ionicons name="trash-outline" size={16} color="rgba(255,255,255,0.55)" />
                            </Pressable>
                          ) : null}
                        </View>
                        <Text style={styles.bodyText}>{c.content}</Text>
                        <View style={styles.actionsRow}>
                          <Pressable
                            onPress={() => void toggleCommentLike(c.id)}
                            style={styles.actionChip}
                            disabled={likesBroken}
                          >
                            <Ionicons
                              name={item.likedByMe ? "heart" : "heart-outline"}
                              size={16}
                              color={item.likedByMe ? "#ff2d55" : "rgba(255,255,255,0.75)"}
                            />
                            <Text style={styles.actionChipText}>
                              {item.likeCount > 0 ? String(item.likeCount) : "J’aime"}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() =>
                              setReplyTo({
                                id: c.id,
                                label: item.authorLabel,
                              })
                            }
                            style={styles.actionChip}
                          >
                            <Ionicons name="chatbubble-outline" size={15} color="rgba(255,255,255,0.75)" />
                            <Text style={styles.actionChipText}>Répondre</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                }}
              />
            )}

            {replyTo ? (
              <View style={styles.replyBanner}>
                <Text style={styles.replyBannerText} numberOfLines={1}>
                  Réponse à {replyTo.label}
                </Text>
                <Pressable onPress={() => setReplyTo(null)} hitSlop={8}>
                  <Ionicons name="close-circle" size={20} color="rgba(255,255,255,0.7)" />
                </Pressable>
              </View>
            ) : null}

            <View style={styles.composerWrap}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={replyTo ? `Réponse à ${replyTo.label}…` : "Ajouter un commentaire…"}
                placeholderTextColor="rgba(255,255,255,0.55)"
                style={styles.input}
                multiline
                onFocus={() => {
                  setTimeout(() => {
                    listRef.current?.scrollToEnd({ animated: true });
                  }, 80);
                }}
                blurOnSubmit={false}
              />

              <Pressable
                onPress={() => void send()}
                disabled={sending || !text.trim()}
                style={[styles.sendBtn, (sending || !text.trim()) && { opacity: 0.5 }]}
              >
                <Ionicons name="send" size={18} color="white" />
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#0B0B10",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    overflow: "hidden",
  },
  sheetHeader: { paddingTop: 10, paddingBottom: 8, paddingHorizontal: 14 },
  dragHandle: {
    alignSelf: "center",
    width: 44,
    height: 5,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.30)",
    marginBottom: 10,
  },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: "white", fontWeight: "900", fontSize: 16 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  body: { flex: 1, minHeight: 260 },
  loadingWrap: { padding: 18, alignItems: "center", justifyContent: "center" },
  empty: { color: "rgba(255,255,255,0.70)", fontWeight: "800", paddingTop: 14, paddingHorizontal: 14 },
  threadRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  threadMain: { flex: 1, minWidth: 0 },
  threadMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 0,
    flexWrap: "wrap",
  },
  author: { color: "rgba(255,255,255,0.45)", fontWeight: "600", fontSize: 12, flexShrink: 1 },
  metaDot: { color: "rgba(255,255,255,0.28)", fontWeight: "600", fontSize: 12 },
  timeLabel: { color: "rgba(255,255,255,0.35)", fontWeight: "600", fontSize: 12 },
  bodyText: {
    marginTop: 6,
    color: "rgba(255,255,255,0.94)",
    fontWeight: "500",
    fontSize: 16,
    lineHeight: 23,
  },
  actionsRow: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 8 },
  actionChip: { flexDirection: "row", alignItems: "center", gap: 5 },
  actionChipText: { color: "rgba(255,255,255,0.72)", fontWeight: "800", fontSize: 12 },
  replyBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  replyBannerText: { flex: 1, color: "rgba(255,255,255,0.85)", fontWeight: "800", fontSize: 13 },
  composerWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    color: "white",
    fontWeight: "700",
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
});
