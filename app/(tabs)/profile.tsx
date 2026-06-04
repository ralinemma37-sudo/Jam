import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { PlaylistCoverArt } from "@/src/components/PlaylistCoverArt";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import DraggableFlatList, {
  ScaleDecorator,
  type RenderItemParams,
} from "react-native-draggable-flatlist";
import { SafeAreaView } from "react-native-safe-area-context";

import { PASTEL_GRADIENT } from "@/src/components/pastel";
import {
  JamContextMenu,
  type JamContextMenuItem,
  type JamMenuAnchor,
} from "@/src/components/JamContextMenu";
import { ProfileCreationsSection } from "@/src/components/profile/ProfileCreationsSection";
import { ProfileTodSection } from "@/src/components/tod/ProfileTodSection";
import { isCreatorAccountType } from "@/src/lib/creatorAccount";
import { TodStoryAvatar } from "@/src/components/tod/TodStoryAvatar";
import { TrackRowWithPreview } from "@/src/components/TrackRowWithPreview";
import { fetchMyLikedTracksFromPostLikes, removeMyLikesForTrack, type LikedTrackRow } from "@/src/lib/likedTracks";
import {
  createMyPlaylist,
  deleteMyPlaylist,
  fetchMyPlaylists,
  fetchPlaylistHeroCoversForOwner,
  fetchPlaylistItemCountsMine,
  reorderMyPlaylists,
  renameMyPlaylist,
  type UserPlaylist,
} from "@/src/lib/playlist";
import { getOrCreateProfile } from "@/src/lib/profile";
import { fetchMyVisibleProfileJamPosts, type ProfileGridPost } from "@/src/lib/posts";
import { supabase } from "@/src/lib/supabase";
import { type AppColors } from "@/src/theme/colors";
import { useJamTheme } from "@/src/theme/JamThemeContext";
import { JAM } from "@/src/theme/jamTokens";

const PAGE_PAD = 16;
/** Espacement entre mini-cartes (3 colonnes). */
const GRID_GAP = 8;
/** Mini-cartes un peu plus hautes que larges (type carte portrait). */
const CARD_THUMB_ASPECT = 1.44;
const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];
const CANVAS = "#000000";

type ProfileTab = "saved" | "playlist" | "liked" | "creations";

