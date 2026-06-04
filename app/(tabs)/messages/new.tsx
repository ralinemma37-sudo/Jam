import { GradientSpinner } from "@/src/components/GradientSpinner";
import { PersonAvatar } from "@/src/components/PersonAvatar";
import { JAM_LOGO_PRIMARY } from "@/src/components/pastel";
import {
  getOrCreateDmConversation,
  messagingTablesMissingHint,
  searchProfilesForMessaging,
  type ProfileSearchRow,
} from "@/src/lib/messaging";
import { supabase } from "@/src/lib/supabase";
import { COLORS } from "@/src/theme/colors";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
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

export default function NewConversationScreen() {
  const [q, setQ] = useState("");
  const [meId, setMeId] = useState<string | null>(null);
  const [rows, setRows] = useState<ProfileSearchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);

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
    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      setMeId(auth.user?.id ?? null);
    })();
  }, []);

  useEffect(() => {
    if (!meId) return;
    const t = setTimeout(() => void runSearch(), 200);
    return () => clearTimeout(t);
  }, [meId, q, runSearch]);

  async function openWithUser(otherId: string) {
    if (!meId) return;
    try {
      setOpening(otherId);
      const convId = await getOrCreateDmConversation(meId, otherId);
      router.replace(`/messages/${convId}`);
    } catch (e: any) {
      const hint = messagingTablesMissingHint(e);
      Alert.alert("Erreur", hint ?? e?.message ?? "Impossible d’ouvrir la conversation");
    } finally {
      setOpening(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.back}>←</Text>
          </Pressable>
          <Text style={styles.title}>Nouveau message</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color="rgba(255,255,255,0.55)" style={{ marginRight: 8 }} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Rechercher un utilisateur…"
            placeholderTextColor="rgba(255,255,255,0.45)"
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        {loading ? (
          <View style={styles.center}>
            <GradientSpinner size={28} />
          </View>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(p) => p.id}
            contentContainerStyle={{ paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyText}>Aucun utilisateur trouvé.</Text>
              </View>
            }
            renderItem={({ item }) => {
              const label =
                (item.display_name && item.display_name.trim()) ||
                (item.username ? `@${item.username}` : "Utilisateur");
              const busy = opening === item.id;
              return (
                <Pressable
                  onPress={() => void openWithUser(item.id)}
                  disabled={busy}
                  style={({ pressed }) => [styles.row, pressed && !busy ? { opacity: 0.85 } : null]}
                >
                  <PersonAvatar uri={item.avatarDisplayUrl} size={48} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {label}
                    </Text>
                    {item.username ? (
                      <Text style={styles.sub} numberOfLines={1}>
                        @{item.username}
                      </Text>
                    ) : null}
                  </View>
                  {busy ? (
                    <GradientSpinner size={22} />
                  ) : (
                    <View style={[styles.chatChip, { backgroundColor: JAM_LOGO_PRIMARY }]}>
                      <Text style={styles.chatChipText}>Chat</Text>
                    </View>
                  )}
                </Pressable>
              );
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  back: { color: COLORS.text, fontSize: 18, fontWeight: "900" },
  title: { color: COLORS.text, fontSize: 16, fontWeight: "900" },

  searchWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontWeight: "800",
  },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.06)",
  },
  name: { color: COLORS.text, fontWeight: "900", fontSize: 15 },
  sub: { color: COLORS.textMuted, fontWeight: "700", fontSize: 13, marginTop: 2 },

  chatChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chatChipText: { color: "#FFFFFF", fontWeight: "900", fontSize: 12 },

  empty: { paddingTop: 40, alignItems: "center" },
  emptyText: { color: COLORS.textMuted, fontWeight: "800" },
});
