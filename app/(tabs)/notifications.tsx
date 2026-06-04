import { TodStoryAvatar } from "@/src/components/tod/TodStoryAvatar";
import { PASTEL_GRADIENT } from "@/src/components/pastel";
import {
  DbNotification,
  fetchMyNotifications,
  markNotificationRead,
} from "@/src/lib/notifications";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const CANVAS = "#000000";
const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];

type NotifTab = "all" | "mentions" | "activity";

function timeNotifFr(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diffMs = Math.max(0, Date.now() - t);
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return "À l’instant";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  const msgDay = new Date(iso);
  const today = new Date();
  const yest = new Date(today);
  yest.setDate(yest.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(msgDay, yest)) return "Hier";
  const d = Math.floor(h / 24);
  if (d < 7) return msgDay.toLocaleDateString("fr-FR", { weekday: "long" });
  return msgDay.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function actionPhrase(type: string): string {
  if (type === "like") return "a aimé ta carte";
  if (type === "comment") return "a commenté ta carte";
  if (type === "follow") return "s’est abonné à toi";
  return "interaction";
}

function typeIcon(type: string): keyof typeof Ionicons.glyphMap {
  if (type === "like") return "heart";
  if (type === "comment") return "chatbubble";
  if (type === "follow") return "person-add";
  return "notifications";
}

export default function NotificationsScreen() {
  const [tab, setTab] = useState<NotifTab>("all");
  const [items, setItems] = useState<DbNotification[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const data = await fetchMyNotifications();
      setItems(data);
    } catch {
      setItems([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const mentionUnread = useMemo(
    () => items.filter((n) => n.type === "comment" && !n.read).length,
    [items]
  );

  const filtered = useMemo(() => {
    if (tab === "all") return items;
    if (tab === "mentions") return items.filter((n) => n.type === "comment");
    return items.filter((n) => n.type === "like" || n.type === "follow");
  }, [items, tab]);

  async function openNotification(n: DbNotification) {
    if (!n.read) {
      try {
        await markNotificationRead(n.id);
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      } catch {
        /* ignore */
      }
    }

    if (n.post_id && (n.type === "like" || n.type === "comment")) {
      router.push({
        pathname: "/post-viewer",
        params: { source: "single", postId: n.post_id },
      });
      return;
    }

    if (n.actor_id) {
      router.push(`/user/${n.actor_id}`);
    }
  }

  function actorName(n: DbNotification) {
    return n.actor_display_name || n.actor_username || "Quelqu’un";
  }

  async function followActor(actorId: string | null) {
    if (!actorId) return;
    const { data: auth } = await supabase.auth.getUser();
    const me = auth.user?.id;
    if (!me || me === actorId) return;
    try {
      const { error } = await supabase.from("follows").insert({
        follower_id: me,
        following_id: actorId,
      });
      const dup =
        !!error &&
        (String(error.code) === "23505" ||
          String(error.message).toLowerCase().includes("duplicate") ||
          String(error.message).toLowerCase().includes("unique"));
      if (error && !dup) throw error;
      setFollowedIds((prev) => new Set(prev).add(actorId));
    } catch (e: any) {
      Alert.alert("Abonnement", e?.message ?? "Impossible de suivre cet utilisateur.");
    }
  }

  function TabPill({
    label,
    selected,
    onPress,
    showMentionDot,
  }: {
    label: string;
    selected: boolean;
    onPress: () => void;
    showMentionDot?: boolean;
  }) {
    return (
      <Pressable onPress={onPress} style={styles.tabOuter}>
        {selected ? (
          <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.tabGrad}>
            <View style={styles.tabInnerOn}>
              {showMentionDot && mentionUnread > 0 ? (
                <View style={styles.tabDotRow}>
                  <View style={styles.tabDot} />
                </View>
              ) : null}
              <Text style={styles.tabTxtOn}>{label}</Text>
            </View>
          </LinearGradient>
        ) : (
          <View style={styles.tabInnerOff}>
            {showMentionDot && mentionUnread > 0 ? (
              <View style={styles.tabDotRow}>
                <View style={styles.tabDot} />
              </View>
            ) : null}
            <Text style={styles.tabTxtOff}>{label}</Text>
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.topRow}>
          <Text style={styles.title}>Notifications</Text>
        </View>

        <View style={styles.tabsRow}>
          <TabPill label="Toutes" selected={tab === "all"} onPress={() => setTab("all")} />
          <TabPill
            label="Mentions"
            selected={tab === "mentions"}
            onPress={() => setTab("mentions")}
            showMentionDot
          />
          <TabPill label="Activité" selected={tab === "activity"} onPress={() => setTab("activity")} />
        </View>

        <FlatList
            data={filtered}
            keyExtractor={(n) => n.id}
            contentContainerStyle={{ paddingTop: 8, paddingBottom: 32 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {tab === "mentions"
                  ? "Aucune mention pour l’instant."
                  : tab === "activity"
                    ? "Aucune activité récente."
                    : "Aucune notification."}
              </Text>
            }
            renderItem={({ item }) => {
              const icon = typeIcon(item.type);
              const sub = item.post_subline?.trim() || null;
              const showFollow = item.type === "follow" && item.actor_id && !followedIds.has(item.actor_id);

              return (
                <View style={styles.row}>
                  <View style={styles.avatarCol}>
                    {item.actor_id ? (
                      <View style={styles.avatarBlock}>
                        <TodStoryAvatar userId={item.actor_id} uri={item.actor_avatar_url} size={56} />
                        <LinearGradient
                          colors={BRAND}
                          start={JAM.gradientStart}
                          end={JAM.gradientEnd}
                          style={styles.typeIconBadge}
                        >
                          <Ionicons name={icon} size={13} color="#0b0b10" />
                        </LinearGradient>
                      </View>
                    ) : (
                      <View style={{ width: AV }} />
                    )}
                  </View>

                  <Pressable
                    onPress={() => void openNotification(item)}
                    style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.88 }]}
                  >
                    <View style={styles.mid}>
                      <Text style={styles.lineMain} numberOfLines={2}>
                        <Text style={styles.nameBold}>{actorName(item)} </Text>
                        <Text style={styles.actionTxt}>{actionPhrase(item.type)}</Text>
                      </Text>
                      {sub ? (
                        <Text style={styles.subline} numberOfLines={1}>
                          {sub}
                        </Text>
                      ) : null}
                      <Text style={styles.time}>{timeNotifFr(item.created_at)}</Text>
                    {!item.read ? <View style={styles.unreadDot} /> : null}
                    </View>
                  </Pressable>

                  <View style={styles.rightCol}>
                    {showFollow ? (
                      <Pressable onPress={() => void followActor(item.actor_id)} style={({ pressed }) => [{ opacity: pressed ? 0.88 : 1 }]}>
                        <LinearGradient
                          colors={BRAND}
                          start={JAM.gradientStart}
                          end={JAM.gradientEnd}
                          style={styles.followGrad}
                        >
                          <Text style={styles.followTxt}>Suivre</Text>
                        </LinearGradient>
                      </Pressable>
                    ) : item.post_thumb_url ? (
                      <Pressable onPress={() => void openNotification(item)}>
                        <Image source={{ uri: item.post_thumb_url }} style={styles.thumb} contentFit="cover" />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            }}
          />
      </View>
    </SafeAreaView>
  );
}

const AV = 56;
const RING = 2;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  container: { flex: 1, backgroundColor: CANVAS },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  topRow: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 18,
  },
  title: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  tabsRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  tabOuter: { flex: 1 },
  tabGrad: { borderRadius: 999, padding: RING },
  tabInnerOn: {
    borderRadius: 999,
    backgroundColor: CANVAS,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    position: "relative",
  },
  tabInnerOff: {
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
    position: "relative",
  },
  tabDotRow: { position: "absolute", top: 5, right: 12 },
  tabDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#EF4444",
  },
  tabTxtOn: { color: "#fff", fontWeight: "800", fontSize: 13 },
  tabTxtOff: { color: "rgba(255,255,255,0.42)", fontWeight: "800", fontSize: 13 },

  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  avatarCol: {
    width: AV,
    marginRight: 12,
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    minWidth: 0,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EF4444",
    marginTop: 8,
    marginLeft: 8,
  },
  sep: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.07)",
    marginLeft: 16 + AV + 12,
  },

  avatarBlock: {
    width: AV,
    height: AV,
    position: "relative",
  },
  avatarRing: {
    width: AV,
    height: AV,
    borderRadius: AV / 2,
    padding: RING,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarRingInner: {
    width: AV - RING * 2,
    height: AV - RING * 2,
    borderRadius: (AV - RING * 2) / 2,
    backgroundColor: CANVAS,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  typeIconBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: CANVAS,
  },

  mid: { flex: 1, minWidth: 0 },
  lineMain: { color: "#fff", fontSize: 15, lineHeight: 21, fontWeight: "600" },
  nameBold: { fontWeight: "900", color: "#fff" },
  actionTxt: { color: "#fff", fontWeight: "600" },
  subline: {
    marginTop: 5,
    color: "rgba(255,255,255,0.45)",
    fontSize: 13,
    fontWeight: "600",
  },
  time: {
    marginTop: 6,
    color: "rgba(255,255,255,0.38)",
    fontSize: 12,
    fontWeight: "700",
  },

  rightCol: {
    alignItems: "flex-end",
    justifyContent: "center",
    minWidth: 56,
    paddingTop: 4,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  followGrad: {
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  followTxt: { color: "#0b0b10", fontWeight: "900", fontSize: 13 },

  empty: {
    color: "rgba(255,255,255,0.4)",
    padding: 32,
    textAlign: "center",
    fontWeight: "700",
  },
});
