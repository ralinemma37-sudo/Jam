import { GradientSpinner } from "@/src/components/GradientSpinner";
import { PersonAvatar } from "@/src/components/PersonAvatar";
import { buildPlaylistShareDmMessage } from "@/src/lib/playlistShare";
import {
  getOrCreateDmConversation,
  messagingTablesMissingHint,
  searchProfilesForMessaging,
  sendMessage,
  type ProfileSearchRow,
} from "@/src/lib/messaging";
import { supabase } from "@/src/lib/supabase";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const CANVAS = "#000000";

export default function SharePlaylistInAppScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    owner?: string;
    name?: string;
    count?: string;
    ownerHandle?: string;
  }>();

  const playlistId = typeof params.id === "string" ? params.id : "";
  const ownerId = typeof params.owner === "string" ? params.owner : "";
  const playlistName = typeof params.name === "string" ? params.name : "Playlist";
  const trackCount = parseInt(typeof params.count === "string" ? params.count : "0", 10) || 0;
  const ownerHandle = typeof params.ownerHandle === "string" ? params.ownerHandle : "Jam";

  const [q, setQ] = useState("");
  const [meId, setMeId] = useState<string | null>(null);
  const [rows, setRows] = useState<ProfileSearchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      setMeId(auth.user?.id ?? null);
    })();
  }, []);

  const runSearch = useCallback(async () => {
    if (!meId) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await searchProfilesForMessaging(meId, q);
      setRows(list);
    } catch (e: any) {
      const hint = messagingTablesMissingHint(e);
      Alert.alert("Erreur", hint ?? e?.message ?? "Chargement impossible");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [meId, q]);

  useEffect(() => {
    if (!meId) return;
    const t = setTimeout(() => void runSearch(), 200);
    return () => clearTimeout(t);
  }, [meId, q, runSearch]);

  async function sendToUser(otherId: string) {
    if (!meId || !playlistId || !ownerId) return;
    try {
      setSending(otherId);
      const convId = await getOrCreateDmConversation(meId, otherId);
      const body = buildPlaylistShareDmMessage(
        playlistName,
        ownerHandle,
        trackCount,
        playlistId,
        ownerId
      );
      await sendMessage(convId, meId, body);
      router.replace(`/messages/${convId}`);
    } catch (e: any) {
      const hint = messagingTablesMissingHint(e);
      Alert.alert("Erreur", hint ?? e?.message ?? "Envoi impossible");
    } finally {
      setSending(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color="#fff" />
        </Pressable>
        <View style={styles.headerMid}>
          <Text style={styles.title} numberOfLines={1}>
            Envoyer la playlist
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {playlistName}
          </Text>
        </View>
        <View style={{ width: 44 }} />
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color="rgba(255,255,255,0.35)" />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Rechercher un contact…"
          placeholderTextColor="rgba(255,255,255,0.35)"
          style={styles.searchInput}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <GradientSpinner size={32} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.listPad}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>Aucun contact trouvé.</Text>
          }
          renderItem={({ item }) => {
            const label = item.display_name?.trim() || item.username || "Utilisateur";
            const handle = item.username ? `@${item.username.replace(/^@/, "")}` : "";
            const busy = sending === item.id;
            return (
              <Pressable
                onPress={() => void sendToUser(item.id)}
                disabled={!!sending}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.88 }]}
              >
                <PersonAvatar uri={item.avatarDisplayUrl} size={44} />
                <View style={styles.rowMid}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {label}
                  </Text>
                  {handle ? (
                    <Text style={styles.rowHandle} numberOfLines={1}>
                      {handle}
                    </Text>
                  ) : null}
                </View>
                {busy ? (
                  <GradientSpinner size={22} />
                ) : (
                  <Ionicons name="paper-plane-outline" size={22} color="rgba(255,255,255,0.45)" />
                )}
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerMid: { flex: 1, alignItems: "center", minWidth: 0 },
  title: { color: "#fff", fontWeight: "900", fontSize: 16 },
  sub: { marginTop: 2, color: "rgba(255,255,255,0.45)", fontWeight: "600", fontSize: 13 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
  },
  searchInput: { flex: 1, color: "#fff", fontWeight: "600", fontSize: 15 },
  listPad: { paddingHorizontal: 16, paddingBottom: 32 },
  empty: {
    textAlign: "center",
    color: "rgba(255,255,255,0.4)",
    fontWeight: "600",
    marginTop: 32,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  rowMid: { flex: 1, minWidth: 0 },
  rowName: { color: "#fff", fontWeight: "800", fontSize: 15 },
  rowHandle: { marginTop: 2, color: "rgba(255,255,255,0.45)", fontWeight: "600", fontSize: 13 },
});