async function resolveAvatarUrl(raw: string | null | undefined) {
  try {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;

    const { data, error } = await supabase.storage
      .from("avatars")
      .createSignedUrl(raw, 60 * 60 * 24);

    if (error) return null;
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

export default function ProfileScreen() {
  const { colors, mode } = useJamTheme();
  const isLight = mode === "light";
  const styles = useMemo(() => buildProfileStyles(colors, isLight), [colors, isLight]);
  const immersive = mode === "dark";

  const [profile, setProfile] = useState<any>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [profileJamPosts, setProfileJamPosts] = useState<ProfileGridPost[]>([]);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [playlistCounts, setPlaylistCounts] = useState<Record<string, number>>({});
  const [playlistHeroCovers, setPlaylistHeroCovers] = useState<Record<string, string | null>>({});
  const [likedTracks, setLikedTracks] = useState<LikedTrackRow[]>([]);
  const [tab, setTab] = useState<ProfileTab>("saved");

  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);

  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [renamePlaylistOpen, setRenamePlaylistOpen] = useState(false);
  const [renamePlaylistId, setRenamePlaylistId] = useState<string | null>(null);
  const [renamePlaylistName, setRenamePlaylistName] = useState("");
  const [plMenuOpen, setPlMenuOpen] = useState(false);
  const [plMenuAnchor, setPlMenuAnchor] = useState<JamMenuAnchor | null>(null);
  const [plMenuTarget, setPlMenuTarget] = useState<UserPlaylist | null>(null);
  const plMoreRefs = useRef<Record<string, View | null>>({});

  const load = useCallback(async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        router.replace("/login");
        return;
      }

      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) throw new Error("Non connecté");

      const p = await getOrCreateProfile();
      setProfile(p);
      setAvatarUri(await resolveAvatarUrl(p?.avatar_url));

      const [{ count: followers, error: fErr }, { count: following, error: fgErr }] = await Promise.all([
        supabase
          .from("follows")
          .select("follower_id", { count: "exact", head: true })
          .eq("following_id", user.id),
        supabase
          .from("follows")
          .select("following_id", { count: "exact", head: true })
          .eq("follower_id", user.id),
      ]);

      if (fErr) throw new Error(fErr.message);
      if (fgErr) throw new Error(fgErr.message);

      setFollowersCount(followers ?? 0);
      setFollowingCount(following ?? 0);

      try {
        const cards = await fetchMyVisibleProfileJamPosts();
        setProfileJamPosts(cards);
      } catch {
        setProfileJamPosts([]);
      }

      let lists: UserPlaylist[] = [];
      try {
        lists = await fetchMyPlaylists();
      } catch {
        lists = [];
      }
      setPlaylists(lists);
      try {
        const ids = lists.map((l) => l.id);
        const counts = await fetchPlaylistItemCountsMine(ids);
        setPlaylistCounts(counts);
        if (user?.id && ids.length > 0) {
          const heroes = await fetchPlaylistHeroCoversForOwner(user.id, ids);
          setPlaylistHeroCovers(heroes);
        } else {
          setPlaylistHeroCovers({});
        }
      } catch {
        setPlaylistCounts({});
        setPlaylistHeroCovers({});
      }

      try {
        const lt = await fetchMyLikedTracksFromPostLikes();
        setLikedTracks(lt);
      } catch {
        setLikedTracks([]);
      }
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const { width: winW } = useWindowDimensions();
  const thumbMetrics = useMemo(() => {
    const thumbW = (winW - PAGE_PAD * 2 - GRID_GAP * 2) / 3;
    return { thumbW, thumbH: thumbW * CARD_THUMB_ASPECT };
  }, [winW]);

  const displayName =
    (profile?.display_name && String(profile.display_name).trim()) ||
    profile?.username ||
    "Profil";
  const username = profile?.username ? String(profile.username) : "—";
  const bio = (profile?.bio as string | undefined)?.trim() ?? "";
  const isCreator = isCreatorAccountType(profile?.account_type);

  async function removeLikedTrack(trackId: string) {
    try {
      await removeMyLikesForTrack(trackId);
      setLikedTracks((prev) => prev.filter((x) => x.track_id !== trackId));
    } catch (e: any) {
      Alert.alert("Titres likés", e?.message ?? "Impossible de retirer ce titre.");
    }
  }

  async function submitNewPlaylist() {
    const name = newPlaylistName.trim();
    if (!name) return;
    try {
      const pl = await createMyPlaylist(name);
      setPlaylists((prev) => [...prev, pl]);
      setPlaylistCounts((c) => ({ ...c, [pl.id]: 0 }));
      setNewPlaylistName("");
      setPlaylistModalOpen(false);
      router.push({ pathname: "/playlist/[id]", params: { id: pl.id } });
    } catch (e: any) {
      Alert.alert("Playlist", e?.message ?? "Impossible de créer la liste.");
    }
  }

  function openPlaylist(pl: UserPlaylist) {
    router.push({ pathname: "/playlist/[id]", params: { id: pl.id } });
  }

  async function sharePlaylistExternal(pl: UserPlaylist) {
    const n = playlistCounts[pl.id] ?? 0;
    try {
      await Share.share({
        message: `🎵 ${pl.name}\n${n} titre${n === 1 ? "" : "s"} sur Jam`,
      });
    } catch {
      /* ignore */
    }
  }

  function sharePlaylistInApp(pl: UserPlaylist) {
    const handle = username !== "—" ? `@${String(username).replace(/^@/, "")}` : "Jam";
    router.push({
      pathname: "/playlist/share",
      params: {
        id: pl.id,
        owner: pl.user_id,
        name: pl.name,
        count: String(playlistCounts[pl.id] ?? 0),
        ownerHandle: handle,
      },
    });
  }

  function openRenamePlaylist(pl: UserPlaylist) {
    setRenamePlaylistId(pl.id);
    setRenamePlaylistName(pl.name);
    setRenamePlaylistOpen(true);
  }

  async function submitRenamePlaylist() {
    if (!renamePlaylistId) return;
    const name = renamePlaylistName.trim();
    if (!name) return;
    try {
      const updated = await renameMyPlaylist(renamePlaylistId, name);
      setPlaylists((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setRenamePlaylistOpen(false);
      setRenamePlaylistId(null);
      setRenamePlaylistName("");
    } catch (e: any) {
      Alert.alert("Playlist", e?.message ?? "Impossible de renommer.");
    }
  }

  function confirmDeletePlaylist(pl: UserPlaylist) {
    Alert.alert(
      "Supprimer la playlist",
      `« ${pl.name} » sera définitivement supprimée.`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await deleteMyPlaylist(pl.id);
                setPlaylists((prev) => prev.filter((p) => p.id !== pl.id));
                setPlaylistCounts((c) => {
                  const next = { ...c };
                  delete next[pl.id];
                  return next;
                });
              } catch (e: any) {
                Alert.alert("Playlist", e?.message ?? "Suppression impossible.");
              }
            })();
          },
        },
      ]
    );
  }

  async function onPlaylistsDragEnd(ordered: UserPlaylist[]) {
    const prev = playlists;
    setPlaylists(ordered);
    try {
      await reorderMyPlaylists(ordered.map((p) => p.id));
    } catch (e: any) {
      setPlaylists(prev);
      Alert.alert("Ordre", e?.message ?? "Impossible de sauvegarder l'ordre des playlists.");
    }
  }

  const renderPlaylistRow = useCallback(
    ({ item: pl, drag, isActive }: RenderItemParams<UserPlaylist>) => {
      const n = playlistCounts[pl.id] ?? 0;
      const canDrag = playlists.length > 1;
      return (
        <ScaleDecorator>
          <View style={[styles.plRow, isActive && styles.plRowDragging]}>
            <Pressable
              onPress={() => openPlaylist(pl)}
              onLongPress={canDrag ? drag : undefined}
              delayLongPress={180}
              style={styles.plRowMain}
            >
              {canDrag ? (
                <View style={styles.plDragHandle} accessibilityLabel="Réorganiser">
                  <Ionicons name="reorder-three" size={22} color="rgba(255,255,255,0.32)" />
                </View>
              ) : null}
              <View style={styles.plThumb}>
                <PlaylistCoverArt coverUrls={[playlistHeroCovers[pl.id]]} size={56} borderRadius={8} />
              </View>
              <View style={styles.plMid}>
                <Text style={styles.plName} numberOfLines={1}>
                  {pl.name}
                </Text>
                <Text style={styles.plSub}>
                  {n} titre{n === 1 ? "" : "s"}
                </Text>
              </View>
            </Pressable>
            <View style={styles.plActions}>
              <Pressable
                onPress={() => openPlaylist(pl)}
                style={styles.plIconBtn}
                hitSlop={8}
                accessibilityLabel={`Ouvrir ${pl.name}`}
              >
                <Ionicons name="play" size={20} color="rgba(255,255,255,0.7)" />
              </Pressable>
              <View
                ref={(node) => {
                  plMoreRefs.current[pl.id] = node;
                }}
                collapsable={false}
              >
                <Pressable
                  onPress={() => openPlaylistMenu(pl)}
                  style={styles.plIconBtn}
                  hitSlop={8}
                  accessibilityLabel={`Options ${pl.name}`}
                >
                  <Ionicons name="ellipsis-horizontal" size={20} color="rgba(255,255,255,0.45)" />
                </Pressable>
              </View>
            </View>
          </View>
        </ScaleDecorator>
      );
    },
    [playlistCounts, playlistHeroCovers, playlists.length]
  );

  function openPlaylistMenu(pl: UserPlaylist) {
    const node = plMoreRefs.current[pl.id];
    node?.measureInWindow((x, y, width, height) => {
      setPlMenuTarget(pl);
      setPlMenuAnchor({ x, y, width, height });
      setPlMenuOpen(true);
    });
  }

  const playlistMenuItems = useMemo((): JamContextMenuItem[] => {
    const pl = plMenuTarget;
    if (!pl) return [];
    return [
      { id: "rename", label: "Renommer", icon: "pencil-outline", onPress: () => openRenamePlaylist(pl) },
      {
        id: "share-ext",
        label: "Partager à l'extérieur",
        icon: "share-outline",
        onPress: () => void sharePlaylistExternal(pl),
      },
      {
        id: "share-dm",
        label: "Envoyer en message Jam",
        icon: "paper-plane-outline",
        onPress: () => sharePlaylistInApp(pl),
      },
      {
        id: "delete",
        label: "Supprimer",
        icon: "trash-outline",
        destructive: true,
        onPress: () => confirmDeletePlaylist(pl),
      },
    ];
  }, [plMenuTarget, playlistCounts, username]);

  async function shareProfile() {
    try {
      await Share.share({
        message: `Profil @${String(username).replace(/^@/, "")} sur Jam`,
      });
    } catch {
      /* ignore */
    }
  }

  const bg = immersive ? CANVAS : colors.background;
  const likeStat = likedTracks.length;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 36 }}>
        <View style={styles.topBar}>
          <Text style={styles.topLeftTitle}>Profil</Text>
          <View style={styles.topRight}>
            <Pressable onPress={shareProfile} style={styles.iconBtn} hitSlop={12} accessibilityLabel="Partager">
              <Ionicons name="share-outline" size={22} color={immersive ? "#fff" : colors.text} />
            </Pressable>
            <Pressable
              onPress={() => router.push("/profile-menu")}
              style={styles.iconBtn}
              hitSlop={12}
              accessibilityLabel="Menu"
            >
              <Ionicons name="menu-outline" size={26} color={immersive ? "#fff" : colors.text} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.heroBlock, { paddingHorizontal: PAGE_PAD }]}>
          <View style={styles.heroUpper}>
            <View style={styles.avatarTap}>
              {profile?.id ? (
                <TodStoryAvatar userId={profile.id} uri={avatarUri} size={88} isSelf />
              ) : null}
            </View>
            <View style={styles.heroTexts}>
              <Text style={styles.displayName} numberOfLines={2}>
                {displayName}
              </Text>
              <View style={styles.handleRow}>
                <Text style={styles.handle}>@{String(username).replace(/^@/, "")}</Text>
              </View>
              {bio ? (
                <Text style={styles.bio}>{bio}</Text>
              ) : (
                <Text style={styles.bioMuted}>Aucune bio</Text>
              )}
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCell}>
              <Text style={styles.statNum}>{profileJamPosts.length}</Text>
              <Text style={styles.statLbl}>Cartes</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statNum}>{followersCount}</Text>
              <Text style={styles.statLbl}>Abonnés</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statNum}>{followingCount}</Text>
              <Text style={styles.statLbl}>Abonnements</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statNum}>{likeStat}</Text>
              <Text style={styles.statLbl}>J’aime</Text>
            </View>
          </View>

          <View style={styles.ctaRow}>
            <Pressable
              onPress={() => router.push("/profile-edit")}
              style={({ pressed }) => [styles.shareOutlineBtn, styles.editProfileBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={styles.shareOutlineTxt}>Éditer le profil</Text>
            </Pressable>
            <Pressable
              onPress={shareProfile}
              style={({ pressed }) => [styles.shareOutlineBtn, pressed && { opacity: 0.88 }]}
            >
              <Ionicons name="share-outline" size={18} color={immersive ? "#fff" : colors.text} />
              <Text style={styles.shareOutlineTxt}>Partager</Text>
            </Pressable>
            <Pressable
              onPress={shareProfile}
              style={({ pressed }) => [styles.smallSqBtn, pressed && { opacity: 0.88 }]}
              accessibilityLabel="Inviter"
            >
              <Ionicons name="person-add-outline" size={20} color={immersive ? "#fff" : colors.text} />
            </Pressable>
          </View>
        </View>

        {profile?.id ? <ProfileTodSection userId={profile.id} isSelf /> : null}

        <View style={[styles.divider, { marginHorizontal: PAGE_PAD }]} />

        <View style={[styles.tabBar, { paddingHorizontal: PAGE_PAD }]}>
          {(
            [
              { key: "saved" as const, icon: "grid-outline" as const, iconOn: "grid" as const, label: "Cartes" },
              {
                key: "playlist" as const,
                icon: "musical-notes-outline" as const,
                iconOn: "musical-notes" as const,
                label: "Playlists",
              },
              ...(isCreator
                ? [
                    {
                      key: "creations" as const,
                      icon: "sparkles-outline" as const,
                      iconOn: "sparkles" as const,
                      label: "Créations",
                    },
                  ]
                : []),
              { key: "liked" as const, icon: "heart-outline" as const, iconOn: "heart" as const, label: "J’aime" },
            ] as const
          ).map((t) => {
            const on = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={styles.tabCell}
                accessibilityLabel={t.label}
              >
                <Ionicons
                  name={on ? t.iconOn : t.icon}
                  size={24}
                  color={on ? "#fff" : immersive ? "rgba(255,255,255,0.38)" : colors.textMuted}
                />
                {on ? (
                  <LinearGradient
                    colors={BRAND}
                    start={JAM.gradientStart}
                    end={JAM.gradientEnd}
                    style={styles.tabUnderline}
                  />
                ) : (
                  <View style={styles.tabUnderlineSpacer} />
                )}
              </Pressable>
            );
          })}
        </View>

        {tab === "saved" ? (
          <View style={[styles.jamGrid, { paddingHorizontal: PAGE_PAD }]}>
            {profileJamPosts.length === 0 ? (
              <Text style={styles.emptyPosts}>Aucune carte</Text>
            ) : (
              profileJamPosts.map((it) => (
                <Pressable
                  key={it.id}
                  onPress={() =>
                    router.push({
                      pathname: "/profile-cards-feed",
                      params: { startPostId: it.id },
                    })
                  }
                  style={[
                    styles.jamThumbPhotoWrap,
                    { width: thumbMetrics.thumbW, height: thumbMetrics.thumbH },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Voir mes cartes"
                >
                  {it.image_url ? (
                    <Image
                      source={{ uri: it.image_url }}
                      style={styles.jamThumbPhoto}
                      contentFit="cover"
                      transition={120}
                    />
                  ) : (
                    <View style={[styles.jamThumbPhoto, styles.jamThumbPhotoFallback]} />
                  )}
                </Pressable>
              ))
            )}
          </View>
        ) : null}

        {tab === "playlist" ? (
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 8 }}>
            <Pressable onPress={() => setPlaylistModalOpen(true)} style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}>
              <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.newPlGrad}>
                <View style={[styles.newPlInner, { backgroundColor: immersive ? "#000" : colors.card }]}>
                  <Ionicons name="add" size={22} color={immersive ? "#fff" : colors.text} />
                  <Text style={styles.newPlTxt}>Nouvelle playlist</Text>
                </View>
              </LinearGradient>
            </Pressable>

            {playlists.length === 0 ? (
              <Text style={[styles.emptyPosts, { marginTop: 20 }]}>Tu n’as pas encore de playlist.</Text>
            ) : (
              <>
                {playlists.length > 1 ? (
                  <Text style={styles.reorderHint}>Maintiens appuyé pour réorganiser</Text>
                ) : null}
                <DraggableFlatList
                  data={playlists}
                  keyExtractor={(pl) => pl.id}
                  renderItem={renderPlaylistRow}
                  scrollEnabled={false}
                  onDragBegin={() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)}
                  onDragEnd={({ data }) => void onPlaylistsDragEnd(data)}
                />
              </>
            )}
          </View>
        ) : null}

        {tab === "creations" && isCreator && profile?.id ? (
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 8 }}>
            <ProfileCreationsSection
              userId={profile.id}
              isSelf
              isCreator
              immersive={immersive}
              textColor={immersive ? "#fff" : colors.text}
              mutedColor={immersive ? "rgba(255,255,255,0.45)" : colors.textMuted}
            />
          </View>
        ) : null}

        {tab === "liked" ? (
          <View style={[styles.section, { paddingHorizontal: PAGE_PAD }]}>
            {likedTracks.length === 0 ? (
              <Text style={styles.emptyPosts}>
                Aucun titre ici pour l’instant. Like des morceaux depuis le feed.
              </Text>
            ) : (
              likedTracks.map((t) => (
                <TrackRowWithPreview
                  key={t.track_id}
                  title={t.track_title}
                  artist={t.track_artist}
                  previewUrl={t.track_preview_url}
                  onRemove={() => void removeLikedTrack(t.track_id)}
                />
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={playlistModalOpen} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setPlaylistModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Nouvelle playlist</Text>
            <TextInput
              value={newPlaylistName}
              onChangeText={setNewPlaylistName}
              placeholder="ex : Late Nights"
              placeholderTextColor={immersive ? "rgba(255,255,255,0.35)" : colors.textMuted}
              style={styles.modalInput}
              autoCapitalize="sentences"
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setPlaylistModalOpen(false)} style={styles.modalBtnGhost}>
                <Text style={styles.modalBtnGhostText}>Annuler</Text>
              </Pressable>
              <Pressable onPress={() => void submitNewPlaylist()} style={styles.modalBtnPrimary}>
                <Text style={styles.modalBtnPrimaryText}>Créer</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <JamContextMenu
        visible={plMenuOpen}
        anchor={plMenuAnchor}
        title={plMenuTarget?.name}
        items={playlistMenuItems}
        onClose={() => {
          setPlMenuOpen(false);
          setPlMenuTarget(null);
        }}
      />

      <Modal visible={renamePlaylistOpen} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setRenamePlaylistOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Renommer la playlist</Text>
            <TextInput
              value={renamePlaylistName}
              onChangeText={setRenamePlaylistName}
              placeholder="Nom de la playlist"
              placeholderTextColor={immersive ? "rgba(255,255,255,0.35)" : colors.textMuted}
              style={styles.modalInput}
              autoCapitalize="sentences"
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setRenamePlaylistOpen(false)} style={styles.modalBtnGhost}>
                <Text style={styles.modalBtnGhostText}>Annuler</Text>
              </Pressable>
              <Pressable onPress={() => void submitRenamePlaylist()} style={styles.modalBtnPrimary}>
                <Text style={styles.modalBtnPrimaryText}>Enregistrer</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function buildProfileStyles(colors: AppColors, isLight: boolean) {
  const ink = isLight ? colors.text : "#fff";
  const muted = isLight ? colors.textMuted : "rgba(255,255,255,0.48)";
  const hair = isLight ? colors.border : "rgba(255,255,255,0.1)";
  const card = isLight ? colors.card : "#121218";

  return StyleSheet.create({
    safe: { flex: 1 },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },

    topBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: PAGE_PAD,
      paddingVertical: 10,
    },
    topLeftTitle: { fontWeight: "900", fontSize: 24, letterSpacing: -0.4, color: ink },
    topRight: { flexDirection: "row", alignItems: "center" },
    iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },

    heroBlock: { marginTop: 4 },
    heroUpper: { flexDirection: "row", alignItems: "flex-start", gap: 14 },
    avatarTap: { position: "relative" },
    avatarRing: {
      width: 96,
      height: 96,
      borderRadius: 48,
      padding: 3,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarInner: {
      width: 90,
      height: 90,
      borderRadius: 45,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
    },
    heroTexts: { flex: 1, minWidth: 0, paddingTop: 4 },
    displayName: { color: ink, fontWeight: "900", fontSize: 20, letterSpacing: -0.3 },
    handleRow: { flexDirection: "row", alignItems: "center", marginTop: 6 },
    handle: { color: muted, fontWeight: "700", fontSize: 14 },
    bio: { marginTop: 10, color: ink, fontWeight: "500", fontSize: 14, lineHeight: 20 },
    bioMuted: { marginTop: 10, color: muted, fontSize: 13, fontStyle: "italic" },

    statsRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 20,
      paddingHorizontal: 2,
    },
    statCell: { alignItems: "center", flex: 1 },
    statNum: { color: ink, fontWeight: "900", fontSize: 17 },
    statLbl: { marginTop: 4, color: muted, fontWeight: "700", fontSize: 11 },

    ctaRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
    editProfileBtn: { flex: 1, justifyContent: "center" },
    shareOutlineBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: hair,
      backgroundColor: isLight ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.06)",
    },
    shareOutlineTxt: { color: ink, fontWeight: "800", fontSize: 14 },
    smallSqBtn: {
      width: 48,
      height: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: hair,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: isLight ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.06)",
    },

    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: hair,
      marginTop: 22,
    },
    tabBar: {
      flexDirection: "row",
      alignItems: "flex-end",
      justifyContent: "space-around",
      marginTop: 6,
      paddingBottom: 4,
    },
    tabCell: { alignItems: "center", paddingVertical: 10, minWidth: 72 },
    tabUnderline: {
      width: 36,
      height: 3,
      borderRadius: 2,
      marginTop: 8,
    },
    tabUnderlineSpacer: { height: 3, marginTop: 8 },

    jamGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginTop: 10,
      columnGap: GRID_GAP,
      rowGap: GRID_GAP,
    },
    jamThumbPhotoWrap: {
      borderRadius: 14,
      overflow: "hidden",
      backgroundColor: card,
    },
    jamThumbPhoto: { width: "100%", height: "100%" },
    jamThumbPhotoFallback: {
      backgroundColor: isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.08)",
    },
    section: { marginTop: 12 },
    emptyPosts: {
      width: "100%",
      textAlign: "center",
      color: muted,
      fontWeight: "700",
      paddingVertical: 24,
    },

    newPlGrad: { borderRadius: 14, padding: 2, marginBottom: 14 },
    newPlInner: {
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      paddingVertical: 14,
    },
    newPlTxt: { color: ink, fontWeight: "900", fontSize: 15 },

    reorderHint: {
      color: muted,
      fontSize: 12,
      fontWeight: "600",
      marginBottom: 8,
    },
    plRow: {
      flexDirection: "row",
      alignItems: "center",
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: hair,
    },
    plRowDragging: {
      backgroundColor: isLight ? "rgba(0,0,0,0.04)" : "rgba(255,255,255,0.08)",
      borderRadius: 10,
      borderBottomColor: "transparent",
    },
    plDragHandle: {
      width: 24,
      alignItems: "center",
      justifyContent: "center",
    },
    plRowMain: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      gap: 12,
      minWidth: 0,
    },
    plThumb: {
      width: 56,
      height: 56,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    plMid: { flex: 1, minWidth: 0 },
    plName: { color: ink, fontWeight: "800", fontSize: 16 },
    plSub: { marginTop: 4, color: muted, fontWeight: "600", fontSize: 13 },
    plActions: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "stretch",
    },
    plIconBtn: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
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
      backgroundColor: card,
      borderWidth: 1,
      borderColor: hair,
    },
    modalTitle: { color: ink, fontWeight: "900", fontSize: 17, marginBottom: 12 },
    modalInput: {
      borderWidth: 1,
      borderColor: hair,
      borderRadius: 12,
      padding: 12,
      color: ink,
      backgroundColor: isLight ? colors.input : "rgba(255,255,255,0.06)",
      fontWeight: "700",
    },
    modalActions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 12,
      marginTop: 16,
    },
    modalBtnGhost: { paddingVertical: 10, paddingHorizontal: 12 },
    modalBtnGhostText: { color: muted, fontWeight: "800" },
    modalBtnPrimary: {
      paddingVertical: 10,
      paddingHorizontal: 18,
      borderRadius: 999,
      backgroundColor: isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.14)",
    },
    modalBtnPrimaryText: { color: ink, fontWeight: "900" },
  });
}
