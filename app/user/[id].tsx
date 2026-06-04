import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GradientSpinner } from "@/src/components/GradientSpinner";
import { PlaylistCoverArt } from "@/src/components/PlaylistCoverArt";
import { ProfileCreationsSection } from "@/src/components/profile/ProfileCreationsSection";
import { ProfileTodSection } from "@/src/components/tod/ProfileTodSection";
import { fetchAccountTypeForUser, isCreatorAccountType } from "@/src/lib/creatorAccount";
import { TodStoryAvatar } from "@/src/components/tod/TodStoryAvatar";
import { TrackRowWithPreview } from "@/src/components/TrackRowWithPreview";
import { fetchMyLikedTracksFromPostLikes, type LikedTrackRow } from "@/src/lib/likedTracks";
import {
  fetchMyPlaylists,
  fetchPlaylistHeroCoversForOwner,
  fetchPlaylistItemCountsForOwner,
  fetchPlaylistsForUser,
  type UserPlaylist,
} from "@/src/lib/playlist";
import { createSocialNotification } from "@/src/lib/socialNotifications";
import { fetchSavedPostsForUser, type SavedDbPost } from "@/src/lib/saved";
import { supabase } from "@/src/lib/supabase";
import { COLORS } from "@/src/theme/colors";

const SCREEN_W = Dimensions.get("window").width;
const PAGE_PAD = 16;
const GRID_GAP = 2;
const CELL = (SCREEN_W - PAGE_PAD * 2 - GRID_GAP * 2) / 3;

type ProfileTab = "saved" | "playlist" | "liked" | "creations";

type ProfileLite = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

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

