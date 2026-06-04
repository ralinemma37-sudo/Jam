import { PersonAvatar } from "@/src/components/PersonAvatar";
import { TodStoryAvatar } from "@/src/components/tod/TodStoryAvatar";
import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { fetchMyConversations, type ConversationListItem } from "@/src/lib/messaging";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const CANVAS = "#000000";
const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];

type InboxTab = "main" | "requests" | "groups";

function timeAgoFr(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const now = Date.now();
  const diffMs = Math.max(0, now - t);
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
  if (d < 7) {
    return msgDay.toLocaleDateString("fr-FR", { weekday: "long" });
  }
  return msgDay.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Ligne « en écoute » façon ref (heuristique sur le dernier message). */
function activityFromMessage(msg: string): { label: string; color: string } | null {
  const m = msg.trim();
  if (!m) return null;
  if (/open\.spotify\.com|spotify:\/\//i.test(m)) {
    return { label: "Lien Spotify", color: "#7D00FF" };
  }
  if (/youtube\.com|youtu\.be/i.test(m)) {
    return { label: "Vidéo YouTube", color: "#FF4FDB" };
  }
  if (/soundcloud\.com/i.test(m)) {
    return { label: "SoundCloud", color: "#F97316" };
  }
  return null;
}

export default function MessagesScreen() {
  const [q, setQ] = useState("");
  const [inboxTab, setInboxTab] = useState<InboxTab>("main");
  const [rows, setRows] = useState<ConversationListItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) {
        setRows([]);
        return;
      }
      const list = await fetchMyConversations(uid);
      setRows(list);
    } catch {
      setRows([]);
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

  const requestUnreadCount = useMemo(
    () => rows.filter((c) => !c.isGroup && c.unread).length,
    [rows]
  );

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    let base = rows;

    if (inboxTab === "main") {
      base = base.filter((c) => !c.isGroup);
    } else if (inboxTab === "requests") {
      base = base.filter((c) => !c.isGroup && c.unread);
    } else {
      base = base.filter((c) => c.isGroup);
    }

    if (!query) return base;
    return base.filter((c) => {
      const name = c.otherDisplayName.toLowerCase();
      const user = c.otherUsername.toLowerCase();
      const msg = c.lastMessage.toLowerCase();
      return name.includes(query) || user.includes(query) || msg.includes(query);
    });
  }, [rows, q, inboxTab]);

  function TabPill({
    id,
    label,
    selected,
    onPress,
    badgeDots,
  }: {
    id: InboxTab;
    label: string;
    selected: boolean;
    onPress: () => void;
    badgeDots?: boolean;
  }) {
    return (
      <Pressable onPress={onPress} style={styles.tabOuter}>
        {selected ? (
          <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.tabGradRing}>
            <View style={styles.tabInnerOn}>
              {badgeDots && requestUnreadCount > 0 ? (
                <View style={styles.tabDotsRow}>
                  <View style={styles.tabDot} />
                  <View style={styles.tabDot} />
                </View>
              ) : null}
              <Text style={styles.tabTxtOn}>{label}</Text>
            </View>
          </LinearGradient>
        ) : (
          <View style={styles.tabInnerOff}>
            {id === "requests" && requestUnreadCount > 0 ? (
              <View style={styles.tabDotsRow}>
                <View style={styles.tabDot} />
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
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Messages</Text>
            <Pressable
              onPress={() => router.push("/messages/new")}
              style={({ pressed }) => [styles.composeBtn, pressed && { opacity: 0.85 }]}
              hitSlop={12}
              accessibilityLabel="Nouveau message"
            >
              <Ionicons name="create-outline" size={26} color="#fff" />
            </Pressable>
          </View>

          <View style={styles.searchWrap}>
            <Ionicons name="search" size={18} color="rgba(255,255,255,0.45)" style={{ marginRight: 10 }} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Rechercher"
              placeholderTextColor="rgba(255,255,255,0.38)"
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>

          <View style={styles.tabsRow}>
            <TabPill id="main" label="Principale" selected={inboxTab === "main"} onPress={() => setInboxTab("main")} />
            <TabPill
              id="requests"
              label="Demandes"
              selected={inboxTab === "requests"}
              onPress={() => setInboxTab("requests")}
              badgeDots
            />
            <TabPill id="groups" label="Groupes" selected={inboxTab === "groups"} onPress={() => setInboxTab("groups")} />
          </View>
        </View>

        <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingTop: 4, paddingBottom: 32 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />
            }
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            renderItem={({ item }) => {
              const activity = activityFromMessage(item.lastMessage);
              const preview =
                item.lastMessage.length > 90 ? `${item.lastMessage.slice(0, 88)}…` : item.lastMessage || "—";
              return (
                <Pressable
                  onPress={() => router.push(`/messages/${item.id}`)}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.82 }]}
                >
                  <View style={styles.avatarCol}>
                    {item.isGroup ? (
                      <View style={styles.groupAvatar}>
                        <Ionicons name="people" size={26} color="rgba(255,255,255,0.5)" />
                      </View>
                    ) : (
                      <TodStoryAvatar userId={item.otherUserId} uri={item.otherAvatarUrl} size={56} />
                    )}
                  </View>

                  <View style={styles.midCol}>
                    <View style={styles.nameTimeRow}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.otherDisplayName}
                        </Text>
                        {item.unread ? <View style={styles.onlineDot} /> : null}
                      </View>
                      <Text style={styles.timeRight}>{timeAgoFr(item.lastMessageAt)}</Text>
                    </View>

                    <Text style={styles.preview} numberOfLines={2}>
                      {preview}
                    </Text>

                    {activity ? (
                      <View style={styles.activityRow}>
                        <Ionicons name="play" size={12} color={activity.color} style={{ marginRight: 6 }} />
                        <Text style={[styles.activityTxt, { color: activity.color }]} numberOfLines={1}>
                          {activity.label}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.rightCol}>
                    {item.unreadCount > 0 ? (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadBadgeTxt}>
                          {item.unreadCount > 9 ? "9+" : String(item.unreadCount)}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ height: 22 }} />
                    )}
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyTitle}>
                  {inboxTab === "requests"
                    ? "Aucune demande"
                    : inboxTab === "groups"
                      ? "Aucun groupe"
                      : "Aucune conversation"}
                </Text>
                <Text style={styles.emptySub}>
                  {inboxTab === "main"
                    ? "Appuie sur l’icône crayon pour écrire à quelqu’un."
                    : inboxTab === "requests"
                      ? "Les messages non lus apparaissent ici."
                      : "Les conversations à plusieurs apparaîtront ici."}
                </Text>
              </View>
            }
          />
      </View>
    </SafeAreaView>
  );
}

