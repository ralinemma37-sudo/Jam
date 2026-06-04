import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import DraggableFlatList, {
  ScaleDecorator,
  type RenderItemParams,
} from "react-native-draggable-flatlist";
import { SafeAreaView } from "react-native-safe-area-context";

import { GradientSpinner } from "@/src/components/GradientSpinner";
import {
  JamContextMenu,
  measureJamMenuAnchor,
  type JamContextMenuItem,
  type JamMenuAnchor,
} from "@/src/components/JamContextMenu";
import { PersonAvatar } from "@/src/components/PersonAvatar";
import { PlaylistCoverArt } from "@/src/components/PlaylistCoverArt";
import { TrackRowWithPreview } from "@/src/components/TrackRowWithPreview";
import { stopTrackRowGlobalPreview } from "@/src/components/TrackRowWithPreview";
import { openSpotifyTrack } from "@/src/lib/jam/openExternalMusic";
import { previewPlayer } from "@/src/lib/previewPlayer";
import { normalizeHttpPreviewUrl } from "@/src/lib/trackPreviewUrl";
import {
  addToMyPlaylist,
  deleteMyPlaylist,
  fetchMyPlaylistById,
  fetchMyPlaylists,
  fetchPlaylistCoverUrls,
  fetchPlaylistForUserById,
  fetchPlaylistItems,
  fetchPlaylistItemsForUser,
  removeFromMyPlaylist,
  reorderMyPlaylistItems,
  renameMyPlaylist,
  type PlaylistItem,
  type UserPlaylist,
} from "@/src/lib/playlist";
import { supabase } from "@/src/lib/supabase";

const CANVAS = "#000000";

function formatPlaylistDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

function buildPlaylistShareMessage(name: string, items: PlaylistItem[], ownerHandle: string): string {
  const lines = items.slice(0, 8).map((t) => `• ${t.track_title} — ${t.track_artist}`);
  const more = items.length > 8 ? `\n… et ${items.length - 8} autre${items.length - 8 === 1 ? "" : "s"} titre${items.length - 8 === 1 ? "" : "s"}` : "";
  return [
    `🎵 ${name}`,
    `${items.length} titre${items.length === 1 ? "" : "s"} · ${ownerHandle}`,
    "",
    ...lines,
    more,
    "",
    "Sur Jam",
  ]
    .filter(Boolean)
    .join("\n");
}

