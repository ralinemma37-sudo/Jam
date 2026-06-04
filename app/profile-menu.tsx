import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { isCreatorAccountType, setCreatorModeEnabled } from "@/src/lib/creatorAccount";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import { useJamTheme } from "@/src/theme/JamThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const CANVAS = "#000000";
const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];
const RING = 2;

type Lang = "fr" | "en";

function LangChip({
  label,
  active,
  onPress,
  disabled,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={styles.langChipOuter}>
      {active ? (
        <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.langGrad}>
          <View style={styles.langInnerOn}>
            <Text style={styles.langTxtOn}>{label}</Text>
          </View>
        </LinearGradient>
      ) : (
        <View style={styles.langInnerOff}>
          <Text style={styles.langTxtOff}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export default function ProfileMenuScreen() {
  const { mode, setMode } = useJamTheme();

  const [isPrivate, setIsPrivate] = useState(false);
  const [isCreator, setIsCreator] = useState(false);
  const [lang, setLang] = useState<Lang>("fr");
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      setLoading(true);

      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Non connecté");

      let row: { is_private?: boolean; language?: string; account_type?: string } | null = null;

      const { data, error } = await supabase
        .from("profiles")
        .select("is_private, language, account_type")
        .eq("id", user.id)
        .single();

      if (error?.message?.includes("account_type")) {
        const fallback = await supabase
          .from("profiles")
          .select("is_private, language")
          .eq("id", user.id)
          .single();
        if (fallback.error) throw new Error(fallback.error.message);
        row = fallback.data;
        setIsCreator(false);
      } else {
        if (error) throw new Error(error.message);
        row = data;
        setIsCreator(isCreatorAccountType(data?.account_type));
      }

      setIsPrivate(!!row?.is_private);
      setLang((row?.language as Lang) || "fr");
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function toggleCreatorMode(next: boolean) {
    try {
      setIsCreator(next);
      await setCreatorModeEnabled(next);
      if (next) {
        Alert.alert(
          "Compte créateur activé",
          "L’onglet Créations est disponible sur ton profil. Tu peux y importer tes morceaux et les associer à tes cartes."
        );
      }
    } catch (e: any) {
      setIsCreator((v) => !v);
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }

  async function togglePrivacy(next: boolean) {
    try {
      setIsPrivate(next);

      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Non connecté");

      const { error } = await supabase.from("profiles").update({ is_private: next }).eq("id", user.id);
      if (error) throw new Error(error.message);
    } catch (e: any) {
      setIsPrivate((v) => !v);
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }

  async function setLanguage(next: Lang) {
    try {
      setLang(next);

      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Non connecté");

      const { error } = await supabase.from("profiles").update({ language: next }).eq("id", user.id);
      if (error) throw new Error(error.message);
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }

  async function logout() {
    try {
      await supabase.auth.signOut({ scope: "global" });
      router.replace("/login");
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Déconnexion impossible");
    }
  }

  async function deleteAccount() {
    Alert.alert("Supprimer le compte", "Cette action est définitive. Continuer ?", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          await supabase.auth.signOut();
          router.replace("/login");
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.75 }]}
            hitSlop={12}
            accessibilityLabel="Retour"
          >
            <Ionicons name="chevron-back" size={28} color="#fff" />
          </Pressable>
          <Text style={styles.title}>Paramètres</Text>
          <View style={styles.backSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.stack, loading && { opacity: 0.6 }]}>
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="person-outline" size={16} color="#FF4FDB" />
                <Text style={styles.cardTitle}>Profil</Text>
              </View>
              <Pressable
                onPress={() => router.push("/username")}
                style={({ pressed }) => [styles.navRow, pressed && { opacity: 0.85 }]}
                disabled={loading}
              >
                <Text style={styles.rowLabel}>Pseudo</Text>
                <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.35)" />
              </Pressable>
              <Pressable
                onPress={() => router.push("/profile-edit")}
                style={({ pressed }) => [styles.navRow, styles.navRowBorder, pressed && { opacity: 0.85 }]}
                disabled={loading}
              >
                <Text style={styles.rowLabel}>Modifier le profil</Text>
                <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.35)" />
              </Pressable>
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="moon-outline" size={16} color="#7D00FF" />
                <Text style={styles.cardTitle}>Apparence</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Mode sombre</Text>
                <Switch
                  value={mode === "dark"}
                  onValueChange={(v) => void setMode(v ? "dark" : "light")}
                  trackColor={{ false: "rgba(255,255,255,0.15)", true: "#0066FF" }}
                  thumbColor="#fff"
                  ios_backgroundColor="rgba(255,255,255,0.15)"
                />
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="sparkles-outline" size={16} color="#C4A7FF" />
                <Text style={styles.cardTitle}>Créateur</Text>
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.rowLabel}>Passer en compte créateur</Text>
                  <Text style={styles.rowHint}>
                    Importe tes morceaux et mets-les en avant sur ton profil et tes cartes.
                  </Text>
                </View>
                <Switch
                  value={isCreator}
                  onValueChange={(v) => void toggleCreatorMode(v)}
                  disabled={loading}
                  trackColor={{ false: "rgba(255,255,255,0.15)", true: "#7D00FF" }}
                  thumbColor="#fff"
                  ios_backgroundColor="rgba(255,255,255,0.15)"
                />
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="lock-closed-outline" size={16} color="#0066FF" />
                <Text style={styles.cardTitle}>Confidentialité</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Compte privé</Text>
                <Switch
                  value={isPrivate}
                  onValueChange={togglePrivacy}
                  trackColor={{ false: "rgba(255,255,255,0.15)", true: "#0066FF" }}
                  thumbColor="#fff"
                  ios_backgroundColor="rgba(255,255,255,0.15)"
                />
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="language-outline" size={16} color="#FFDB4D" />
                <Text style={styles.cardTitle}>Langue</Text>
              </View>
              <View style={styles.langRow}>
                <LangChip
                  label="Français"
                  active={lang === "fr"}
                  onPress={() => void setLanguage("fr")}
                  disabled={loading}
                />
                <LangChip
                  label="English"
                  active={lang === "en"}
                  onPress={() => void setLanguage("en")}
                  disabled={loading}
                />
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="log-out-outline" size={16} color="rgba(255,255,255,0.55)" />
                <Text style={styles.cardTitle}>Session</Text>
              </View>
              <Pressable
                onPress={() => void logout()}
                disabled={loading}
                style={({ pressed }) => [
                  styles.logoutBtn,
                  loading && { opacity: 0.45 },
                  pressed && !loading && { opacity: 0.88 },
                ]}
              >
                <Text style={styles.logoutText}>Se déconnecter</Text>
              </Pressable>
            </View>

            <View style={[styles.card, styles.lastCard]}>
              <Pressable
                onPress={() => void deleteAccount()}
                style={({ pressed }) => [styles.dangerBtn, pressed && { opacity: 0.88 }]}
                disabled={loading}
              >
                <Text style={styles.dangerText}>Supprimer le compte</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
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

  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  stack: { gap: 12 },

  card: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.hairline,
    padding: 16,
  },
  lastCard: { marginBottom: 8 },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  cardTitle: {
    color: JAM.text.secondary,
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowLabel: {
    color: JAM.text.primary,
    fontWeight: "700",
    fontSize: 16,
  },
  rowHint: {
    color: "rgba(255,255,255,0.42)",
    fontWeight: "600",
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },

  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  navRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: JAM.border.hairline,
  },

  langRow: {
    flexDirection: "row",
    gap: 10,
  },
  langChipOuter: { flex: 1 },
  langGrad: {
    borderRadius: 999,
    padding: RING,
  },
  langInnerOn: {
    borderRadius: 999,
    backgroundColor: CANVAS,
    paddingVertical: 11,
    alignItems: "center",
  },
  langInnerOff: {
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.hairline,
    paddingVertical: 11,
    alignItems: "center",
  },
  langTxtOn: { color: "#fff", fontWeight: "800", fontSize: 14 },
  langTxtOff: { color: "rgba(255,255,255,0.42)", fontWeight: "800", fontSize: 14 },

  logoutBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  logoutText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },

  dangerBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,90,106,0.4)",
    backgroundColor: "rgba(255,90,106,0.12)",
  },
  dangerText: {
    color: "#FF5A6A",
    fontWeight: "900",
    fontSize: 15,
  },
});
