import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PASTEL_GRADIENT } from "@/src/components/pastel";
import {
  createCreatorCreation,
  fetchCreationById,
  updateCreatorCreation,
  type CreatorCreationView,
} from "@/src/lib/creations";
import {
  MAX_CREATION_AUDIO_SIZE_MB,
  validateCreationAudioSize,
  validateCreationAudioUri,
  validateCreationTitle,
} from "@/src/lib/creationsValidation";
import { isCreatorAccountType, fetchMyAccountType } from "@/src/lib/creatorAccount";
import { JAM } from "@/src/theme/jamTokens";

const CANVAS = "#000000";
const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];

type UploadPhase = "idle" | "uploading" | "success";

export default function CreationUploadScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = typeof params.id === "string" ? params.id : undefined;

  const [loading, setLoading] = useState(!!editId);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [existing, setExisting] = useState<CreatorCreationView | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const account = await fetchMyAccountType();
      if (!isCreatorAccountType(account)) {
        Alert.alert("Compte créateur requis", "Active le mode créateur dans les paramètres.", [
          { text: "OK", onPress: () => router.back() },
        ]);
        return;
      }
      if (!editId) return;
      setLoading(true);
      const row = await fetchCreationById(editId);
      if (!row) throw new Error("Création introuvable.");
      setExisting(row);
      setTitle(row.title);
      setDescription(row.description ?? "");
      setStatus(row.status);
      setCoverUri(row.cover_url);
    } catch (e: unknown) {
      Alert.alert("Erreur", e instanceof Error ? e.message : "Chargement impossible.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } finally {
      setLoading(false);
    }
  }, [editId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function pickAudio() {
    const res = await DocumentPicker.getDocumentAsync({
      type: ["audio/*"],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    const uri = asset.uri;
    const err = validateCreationAudioUri(uri);
    if (err) {
      Alert.alert("Format non supporté", err);
      return;
    }
    const sizeErr = validateCreationAudioSize(asset.size ?? null);
    if (sizeErr) {
      Alert.alert("Fichier trop volumineux", sizeErr);
      return;
    }
    setAudioUri(uri);
    setAudioName(asset.name ?? "audio");
  }

  async function pickCover() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    setCoverUri(res.assets[0].uri);
  }

  async function save() {
    const titleErr = validateCreationTitle(title);
    if (titleErr) {
      Alert.alert("Titre", titleErr);
      return;
    }
    if (!editId && !audioUri) {
      Alert.alert("Audio", "Sélectionne un fichier audio.");
      return;
    }

    try {
      setPhase("uploading");
      if (editId) {
        await updateCreatorCreation({
          creationId: editId,
          title,
          description,
          status,
          audioUri: audioUri ?? undefined,
          coverUri: coverUri && !coverUri.startsWith("http") ? coverUri : undefined,
        });
      } else {
        await createCreatorCreation({
          title,
          description: description.trim() || null,
          audioUri: audioUri!,
          coverUri,
          status,
        });
      }
      setPhase("success");
      Alert.alert("Enregistré", status === "published" ? "Création publiée." : "Brouillon enregistré.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e: unknown) {
      setPhase("idle");
      Alert.alert("Erreur", e instanceof Error ? e.message : "Échec de l’enregistrement.");
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color="#fff" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={28} color="#fff" />
          </Pressable>
          <Text style={styles.title}>{editId ? "Modifier la création" : "Nouvelle création"}</Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.lbl}>Titre *</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Nom du morceau"
            placeholderTextColor="rgba(255,255,255,0.35)"
            style={styles.input}
          />

          <Text style={styles.lbl}>Description</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Optionnel"
            placeholderTextColor="rgba(255,255,255,0.35)"
            style={[styles.input, styles.inputMulti]}
            multiline
          />

          <Text style={styles.lbl}>Fichier audio *</Text>
          <Text style={styles.hint}>
            MP3, M4A, WAV ou AAC — max {MAX_CREATION_AUDIO_SIZE_MB} Mo par création.
          </Text>
          <Pressable onPress={() => void pickAudio()} style={styles.pickBtn}>
            <Ionicons name="musical-notes-outline" size={22} color="#fff" />
            <Text style={styles.pickTxt} numberOfLines={1}>
              {audioName ?? (existing ? "Remplacer l’audio (optionnel)" : "Choisir un fichier (.mp3, .m4a, .wav…)")}
            </Text>
          </Pressable>

          <Text style={styles.lbl}>Cover (optionnel)</Text>
          <Pressable onPress={() => void pickCover()} style={styles.coverPick}>
            {coverUri ? (
              <Image source={{ uri: coverUri }} style={styles.coverImg} contentFit="cover" />
            ) : (
              <View style={styles.coverPh}>
                <Ionicons name="image-outline" size={28} color="rgba(255,255,255,0.3)" />
              </View>
            )}
          </Pressable>

          <Text style={styles.lbl}>Statut</Text>
          <View style={styles.statusRow}>
            <Pressable
              onPress={() => setStatus("draft")}
              style={[styles.statusChip, status === "draft" && styles.statusChipOn]}
            >
              <Text style={[styles.statusTxt, status === "draft" && styles.statusTxtOn]}>Brouillon</Text>
            </Pressable>
            <Pressable
              onPress={() => setStatus("published")}
              style={[styles.statusChip, status === "published" && styles.statusChipOn]}
            >
              <Text style={[styles.statusTxt, status === "published" && styles.statusTxtOn]}>Publié</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => void save()}
            disabled={phase === "uploading"}
            style={({ pressed }) => [{ opacity: pressed || phase === "uploading" ? 0.85 : 1, marginTop: 24 }]}
          >
            <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.saveGrad}>
              <View style={styles.saveInner}>
                {phase === "uploading" ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveTxt}>{editId ? "Enregistrer" : "Créer"}</Text>
                )}
              </View>
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center", color: "#fff", fontWeight: "900", fontSize: 18 },
  scroll: { padding: 16, paddingBottom: 40 },
  lbl: {
    color: "rgba(255,255,255,0.55)",
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 8,
    marginTop: 16,
  },
  hint: {
    color: "rgba(255,255,255,0.38)",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: -4,
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.hairline,
    color: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: "600",
  },
  inputMulti: { minHeight: 88, textAlignVertical: "top" },
  pickBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 12,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.hairline,
  },
  pickTxt: { flex: 1, color: "#fff", fontWeight: "700", fontSize: 14 },
  coverPick: { alignSelf: "flex-start" },
  coverImg: { width: 100, height: 100, borderRadius: 12 },
  coverPh: {
    width: 100,
    height: 100,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  statusRow: { flexDirection: "row", gap: 10 },
  statusChip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.hairline,
  },
  statusChipOn: { borderColor: "rgba(196,167,255,0.5)", backgroundColor: "rgba(196,167,255,0.12)" },
  statusTxt: { color: "rgba(255,255,255,0.45)", fontWeight: "800", fontSize: 14 },
  statusTxtOn: { color: "#fff" },
  saveGrad: { borderRadius: 14, padding: 2 },
  saveInner: {
    borderRadius: 12,
    backgroundColor: CANVAS,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveTxt: { color: "#fff", fontWeight: "900", fontSize: 16 },
});