export default function PlaylistDetailScreen() {
  const raw = useLocalSearchParams<{ id?: string; owner?: string | string[] }>();
  const playlistId = typeof raw.id === "string" ? raw.id : "";
  const ownerRaw = raw.owner;
  const ownerId =
    typeof ownerRaw === "string" && ownerRaw.length > 0
      ? ownerRaw
      : Array.isArray(ownerRaw) && typeof ownerRaw[0] === "string" && ownerRaw[0].length > 0
        ? ownerRaw[0]
        : null;

  const [loading, setLoading] = useState(true);
  const [meId, setMeId] = useState<string | null>(null);
  const [playlist, setPlaylist] = useState<UserPlaylist | null>(null);
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [ownerHandle, setOwnerHandle] = useState<string>("");
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [coverUrls, setCoverUrls] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<JamMenuAnchor | null>(null);
  const menuBtnRef = useRef<View>(null);
  const [trackMenuOpen, setTrackMenuOpen] = useState(false);
  const [trackMenuAnchor, setTrackMenuAnchor] = useState<JamMenuAnchor | null>(null);
  const [trackMenuTarget, setTrackMenuTarget] = useState<PlaylistItem | null>(null);
  const trackMoreRefs = useRef<Record<string, View | null>>({});
  const [addToPlOpen, setAddToPlOpen] = useState(false);
  const [addToPlTarget, setAddToPlTarget] = useState<PlaylistItem | null>(null);
  const [myPlaylists, setMyPlaylists] = useState<UserPlaylist[]>([]);
  const [addToPlLoading, setAddToPlLoading] = useState(false);

  const isOwn = useMemo(() => {
    if (!meId) return false;
    if (!ownerId) return true;
    return ownerId === meId;
  }, [meId, ownerId]);

  const load = useCallback(async () => {
    if (!playlistId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const my = auth.user?.id ?? null;
      setMeId(my);

      let pl: UserPlaylist | null = null;
      if (ownerId) {
        pl = await fetchPlaylistForUserById(ownerId, playlistId);
      } else {
        pl = await fetchMyPlaylistById(playlistId);
      }
      setPlaylist(pl);

      const uidForItems = pl?.user_id ?? ownerId ?? my;
      if (!pl || !uidForItems) {
        setItems([]);
        setOwnerHandle("");
        return;
      }

      const list =
        my && pl.user_id === my
          ? await fetchPlaylistItems(playlistId)
          : await fetchPlaylistItemsForUser(pl.user_id, playlistId);
      setItems(list);

      const covers = await fetchPlaylistCoverUrls(pl.user_id, playlistId);
      setCoverUrls(covers.length > 0 ? covers : list.map((i) => i.track_cover_url).filter(Boolean) as string[]);

      const { data: prof } = await supabase
        .from("profiles")
        .select("username, display_name")
        .eq("id", pl.user_id)
        .maybeSingle();
      const h = (prof as { username?: string; display_name?: string } | null)?.username?.trim();
      setOwnerHandle(h ? `@${h.replace(/^@/, "")}` : "Jam");
    } catch (e: any) {
      Alert.alert("Playlist", e?.message ?? "Chargement impossible");
      setPlaylist(null);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [playlistId, ownerId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        void previewPlayer.stopPlaylistQueue();
      };
    }, [load])
  );

  async function onRemoveItem(itemId: string) {
    if (!isOwn) return;
    try {
      await removeFromMyPlaylist(itemId);
      setItems((prev) => prev.filter((x) => x.id !== itemId));
    } catch (e: any) {
      Alert.alert("Playlist", e?.message ?? "Impossible de retirer le titre.");
    }
  }

  async function onTracksDragEnd(ordered: PlaylistItem[]) {
    if (!playlistId) return;
    const prev = items;
    setItems(ordered);
    try {
      await reorderMyPlaylistItems(playlistId, ordered.map((t) => t.id));
    } catch (e: any) {
      setItems(prev);
      Alert.alert("Ordre", e?.message ?? "Impossible de sauvegarder l'ordre des titres.");
    }
  }

  const renderTrackRow = useCallback(
    ({ item: t, drag, isActive }: RenderItemParams<PlaylistItem>) => (
      <ScaleDecorator>
        <TrackRowWithPreview
          title={t.track_title}
          artist={t.track_artist}
          previewUrl={t.track_preview_url}
          coverUrl={t.track_cover_url}
          onRemove={() => void onRemoveItem(t.id)}
          onLongPress={items.length > 1 ? drag : undefined}
          isDragging={isActive}
          showDragHandle={items.length > 1}
        />
      </ScaleDecorator>
    ),
    [items.length, isOwn]
  );

  function openAddTrack() {
    if (!playlistId) return;
    router.push({
      pathname: "/select-track",
      params: { mode: "playlist", playlistId },
    });
  }

  async function onShuffle() {
    if (items.length === 0) {
      Alert.alert("Playlist", isOwn ? "Ajoute des titres pour lancer la lecture." : "Cette playlist est vide.");
      return;
    }
    const withPreview = items.filter((t) => normalizeHttpPreviewUrl(t.track_preview_url));
    if (withPreview.length === 0) {
      Alert.alert("Lecture aléatoire", "Aucun extrait audio disponible sur ces titres.");
      return;
    }
    await stopTrackRowGlobalPreview();
    const started = await previewPlayer.playShuffledPlaylist(
      items.map((t) => ({ id: t.id, previewUrl: t.track_preview_url }))
    );
    if (!started) {
      Alert.alert("Lecture aléatoire", "Impossible de lancer la lecture.");
    }
  }

  async function sharePlaylistExternal() {
    if (!playlist) return;
    try {
      await Share.share({
        message: buildPlaylistShareMessage(playlist.name, items, ownerHandle),
      });
    } catch {
      /* ignore */
    }
  }

  function sharePlaylistInApp() {
    if (!playlist) return;
    router.push({
      pathname: "/playlist/share",
      params: {
        id: playlist.id,
        owner: playlist.user_id,
        name: playlist.name,
        count: String(items.length),
        ownerHandle,
      },
    });
  }

  function openRenameModal() {
    if (!playlist) return;
    setRenameDraft(playlist.name);
    setRenameOpen(true);
  }

  async function submitRename() {
    if (!playlist) return;
    const name = renameDraft.trim();
    if (!name) return;
    try {
      const updated = await renameMyPlaylist(playlist.id, name);
      setPlaylist(updated);
      setRenameOpen(false);
    } catch (e: any) {
      Alert.alert("Playlist", e?.message ?? "Impossible de renommer.");
    }
  }

  function confirmDelete() {
    if (!playlist) return;
    Alert.alert(
      "Supprimer la playlist",
      `« ${playlist.name} » et tous ses titres seront définitivement supprimés.`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await deleteMyPlaylist(playlist.id);
                router.back();
              } catch (e: any) {
                Alert.alert("Playlist", e?.message ?? "Suppression impossible.");
              }
            })();
          },
        },
      ]
    );
  }

  function openMenu() {
    measureJamMenuAnchor(menuBtnRef, (anchor) => {
      setMenuAnchor(anchor);
      setMenuOpen(true);
    });
  }

  function openTrackMenu(track: PlaylistItem) {
    const node = trackMoreRefs.current[track.id];
    if (!node) return;
    node.measureInWindow((x, y, width, height) => {
      setTrackMenuTarget(track);
      setTrackMenuAnchor({ x, y, width, height });
      setTrackMenuOpen(true);
    });
  }

  async function shareTrackExternal(track: PlaylistItem) {
    try {
      await Share.share({
        message: `🎵 ${track.track_title} — ${track.track_artist}\nSur Jam`,
      });
    } catch {
      /* ignore */
    }
  }

  async function openTrackOnSpotify(track: PlaylistItem) {
    const ok = await openSpotifyTrack(track.track_id);
    if (!ok) {
      Alert.alert("Spotify", "Impossible d’ouvrir ce titre sur Spotify.");
    }
  }

  async function beginAddTrackToMyPlaylist(track: PlaylistItem) {
    if (!meId) {
      Alert.alert("Connexion", "Connecte-toi pour ajouter ce titre à une playlist.");
      return;
    }
    setTrackMenuOpen(false);
    setAddToPlTarget(track);
    setAddToPlLoading(true);
    try {
      const lists = await fetchMyPlaylists();
      setMyPlaylists(lists);
      setAddToPlOpen(true);
    } catch (e: any) {
      Alert.alert("Playlist", e?.message ?? "Impossible de charger tes playlists.");
    } finally {
      setAddToPlLoading(false);
    }
  }

  async function addTrackToPlaylist(pl: UserPlaylist) {
    const track = addToPlTarget;
    if (!track) return;
    try {
      await addToMyPlaylist({
        playlistId: pl.id,
        trackId: track.track_id,
        trackTitle: track.track_title,
        trackArtist: track.track_artist,
        trackPreviewUrl: track.track_preview_url,
        trackCoverUrl: track.track_cover_url,
      });
      setAddToPlOpen(false);
      setAddToPlTarget(null);
      Alert.alert("Playlist", `« ${track.track_title} » ajouté à « ${pl.name} ».`);
    } catch (e: any) {
      Alert.alert("Playlist", e?.message ?? "Impossible d’ajouter ce titre.");
    }
  }

  const trackMenuItems = useMemo((): JamContextMenuItem[] => {
    const track = trackMenuTarget;
    if (!track) return [];
    return [
      {
        id: "share",
        label: "Partager",
        icon: "share-outline",
        onPress: () => void shareTrackExternal(track),
      },
      {
        id: "spotify",
        label: "Écouter sur Spotify",
        icon: "logo-spotify" as keyof typeof Ionicons.glyphMap,
        onPress: () => void openTrackOnSpotify(track),
      },
      {
        id: "add-pl",
        label: "Ajouter à ma playlist",
        icon: "add-circle-outline",
        onPress: () => void beginAddTrackToMyPlaylist(track),
      },
    ];
  }, [trackMenuTarget, meId]);

  const menuItems = useMemo((): JamContextMenuItem[] => {
    if (!playlist) return [];
    if (!isOwn) {
      return [
        {
          id: "share-ext",
          label: "Partager",
          icon: "share-outline",
          onPress: () => void sharePlaylistExternal(),
        },
        {
          id: "share-dm",
          label: "Envoyer en message Jam",
          icon: "paper-plane-outline",
          onPress: sharePlaylistInApp,
        },
      ];
    }
    return [
      { id: "rename", label: "Renommer", icon: "pencil-outline", onPress: openRenameModal },
      {
        id: "share-ext",
        label: "Partager à l'extérieur",
        icon: "share-outline",
        onPress: () => void sharePlaylistExternal(),
      },
      {
        id: "share-dm",
        label: "Envoyer en message Jam",
        icon: "paper-plane-outline",
        onPress: sharePlaylistInApp,
      },
      {
        id: "delete",
        label: "Supprimer",
        icon: "trash-outline",
        destructive: true,
        onPress: confirmDelete,
      },
    ];
  }, [playlist, isOwn, items, ownerHandle]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: CANVAS }]}>
        <GradientSpinner size={34} />
      </View>
    );
  }

  if (!playlist) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: CANVAS }]} edges={["top"]}>
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} style={styles.iconBtn} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </Pressable>
        </View>
        <View style={styles.center}>
          <Text style={styles.muted}>Playlist introuvable.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const countLabel = `${items.length} titre${items.length === 1 ? "" : "s"}`;
  const created = formatPlaylistDate(playlist.created_at);

  const listHeader = (
    <>
      <View style={styles.heroRow}>
        <PlaylistCoverArt coverUrls={coverUrls} size={128} borderRadius={4} />
        <View style={styles.heroTextCol}>
          <Text style={styles.kicker}>PLAYLIST</Text>
          <Text style={styles.plTitle} numberOfLines={3}>
            {playlist.name}
          </Text>
          <Text style={styles.plMeta}>{countLabel}</Text>
          <Text style={styles.plDesc} numberOfLines={3}>
            {items.length > 0
              ? `Inclut notamment « ${items[0].track_title} ».`
              : "Ajoute des titres pour construire ta playlist."}
          </Text>
          <View style={styles.creatorRow}>
            <PersonAvatar uri={null} size={22} />
            <Text style={styles.creatorTxt} numberOfLines={1}>
              {ownerHandle} · {created ? `Créée le ${created}` : ""}
            </Text>
          </View>
        </View>
      </View>

      <Pressable
        onPress={onShuffle}
        style={({ pressed }) => [styles.shuffleBtn, pressed && { opacity: 0.88 }]}
        accessibilityLabel="Lecture aléatoire"
      >
        <Ionicons name="shuffle" size={18} color="rgba(255,255,255,0.88)" />
        <Text style={styles.shuffleTxt}>Lecture aléatoire</Text>
      </Pressable>

      <View style={styles.listHeader}>
        <View style={styles.listHeaderLeft}>
          <Ionicons name="list" size={18} color="rgba(255,255,255,0.45)" />
          <Text style={styles.listHeaderTxt}>Titres</Text>
        </View>
        {isOwn ? (
          <Pressable
            onPress={openAddTrack}
            style={({ pressed }) => [styles.addTrackBtn, pressed && { opacity: 0.88 }]}
            hitSlop={8}
          >
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.addTrackTxt}>Ajouter</Text>
          </Pressable>
        ) : null}
      </View>

      {isOwn && items.length > 1 ? (
        <Text style={styles.reorderHint}>Maintiens appuyé sur un titre pour le déplacer</Text>
      ) : null}
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn} hitSlop={12} accessibilityLabel="Retour">
          <Ionicons name="chevron-back" size={26} color="#fff" />
        </Pressable>
        <View ref={menuBtnRef} collapsable={false}>
          <Pressable style={styles.iconBtn} hitSlop={12} onPress={openMenu} accessibilityLabel="Options playlist">
            <Ionicons name="ellipsis-horizontal" size={22} color="#fff" />
          </Pressable>
        </View>
      </View>

      <JamContextMenu
        visible={menuOpen}
        anchor={menuAnchor}
        title={playlist.name}
        items={menuItems}
        onClose={() => setMenuOpen(false)}
      />

      <JamContextMenu
        visible={trackMenuOpen}
        anchor={trackMenuAnchor}
        title={trackMenuTarget?.track_title}
        items={trackMenuItems}
        onClose={() => {
          setTrackMenuOpen(false);
          setTrackMenuTarget(null);
        }}
      />

      {isOwn ? (
        <DraggableFlatList
          data={items}
          keyExtractor={(t) => t.id}
          renderItem={renderTrackRow}
          onDragBegin={() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)}
          onDragEnd={({ data }) => void onTracksDragEnd(data)}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <Text style={styles.empty}>
              Playlist vide — appuie sur « Ajouter » pour choisir des titres.
            </Text>
          }
          contentContainerStyle={styles.scrollPad}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollPad}>
          {listHeader}
          {items.length === 0 ? (
            <Text style={styles.empty}>Aucun titre public ici.</Text>
          ) : (
            items.map((t) => (
              <TrackRowWithPreview
                key={t.id}
                title={t.track_title}
                artist={t.track_artist}
                previewUrl={t.track_preview_url}
                coverUrl={t.track_cover_url}
                onMenuPress={() => openTrackMenu(t)}
                menuBtnRef={(node) => {
                  trackMoreRefs.current[t.id] = node;
                }}
              />
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={addToPlOpen} transparent animationType="fade" onRequestClose={() => setAddToPlOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setAddToPlOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Ajouter à ma playlist</Text>
            {addToPlTarget ? (
              <Text style={styles.modalSubtitle} numberOfLines={2}>
                {addToPlTarget.track_title} — {addToPlTarget.track_artist}
              </Text>
            ) : null}
            {addToPlLoading ? (
              <View style={styles.modalSpinner}>
                <GradientSpinner size={28} />
              </View>
            ) : myPlaylists.length === 0 ? (
              <Text style={styles.modalEmpty}>Tu n’as pas encore de playlist.</Text>
            ) : (
              <FlatList
                data={myPlaylists}
                keyExtractor={(pl) => pl.id}
                style={styles.pickPlList}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item: pl }) => (
                  <Pressable
                    style={({ pressed }) => [styles.pickPlRow, pressed && { opacity: 0.88 }]}
                    onPress={() => void addTrackToPlaylist(pl)}
                  >
                    <Ionicons name="musical-notes-outline" size={20} color="rgba(255,255,255,0.55)" />
                    <Text style={styles.pickPlName} numberOfLines={1}>
                      {pl.name}
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.28)" />
                  </Pressable>
                )}
              />
            )}
            <Pressable onPress={() => setAddToPlOpen(false)} style={styles.modalBtnGhost}>
              <Text style={styles.modalBtnGhostText}>Annuler</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={renameOpen} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setRenameOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Renommer la playlist</Text>
            <TextInput
              value={renameDraft}
              onChangeText={setRenameDraft}
              placeholder="Nom de la playlist"
              placeholderTextColor="rgba(255,255,255,0.35)"
              style={styles.modalInput}
              autoCapitalize="sentences"
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setRenameOpen(false)} style={styles.modalBtnGhost}>
                <Text style={styles.modalBtnGhostText}>Annuler</Text>
              </Pressable>
              <Pressable onPress={() => void submitRename()} style={styles.modalBtnPrimary}>
                <Text style={styles.modalBtnPrimaryText}>Enregistrer</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  muted: { color: "rgba(255,255,255,0.45)", fontWeight: "600" },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  scrollPad: { paddingHorizontal: 16, paddingBottom: 40 },
  heroRow: { flexDirection: "row", alignItems: "flex-start", gap: 14, marginTop: 8 },
  heroTextCol: { flex: 1, minWidth: 0, paddingTop: 4 },
  kicker: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "rgba(255,255,255,0.45)",
    marginBottom: 6,
  },
  plTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.4,
    lineHeight: 28,
  },
  plMeta: { marginTop: 6, color: "rgba(255,255,255,0.55)", fontWeight: "700", fontSize: 13 },
  plDesc: {
    marginTop: 10,
    color: "rgba(255,255,255,0.42)",
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },
  creatorRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  creatorTxt: { flex: 1, color: "rgba(255,255,255,0.5)", fontSize: 12, fontWeight: "600" },
  shuffleBtn: {
    marginTop: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.1)",
  },
  shuffleTxt: { color: "rgba(255,255,255,0.9)", fontWeight: "700", fontSize: 14 },
  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 28,
    marginBottom: 10,
  },
  listHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  listHeaderTxt: { color: "rgba(255,255,255,0.5)", fontWeight: "800", fontSize: 12, letterSpacing: 0.8 },
  addTrackBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
  },
  addTrackTxt: { color: "#fff", fontWeight: "800", fontSize: 13 },
  reorderHint: {
    color: "rgba(255,255,255,0.38)",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
  },
  empty: {
    color: "rgba(255,255,255,0.38)",
    fontWeight: "600",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    borderRadius: 16,
    padding: 18,
    backgroundColor: "#121218",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  modalTitle: { color: "#fff", fontWeight: "900", fontSize: 17, marginBottom: 12 },
  modalSubtitle: {
    color: "rgba(255,255,255,0.5)",
    fontWeight: "600",
    fontSize: 14,
    marginBottom: 12,
  },
  modalEmpty: {
    color: "rgba(255,255,255,0.45)",
    fontWeight: "600",
    fontSize: 14,
    marginVertical: 16,
  },
  modalSpinner: { alignItems: "center", paddingVertical: 24 },
  pickPlList: { maxHeight: 280 },
  pickPlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  pickPlName: { flex: 1, color: "#fff", fontWeight: "700", fontSize: 15 },
  modalInput: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: 12,
    padding: 12,
    color: "#fff",
    backgroundColor: "rgba(255,255,255,0.06)",
    fontWeight: "700",
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 12,
    marginTop: 16,
  },
  modalBtnGhost: { paddingVertical: 10, paddingHorizontal: 12 },
  modalBtnGhostText: { color: "rgba(255,255,255,0.45)", fontWeight: "800" },
  modalBtnPrimary: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  modalBtnPrimaryText: { color: "#fff", fontWeight: "800" },
});
