import { GradientSpinner } from "@/src/components/GradientSpinner";
import { PersonAvatar } from "@/src/components/PersonAvatar";
import { searchProfilesForMessaging, type ProfileSearchRow } from "@/src/lib/messaging";
import { supabase } from "@/src/lib/supabase";
import { useJamTheme } from "@/src/theme/JamThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SearchScreen() {
  const { colors, jam } = useJamTheme();
  const styles = useMemo(() => buildSearchStyles(colors, jam), [colors, jam]);

  const [q, setQ] = useState("");
  const [meId, setMeId] = useState<string | null>(null);
  const [rows, setRows] = useState<ProfileSearchRow[]>([]);
  const [loading, setLoading] = useState(true);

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
    } catch {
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

  const searchIconColor = colors.textMuted;
  const placeholderColor = colors.textMuted;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backWrap}>
          <Text style={styles.back}>←</Text>
        </Pressable>

        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={18} color={searchIconColor} style={{ marginRight: 8 }} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Rechercher"
            placeholderTextColor={placeholderColor}
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {q.length > 0 ? (
            <Pressable onPress={() => setQ("")} hitSlop={10}>
              <Ionicons name="close-circle" size={20} color={searchIconColor} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <GradientSpinner size={30} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24, paddingTop: 8 }}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {q.trim() ? "Aucun résultat." : "Commence à taper pour chercher."}
            </Text>
          }
          renderItem={({ item }) => {
            const label =
              (item.display_name && item.display_name.trim()) ||
              (item.username ? `@${item.username}` : "—");
            return (
              <Pressable
                onPress={() => router.push(`/user/${item.id}`)}
                style={({ pressed }) => [styles.row, pressed ? { opacity: 0.85 } : null]}
              >
                <PersonAvatar uri={item.avatarDisplayUrl} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {label}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

function buildSearchStyles(
  colors: import("@/src/theme/colors").AppColors,
  jam: import("@/src/theme/jamTokens").JamThemeTokens
) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 8,
      paddingVertical: 8,
      gap: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: jam.border.subtle,
    },
    backWrap: { width: 40, justifyContent: "center" },
    back: { color: colors.text, fontSize: 20, fontWeight: "900" },

    searchRow: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      height: 40,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.input,
    },
    input: {
      flex: 1,
      color: colors.text,
      fontWeight: "600",
      fontSize: 16,
    },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    empty: {
      color: colors.textMuted,
      fontWeight: "700",
      paddingHorizontal: 24,
      paddingTop: 28,
      textAlign: "center",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: jam.border.hairline,
    },
    name: { color: colors.text, fontWeight: "900", fontSize: 15 },
  });
}
