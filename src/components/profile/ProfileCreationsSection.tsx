import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { PASTEL_GRADIENT } from "@/src/components/pastel";
import {
  deleteCreatorCreation,
  fetchMyCreations,
  fetchPublishedCreationsForUser,
  type CreatorCreationView,
} from "@/src/lib/creations";
import { JAM } from "@/src/theme/jamTokens";

const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];

type Props = {
  userId: string;
  isSelf: boolean;
  isCreator: boolean;
  immersive?: boolean;
  textColor?: string;
  mutedColor?: string;
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

export function ProfileCreationsSection({
  userId,
  isSelf,
  isCreator,
  immersive = true,
  textColor = "#fff",
  mutedColor = "rgba(255,255,255,0.45)",
}: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<CreatorCreationView[]>([]);

  const load = useCallback(async () => {
    if (!isCreator) {
      setItems([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const rows = isSelf ? await fetchMyCreations() : await fetchPublishedCreationsForUser(userId);
      setItems(rows);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Impossible de charger les créations.";
      setError(msg);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [userId, isSelf, isCreator]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function onDelete(id: string) {
    Alert.alert("Supprimer cette création ?", "Les cartes liées ne l’afficheront plus.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteCreatorCreation(id);
            await load();
          } catch (e: unknown) {
            Alert.alert("Erreur", e instanceof Error ? e.message : "Suppression impossible.");
          }
        },
      },
    ]);
  }

  if (!isCreator) return null;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={textColor} />
        <Text style={[styles.hint, { color: mutedColor }]}>Chargement des créations…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={[styles.error, { color: "#FF5A6A" }]}>{error}</Text>
        <Pressable onPress={() => void load()} style={styles.retryBtn}>
          <Text style={[styles.retryTxt, { color: textColor }]}>Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  const published = items.filter((c) => c.status === "published");
  const drafts = isSelf ? items.filter((c) => c.status === "draft") : [];

  return (
    <View style={styles.wrap}>
      {isSelf ? (
        <Pressable
          onPress={() => router.push("/creation-upload")}
          style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
        >
          <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.addGrad}>
            <View style={[styles.addInner, { backgroundColor: immersive ? "#000" : "#121218" }]}>
              <Ionicons name="add" size={22} color={textColor} />
              <Text style={[styles.addTxt, { color: textColor }]}>Ajouter une création</Text>
            </View>
          </LinearGradient>
        </Pressable>
      ) : null}

      {published.length === 0 && drafts.length === 0 ? (
        <Text style={[styles.empty, { color: mutedColor }]}>
          {isSelf
            ? "Aucune création publiée pour le moment."
            : "Aucune création publiée pour le moment."}
        </Text>
      ) : null}

      {drafts.length > 0 ? (
        <>
          <Text style={[styles.sectionLbl, { color: mutedColor }]}>Brouillons</Text>
          {drafts.map((c) => (
            <CreationRow
              key={c.id}
              item={c}
              textColor={textColor}
              mutedColor={mutedColor}
              isSelf={isSelf}
              onEdit={() => router.push({ pathname: "/creation-upload", params: { id: c.id } })}
              onDelete={() => void onDelete(c.id)}
            />
          ))}
        </>
      ) : null}

      {published.length > 0 ? (
        <>
          {drafts.length > 0 ? (
            <Text style={[styles.sectionLbl, { color: mutedColor, marginTop: 12 }]}>Publiées</Text>
          ) : null}
          {published.map((c) => (
            <CreationRow
              key={c.id}
              item={c}
              textColor={textColor}
              mutedColor={mutedColor}
              isSelf={isSelf}
              onEdit={() => router.push({ pathname: "/creation-upload", params: { id: c.id } })}
              onDelete={isSelf ? () => void onDelete(c.id) : undefined}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

function CreationRow({
  item,
  textColor,
  mutedColor,
  isSelf,
  onEdit,
  onDelete,
}: {
  item: CreatorCreationView;
  textColor: string;
  mutedColor: string;
  isSelf: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const dateLabel = formatDate(item.published_at ?? item.created_at);
  return (
    <View style={styles.row}>
      {item.cover_url ? (
        <Image source={{ uri: item.cover_url }} style={styles.cover} contentFit="cover" />
      ) : (
        <View style={[styles.cover, styles.coverPh]}>
          <Ionicons name="musical-notes" size={22} color="rgba(255,255,255,0.25)" />
        </View>
      )}
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: textColor }]} numberOfLines={1}>
          {item.title}
        </Text>
        {item.description?.trim() ? (
          <Text style={[styles.rowDesc, { color: mutedColor }]} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}
        <View style={styles.rowMeta}>
          {item.status === "draft" ? (
            <Text style={styles.draftPill}>Brouillon</Text>
          ) : null}
          {dateLabel ? <Text style={[styles.dateTxt, { color: mutedColor }]}>{dateLabel}</Text> : null}
        </View>
      </View>
      {isSelf ? (
        <View style={styles.rowActions}>
          <Pressable onPress={onEdit} hitSlop={8} accessibilityLabel="Modifier">
            <Ionicons name="create-outline" size={22} color={mutedColor} />
          </Pressable>
          {onDelete ? (
            <Pressable onPress={onDelete} hitSlop={8} accessibilityLabel="Supprimer">
              <Ionicons name="trash-outline" size={22} color="#FF5A6A" />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  center: { alignItems: "center", paddingVertical: 32, gap: 10 },
  hint: { fontSize: 13, fontWeight: "600" },
  error: { fontSize: 14, fontWeight: "700", textAlign: "center", paddingHorizontal: 16 },
  retryBtn: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 16 },
  retryTxt: { fontWeight: "800", fontSize: 14 },
  empty: { textAlign: "center", marginTop: 20, fontSize: 14, fontWeight: "600", lineHeight: 20 },
  addGrad: { borderRadius: 14, padding: 2 },
  addInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
  },
  addTxt: { fontWeight: "800", fontSize: 15 },
  sectionLbl: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  cover: { width: 52, height: 52, borderRadius: 10 },
  coverPh: {
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontWeight: "800", fontSize: 15 },
  rowDesc: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  draftPill: {
    fontSize: 10,
    fontWeight: "800",
    color: "#FFDB4D",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  dateTxt: { fontSize: 11, fontWeight: "600" },
  rowActions: { flexDirection: "row", gap: 12, alignItems: "center" },
});
