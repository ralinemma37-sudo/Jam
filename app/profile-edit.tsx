import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getOrCreateProfile } from "@/src/lib/profile";
import { supabase } from "@/src/lib/supabase";
import { COLORS, RADIUS } from "@/src/theme/colors";

// ✅ gradient components
import GradientSpinner from "@/src/components/GradientSpinner";
const DEFAULT_AVATAR =
  "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414";

async function uploadAvatarToStorage(userId: string, imageUri: string): Promise<string> {
  const resp = await fetch(imageUri);
  const ab = await resp.arrayBuffer();
  const bytes = new Uint8Array(ab);

  const path = `${userId}/${Date.now()}.jpg`;

  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, bytes, { contentType: "image/jpeg", upsert: true });

  if (error) throw new Error(error.message);

  return path;
}

export default function ProfileEditScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");

  const [avatarRaw, setAvatarRaw] = useState<string>(DEFAULT_AVATAR);
  const [avatarPreview, setAvatarPreview] = useState<string>(DEFAULT_AVATAR);

  async function resolveAvatarUrl(raw: string | null | undefined) {
    try {
      if (!raw) return DEFAULT_AVATAR;
      if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;

      const { data, error } = await supabase.storage
        .from("avatars")
        .createSignedUrl(raw, 60 * 60 * 24 * 365);

      if (error) return DEFAULT_AVATAR;
      return data?.signedUrl ?? DEFAULT_AVATAR;
    } catch {
      return DEFAULT_AVATAR;
    }
  }

  async function load() {
    try {
      setLoading(true);
      const p = await getOrCreateProfile();

      setDisplayName(p?.display_name ?? "");
      setBio(p?.bio ?? "");

      const raw = p?.avatar_url ?? DEFAULT_AVATAR;
      setAvatarRaw(raw);

      const url = await resolveAvatarUrl(raw);
      setAvatarPreview(url);
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function pickAvatar() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission refusée");

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
    });

    if (!res.canceled) {
      setAvatarPreview(res.assets[0].uri);
      setAvatarRaw(`local:${res.assets[0].uri}`);
    }
  }

  async function save() {
    try {
      setSaving(true);

      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Non connecté");

      let avatarToSave = avatarRaw || DEFAULT_AVATAR;

      if (avatarToSave.startsWith("local:")) {
        const uri = avatarToSave.replace("local:", "");
        const path = await uploadAvatarToStorage(user.id, uri);
        avatarToSave = path;
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: displayName.trim() || null,
          bio: bio.trim() || null,
          avatar_url: avatarToSave || DEFAULT_AVATAR,
        })
        .eq("id", user.id);

      if (error) throw new Error(error.message);

      Alert.alert("OK ✅", "Profil mis à jour");
      router.back();
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
            <Text style={styles.backText}>←</Text>
          </Pressable>

          <Text style={styles.title}>Éditer</Text>
          <View style={{ width: 44 }} />
        </View>

        {loading ? (
          <View style={styles.center}>
            <GradientSpinner size={34} />
          </View>
        ) : (
          <View style={{ padding: 16, gap: 14 }}>
            {/* Avatar */}
            <View style={styles.avatarBox}>
              <Pressable onPress={pickAvatar} style={styles.avatarPress}>
                <Image source={{ uri: avatarPreview || DEFAULT_AVATAR }} style={styles.avatarImg} />
              </Pressable>
              <Text style={styles.avatarHint}>Appuie pour changer</Text>
            </View>

            {/* Display name */}
            <View style={styles.field}>
              <Text style={styles.label}>Nom affiché</Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Ton nom"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />
            </View>

            {/* Bio */}
            <View style={styles.field}>
              <Text style={styles.label}>Bio</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                placeholder="Ta bio"
                placeholderTextColor={COLORS.textMuted}
                style={[styles.input, { height: 110, textAlignVertical: "top" }]}
                multiline
              />
            </View>

            <Pressable
              onPress={() => void save()}
              disabled={saving}
              style={({ pressed }) => [
                styles.saveBtn,
                saving && { opacity: 0.45 },
                pressed && !saving && { opacity: 0.88 },
              ]}
            >
              <Text style={styles.saveBtnText}>{saving ? "Sauvegarde..." : "Sauvegarder"}</Text>
            </Pressable>

            {saving ? (
              <View style={{ alignItems: "center", marginTop: 10 }}>
                <GradientSpinner size={24} />
              </View>
            ) : null}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  topRow: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  backText: { color: COLORS.text, fontWeight: "900", fontSize: 18 },
  title: { color: COLORS.text, fontWeight: "900", fontSize: 16 },

  avatarBox: { alignItems: "center", marginTop: 6 },
  avatarPress: {
    width: 110,
    height: 110,
    borderRadius: 55,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  avatarImg: { width: "100%", height: "100%" },
  avatarHint: { marginTop: 10, color: COLORS.textMuted, fontWeight: "800" },

  saveBtn: {
    marginTop: 6,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  saveBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },

  field: { gap: 8 },
  label: { color: COLORS.text, fontWeight: "900" },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
    color: COLORS.text,
    backgroundColor: COLORS.input,
  },
});