const AVATAR = 56;
const RING_PAD = 2;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  container: { flex: 1, backgroundColor: CANVAS },
  centerLoad: { flex: 1, alignItems: "center", justifyContent: "center" },

  header: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 14,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  title: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  composeBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
    paddingVertical: 10,
  },

  tabsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  tabOuter: { flex: 1 },
  tabGradRing: {
    borderRadius: 999,
    padding: RING_PAD,
  },
  tabInnerOn: {
    borderRadius: 999,
    backgroundColor: CANVAS,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabInnerOff: {
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  tabDotsRow: {
    flexDirection: "row",
    gap: 3,
    marginBottom: 3,
    justifyContent: "center",
  },
  tabDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#FF4FDB",
  },
  tabTxtOn: { color: "#fff", fontWeight: "800", fontSize: 13 },
  tabTxtOff: { color: "rgba(255,255,255,0.42)", fontWeight: "800", fontSize: 13 },

  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  sep: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.07)",
    marginLeft: 16 + AVATAR + 12,
  },

  avatarCol: { width: AVATAR, alignItems: "center" },
  avatarRing: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    padding: RING_PAD,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarRingInner: {
    width: AVATAR - RING_PAD * 2,
    height: AVATAR - RING_PAD * 2,
    borderRadius: (AVATAR - RING_PAD * 2) / 2,
    backgroundColor: CANVAS,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  groupAvatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
  },
  groupAvatarInRing: {
    width: AVATAR - RING_PAD * 2,
    height: AVATAR - RING_PAD * 2,
    borderRadius: (AVATAR - RING_PAD * 2) / 2,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },

  midCol: { flex: 1, minWidth: 0 },
  nameTimeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  nameRow: { flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0, gap: 6 },
  name: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
    flexShrink: 1,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FF4FDB",
  },
  timeRight: {
    color: "rgba(255,255,255,0.4)",
    fontWeight: "700",
    fontSize: 12,
    marginTop: 2,
  },
  preview: {
    marginTop: 6,
    color: "rgba(255,255,255,0.48)",
    fontWeight: "600",
    fontSize: 14,
    lineHeight: 19,
  },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
  },
  activityTxt: {
    fontWeight: "800",
    fontSize: 13,
    flex: 1,
  },

  rightCol: {
    alignItems: "flex-end",
    justifyContent: "flex-start",
    paddingTop: 2,
    minWidth: 28,
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeTxt: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 11,
  },

  emptyWrap: { paddingTop: 48, alignItems: "center", paddingHorizontal: 28 },
  emptyTitle: { color: "#fff", fontWeight: "900", fontSize: 17 },
  emptySub: { color: "rgba(255,255,255,0.42)", fontWeight: "600", marginTop: 10, textAlign: "center", lineHeight: 20 },
});
