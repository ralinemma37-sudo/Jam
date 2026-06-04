import { addComment, DbComment, fetchComments } from "@/src/lib/comments";
import { supabase } from "@/src/lib/supabase";
import { COLORS, RADIUS } from "@/src/theme/colors";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ProfileLite = {
  id: string;
  username: string | null;
  display_name: string | null;
};

export default function CommentsScreen() {
  const insets = useSafeAreaInsets();
  const { postId } = useLocalSearchParams<{ postId: string }>();

  const [items, setItems] = useState<DbComment[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);

  const [profilesById, setProfilesById] = useState<Record<string, ProfileLite>>({});

  const userIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of items as any[]) {
      if (c?.user_id) ids.add(String(c.user_id));
    }
    return Array.from(ids);
  }, [items]);

  async function loadProfiles(ids: string[]) {
    if (!ids.length) return;

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .in("id", ids);

      if (error) {
        console.log("[COMMENTS] profiles error:", error.message);
        return;
      }

      const map: Record<string, ProfileLite> = {};
      (data ?? []).forEach((p: any) => {
        map[String(p.id)] = {
          id: String(p.id),
          username: p.username ?? null,
          display_name: p.display_name ?? null,
        };
      });

      setProfilesById(map);
    } catch (e: any) {
      console.log("[COMMENTS] profiles fetch error:", e?.message ?? e);
    }
  }

  async function load() {
    if (!postId) return;
    try {
      setLoading(true);
      const data = await fetchComments(postId);
      setItems(data);
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function send() {
    if (!postId || !text.trim()) return;
    try {
      await addComment(postId, text);
      setText("");
      await load();
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }

  function goBack() {
    try {
      const canGoBack = (router as any).canGoBack?.();
      if (canGoBack) router.back();
      else router.replace("/"); // fallback
    } catch {
      router.replace("/");
    }
  }

  useEffect(() => {
    load();
  }, [postId]);

  useEffect(() => {
    loadProfiles(userIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userIds.join("|")]);

  return (
    <View style={styles.container}>
      {/* ✅ Header avec SafeArea pour voir le titre */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Pressable onPress={goBack} style={styles.back} hitSlop={10}>
          <Text style={{ color: COLORS.text, fontWeight: "900" }}>←</Text>
        </Pressable>

        <Text style={styles.title}>Commentaires</Text>

        <View style={{ width: 34 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={items as any}
          keyExtractor={(c: any) => c.id}
          contentContainerStyle={{
            padding: 14,
            gap: 10,
            paddingBottom: 18,
          }}
          ListEmptyComponent={
            <Text style={{ color: COLORS.textMuted }}>Aucun commentaire.</Text>
          }
          renderItem={({ item }: any) => {
            const uid = item?.user_id ? String(item.user_id) : null;
            const profile = uid ? profilesById[uid] : undefined;

            // ✅ Ici : display_name EN PRIORITÉ, ensuite username
            const name =
              profile?.display_name ||
              profile?.username ||
              "Utilisateur";

            return (
              <View style={styles.bubble}>
                <Text style={styles.user}>{name}</Text>
                <Text style={styles.content}>{item.content}</Text>
                {/* ✅ pas de date/heure */}
              </View>
            );
          }}
        />
      )}

      {/* ✅ Input avec SafeArea en bas */}
      <View style={[styles.inputRow, { paddingBottom: insets.bottom + 12 }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Écrire un commentaire…"
          placeholderTextColor={COLORS.textMuted}
          style={styles.input}
        />
        <Pressable onPress={send} style={styles.send}>
          <Text style={styles.sendText}>Envoyer</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  header: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  back: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 18, fontWeight: "900", color: COLORS.text },

  bubble: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    borderRadius: RADIUS.md,
  },
  user: { fontWeight: "900", color: COLORS.text },
  content: { marginTop: 4, color: COLORS.text },

  inputRow: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    backgroundColor: COLORS.input,
  },
  send: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },
  sendText: {
    color: COLORS.background,
    fontWeight: "900",
  },
});
