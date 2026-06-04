import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const CANVAS = "#000000";

const USERNAME_MIN = 3;
const USERNAME_MAX = 20;
const USERNAME_REGEX = /^[a-z0-9](?:[a-z0-9._]*[a-z0-9])?$/;

function normalizeUsername(input: string) {
  return input.trim().toLowerCase();
}

function validateUsername(v: string) {
  if (!v) return "Ton pseudo ne peut pas être vide.";
  if (v.startsWith("@")) return "Ne mets pas @ (ex: jamlouise).";
  if (v.length < USERNAME_MIN) return `Minimum ${USERNAME_MIN} caractères.`;
  if (v.length > USERNAME_MAX) return `Maximum ${USERNAME_MAX} caractères.`;
  if (!USERNAME_REGEX.test(v)) return "Utilise seulement a-z, 0-9, . et _ (sans espace).";
  if (v.includes("..") || v.includes("__") || v.includes("._") || v.includes("_."))
    return "Évite les doubles séparateurs (ex: '..', '__', '._', '_.').";
  return null;
}

function NeutralCta({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [{ opacity: disabled ? 0.45 : pressed ? 0.88 : 1 }]}
    >
      <View style={styles.ctaNeutral}>
        <Text style={styles.ctaNeutralText}>{label}</Text>
      </View>
    </Pressable>
  );
}

export default function UsernameScreen() {
  const [value, setValue] = useState("");
  const [initialValue, setInitialValue] = useState("");
  const [loading, setLoading] = useState(false);

  const normalized = useMemo(() => normalizeUsername(value), [value]);
  const normalizedInitial = useMemo(() => normalizeUsername(initialValue), [initialValue]);
  const isUnchanged = normalized === normalizedInitial;

  async function load() {
    try {
      const { data } = await supabase.auth.getUser();
      const uid = data?.user?.id;
      if (!uid) {
        Alert.alert("Erreur", "Non connecté");
        router.replace("/login");
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", uid)
        .single();

      if (error) throw error;

      const current = profile?.username ?? "";
      setValue(current);
      setInitialValue(current);
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }

  async function isUsernameTaken(username: string, uid: string) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", username)
      .neq("id", uid)
      .limit(1);

    if (error) throw error;
    return (data?.length ?? 0) > 0;
  }

  async function save() {
    const v = normalizeUsername(value);
    const err = validateUsername(v);
    if (err) {
      Alert.alert("Erreur", err);
      return;
    }

    if (isUnchanged) {
      router.back();
      return;
    }

    setLoading(true);
    try {
      const { data } = await supabase.auth.getUser();
      const uid = data?.user?.id;
      if (!uid) throw new Error("Non connecté");

      const taken = await isUsernameTaken(v, uid);
      if (taken) {
        Alert.alert("Oups", "Ce pseudo est déjà pris.");
        return;
      }

      const { error } = await supabase.from("profiles").update({ username: v }).eq("id", uid);
      if (error) throw error;

      Alert.alert("OK", "Pseudo mis à jour.");
      router.back();
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.75 }]}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={28} color="#fff" />
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>
            Pseudo
          </Text>
          <View style={styles.backSpacer} />
        </View>

        <View style={styles.body}>
          <View style={styles.field}>
            <Text style={styles.label}>Pseudo</Text>
            <TextInput
              value={value}
              onChangeText={setValue}
              placeholder="ex: jamlouise"
              placeholderTextColor={JAM.text.tertiary}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
          </View>

          <Text style={styles.previewLabel}>
            Aperçu : <Text style={styles.previewHandle}>@{normalized || "…"}</Text>
          </Text>

          <NeutralCta
            label={loading ? "Enregistrement…" : isUnchanged ? "Retour" : "Enregistrer"}
            onPress={() => void save()}
            disabled={loading || !normalized}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  container: { flex: 1, backgroundColor: CANVAS },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 14,
    paddingTop: 4,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  backSpacer: { width: 44 },
  title: {
    flex: 1,
    textAlign: "center",
    color: "#fff",
    fontWeight: "900",
    fontSize: 24,
    letterSpacing: -0.5,
  },

  body: { padding: 16, gap: 14 },
  field: { gap: 8 },
  label: { color: JAM.text.primary, fontWeight: "800", fontSize: 14 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 14,
    padding: 14,
    color: JAM.text.primary,
    backgroundColor: "rgba(255,255,255,0.06)",
    fontWeight: "600",
    fontSize: 16,
  },
  previewLabel: { color: JAM.text.secondary, fontWeight: "600", fontSize: 13 },
  previewHandle: { color: JAM.text.primary, fontWeight: "800" },

  ctaNeutral: {
    marginTop: 8,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  ctaNeutralText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },
});