export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = typeof id === "string" ? id : "";

  const [loading, setLoading] = useState(true);
  const [meId, setMeId] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileLite | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);

  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);

  const [savedPosts, setSavedPosts] = useState<SavedDbPost[]>([]);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [playlistCounts, setPlaylistCounts] = useState<Record<string, number>>({});
  const [playlistHeroCovers, setPlaylistHeroCovers] = useState<Record<string, string | null>>({});
  const [likedTracks, setLikedTracks] = useState<LikedTrackRow[]>([]);
  const [tab, setTab] = useState<ProfileTab>("saved");
  const [isCreator, setIsCreator] = useState(false);

  const isMe = useMemo(() => !!(meId && userId && meId === userId), [meId, userId]);

  const load = useCallback(async () => {
    try {
      setLoading(true);

      const { data: auth } = await supabase.auth.getUser();
      const myId = auth.user?.id ?? null;
      setMeId(myId);

      if (!userId) throw new Error("Profil introuvable");

      const { data: p, error: pErr } = await supabase
        .from("profiles")
        .select("id, username, display_name, bio, avatar_url")
        .eq("id", userId)
        .single();

      if (pErr) throw new Error(pErr.message);
      setProfile(p as ProfileLite);
      setAvatarUri(await resolveAvatarUrl((p as ProfileLite)?.avatar_url));
      try {
        const accountType = await fetchAccountTypeForUser(userId);
        setIsCreator(isCreatorAccountType(accountType));
      } catch {
        setIsCreator(false);
      }

      const [{ count: followers }, { count: following }] = await Promise.all([
        supabase
          .from("follows")
          .select("follower_id", { count: "exact", head: true })
          .eq("following_id", userId),
        supabase
          .from("follows")
          .select("following_id", { count: "exact", head: true })
          .eq("follower_id", userId),
      ]);

      setFollowersCount(followers ?? 0);
      setFollowingCount(following ?? 0);

      if (myId && myId !== userId) {
        const { data: rel } = await supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", myId)
          .eq("following_id", userId)
          .maybeSingle();

        setIsFollowing(!!rel);
      } else {
        setIsFollowing(false);
      }

      let saved: SavedDbPost[] = [];
      try {
        saved = await fetchSavedPostsForUser(userId);
      } catch {
        saved = [];
      }
      setSavedPosts(saved);

      let lists: UserPlaylist[] = [];
      try {
        lists = myId === userId ? await fetchMyPlaylists() : await fetchPlaylistsForUser(userId);
      } catch {
        lists = [];
      }
      setPlaylists(lists);
      try {
        const ids = lists.map((l) => l.id);
        const counts = await fetchPlaylistItemCountsForOwner(userId, ids);
        setPlaylistCounts(counts);
        if (ids.length > 0) {
          const heroes = await fetchPlaylistHeroCoversForOwner(userId, ids);
          setPlaylistHeroCovers(heroes);
        } else {
          setPlaylistHeroCovers({});
        }
      } catch {
        setPlaylistCounts({});
        setPlaylistHeroCovers({});
      }

      if (myId === userId) {
        try {
          setLikedTracks(await fetchMyLikedTracksFromPostLikes());
        } catch {
          setLikedTracks([]);
        }
      } else {
        setLikedTracks([]);
        setTab((t) => (t === "liked" ? "saved" : t));
      }
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
      router.back();
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function toggleFollow() {
    try {
      if (!meId || !userId || meId === userId) return;

      if (isFollowing) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("follower_id", meId)
          .eq("following_id", userId);
        if (error) throw new Error(error.message);
        setIsFollowing(false);
        setFollowersCount((x) => Math.max(0, x - 1));
      } else {
        const { error } = await supabase.from("follows").insert({
          follower_id: meId,
          following_id: userId,
        });
        const dup =
          !!error &&
          (String(error.code) === "23505" ||
            String(error.message).toLowerCase().includes("duplicate") ||
            String(error.message).toLowerCase().includes("unique"));
        if (error && !dup) throw new Error(error.message);
        setIsFollowing(true);
        if (!dup) setFollowersCount((x) => x + 1);
        if (!error) {
          void createSocialNotification({
            type: "follow",
            recipientUserId: userId,
            actorUserId: meId,
          });
        }
      }
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Impossible");
    }
  }

  function openPlaylist(pl: UserPlaylist) {
    if (isMe) {
      router.push({ pathname: "/playlist/[id]", params: { id: pl.id } });
    } else {
      router.push({ pathname: "/playlist/[id]", params: { id: pl.id, owner: userId } });
    }
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: COLORS.background }]}>
        <GradientSpinner size={34} />
      </View>
    );
  }

  if (!profile) return null;

  const topHeading =
    (profile.display_name && String(profile.display_name).trim()) ||
    profile.username ||
    "Profil";
  const username = profile.username ? String(profile.username) : "—";
  const bio = (profile.bio ?? "").trim();

  const showLikedTab = isMe;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.iconBtn} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </Pressable>
          <Text style={styles.topTitle} numberOfLines={1}>
            {topHeading}
          </Text>
          <View style={{ width: 44 }} />
        </View>

        <View style={styles.headerRow}>
          {userId ? <TodStoryAvatar userId={userId} uri={avatarUri} size={86} /> : null}
          <View style={styles.statsBlock}>
            <View style={styles.statCell}>
              <Text style={styles.statNum}>{savedPosts.length}</Text>
              <Text style={styles.statLbl}>enregistrés</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statNum}>{followersCount}</Text>
              <Text style={styles.statLbl}>abonnés</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statNum}>{followingCount}</Text>
              <Text style={styles.statLbl}>abonnements</Text>
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: PAGE_PAD }}>
          <Text style={styles.handle}>{username}</Text>
          {bio ? <Text style={styles.bio}>{bio}</Text> : null}

          {!isMe ? (
            <Pressable
              onPress={() => void toggleFollow()}
              style={[styles.followBtn, isFollowing && styles.followBtnActive]}
            >
              <Text style={styles.followText}>{isFollowing ? "Abonné" : "S’abonner"}</Text>
            </Pressable>
          ) : null}
        </View>

        {userId ? <ProfileTodSection userId={userId} isSelf={isMe} /> : null}

        <View style={styles.divider} />

        <View
          style={[
            styles.tabBar,
            { paddingHorizontal: PAGE_PAD },
            !showLikedTab && styles.tabBarTwo,
          ]}
        >
          <Pressable
            onPress={() => setTab("saved")}
            style={styles.tabBtn}
            accessibilityLabel="Posts enregistrés"
          >
            <Ionicons
              name={tab === "saved" ? "grid" : "grid-outline"}
              size={26}
              color={tab === "saved" ? COLORS.text : COLORS.textMuted}
            />
          </Pressable>
          <Pressable
            onPress={() => setTab("playlist")}
            style={styles.tabBtn}
            accessibilityLabel="Playlist"
          >
            <Ionicons
              name={tab === "playlist" ? "musical-notes" : "musical-notes-outline"}
              size={26}
              color={tab === "playlist" ? COLORS.text : COLORS.textMuted}
            />
          </Pressable>
          {isCreator ? (
            <Pressable
              onPress={() => setTab("creations")}
              style={styles.tabBtn}
              accessibilityLabel="Créations"
            >
              <Ionicons
                name={tab === "creations" ? "sparkles" : "sparkles-outline"}
                size={26}
                color={tab === "creations" ? COLORS.text : COLORS.textMuted}
              />
            </Pressable>
          ) : null}
          {showLikedTab ? (
            <Pressable
              onPress={() => setTab("liked")}
              style={styles.tabBtn}
              accessibilityLabel="Titres likés"
            >
              <Ionicons
                name={tab === "liked" ? "heart" : "heart-outline"}
                size={26}
                color={tab === "liked" ? COLORS.text : COLORS.textMuted}
              />
            </Pressable>
          ) : null}
        </View>

        {tab === "saved" ? (
          <View style={[styles.grid, { paddingHorizontal: PAGE_PAD }]}>
            {savedPosts.length === 0 ? (
              <Text style={styles.emptyPosts}>Aucune publication enregistrée.</Text>
            ) : (
              savedPosts.map((it, idx) => (
                <Pressable
                  key={it.id}
                  onPress={() =>
                    router.push({
                      pathname: "/post-viewer",
                      params: { source: "gallery", postId: it.id },
                    })
                  }
                  style={[
                    styles.gridCell,
                    {
                      width: CELL,
                      marginRight: (idx + 1) % 3 === 0 ? 0 : GRID_GAP,
                      marginBottom: GRID_GAP,
                    },
                  ]}
                >
                  {it.image_url ? (
                    <Image source={{ uri: it.image_url }} style={styles.gridImg} />
                  ) : (
                    <View style={[styles.gridImg, styles.gridPlaceholder]}>
                      <Text style={{ color: COLORS.textMuted, fontSize: 11 }}>—</Text>
                    </View>
                  )}
                </Pressable>
              ))
            )}
          </View>
        ) : null}

        {tab === "creations" && isCreator && userId ? (
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 12 }}>
            <ProfileCreationsSection userId={userId} isSelf={isMe} isCreator={isCreator} />
          </View>
        ) : null}

        {tab === "playlist" ? (
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 12 }}>
            {playlists.length === 0 ? (
              <Text style={styles.emptyPosts}>Aucune playlist publique.</Text>
            ) : (
              playlists.map((pl) => {
                const n = playlistCounts[pl.id] ?? 0;
                return (
                  <View key={pl.id} style={styles.plRow}>
                    <Pressable onPress={() => openPlaylist(pl)} style={styles.plRowMain}>
                      <View style={styles.plThumb}>
                        <PlaylistCoverArt
                          coverUrls={[playlistHeroCovers[pl.id]]}
                          size={56}
                          borderRadius={8}
                        />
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
                    <Pressable
                      onPress={() => openPlaylist(pl)}
                      style={styles.plIconBtn}
                      hitSlop={8}
                      accessibilityLabel={`Ouvrir ${pl.name}`}
                    >
                      <Ionicons name="play" size={20} color={COLORS.textMuted} />
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {tab === "liked" && showLikedTab ? (
          <View style={[styles.section, { paddingHorizontal: PAGE_PAD }]}>
            {likedTracks.length === 0 ? (
              <Text style={styles.emptyPosts}>
                Aucun titre enregistré via la note pour l’instant.
              </Text>
            ) : (
              likedTracks.map((t) => (
                <TrackRowWithPreview
                  key={t.track_id}
                  title={t.track_title}
                  artist={t.track_artist}
                  previewUrl={t.track_preview_url}
                />
              ))
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: PAGE_PAD,
    paddingVertical: 8,
  },
  topTitle: { flex: 1, textAlign: "center", fontWeight: "900", fontSize: 17, color: COLORS.text },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: PAGE_PAD,
    paddingTop: 8,
    gap: 28,
  },
  statsBlock: { flex: 1, flexDirection: "row", justifyContent: "space-around" },
  statCell: { alignItems: "center", minWidth: 56 },
  statNum: { color: COLORS.text, fontWeight: "900", fontSize: 18 },
  statLbl: { marginTop: 2, color: COLORS.textMuted, fontWeight: "700", fontSize: 12 },

  handle: { marginTop: 16, color: COLORS.text, fontWeight: "800", fontSize: 15 },
  bio: { marginTop: 10, color: COLORS.text, fontWeight: "600", fontSize: 14, lineHeight: 20 },

  followBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    alignItems: "center",
  },
  followBtnActive: {
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  followText: { color: COLORS.text, fontWeight: "900" },

  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.border,
    marginTop: 20,
    marginHorizontal: PAGE_PAD,
  },
  tabBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    marginTop: 12,
    marginBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
    paddingBottom: 10,
  },
  tabBarTwo: {
    justifyContent: "center",
    gap: 48,
  },
  tabBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },

  section: { marginTop: 12 },
  plRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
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
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  plMid: { flex: 1, minWidth: 0 },
  plName: { color: COLORS.text, fontWeight: "800", fontSize: 16 },
  plSub: { marginTop: 4, color: COLORS.textMuted, fontWeight: "600", fontSize: 13 },
  plIconBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
  },

  grid: { flexDirection: "row", flexWrap: "wrap" },
  gridCell: { aspectRatio: 1, borderRadius: 0, overflow: "hidden", backgroundColor: COLORS.card },
  gridImg: { width: "100%", height: "100%" },
  gridPlaceholder: { alignItems: "center", justifyContent: "center" },
  emptyPosts: {
    width: "100%",
    textAlign: "center",
    color: COLORS.textMuted,
    fontWeight: "700",
    paddingVertical: 24,
  },
});
