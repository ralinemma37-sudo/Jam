import { PASTEL_GRADIENT } from "@/src/components/pastel";
import {
  MEDIA_TYPE_IMAGE,
  MEDIA_TYPE_VIDEO,
  POST_KIND_JAM,
  POST_KIND_TOD,
  type MediaType,
  type PostKind,
} from "@/src/lib/jam/constants";
import { ComposeFeedPreviewModal } from "@/src/components/ComposeFeedPreviewModal";
import type { JamCardLocation, JamMusicCardData } from "@/src/features/jam-cards/types";
import { searchFrenchPlaces } from "@/src/lib/locationSuggest";
import { isCreatorAccountType } from "@/src/lib/creatorAccount";
import {
  fetchMyPublishedCreationsForCardPicker,
  type CreatorCreationView,
} from "@/src/lib/creations";
import { buildJamMusicCardData } from "@/src/lib/jamCardData";
import { getOrCreateProfile } from "@/src/lib/profile";
import { getDailyQuestionForDateKey, getLocalDateKey } from "@/src/lib/jam/todQuestions";
import { sanitizeReturnCameraPath } from "@/src/lib/jam/todNavPaths";
import { createPost, hasMyTodCompletedToday } from "@/src/lib/posts";
import { fetchSpotifyTrackPreviewFromEdge } from "@/src/lib/spotifyTrackPreviewFromEdge";
import {
  peekTrackCoverSelectionBridge,
  peekTrackPreviewSelectionBridge,
} from "@/src/lib/trackPreviewSelectionBridge";
import { normalizeHttpPreviewUrl, runTrackPreviewUrlDevSelfCheckOnce } from "@/src/lib/trackPreviewUrl";
import { refreshMyTodStreakAfterTodPost } from "@/src/lib/todStreak";
import { setSaved } from "@/src/lib/saved";
import { uploadPostImage, uploadPostVideo } from "@/src/lib/storageUpload";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import { RADIUS } from "@/src/theme/colors";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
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

function normalizeRouteParam(v: string | string[] | undefined): string {
  if (v == null) return "";
  return Array.isArray(v) ? String(v[0] ?? "") : String(v);
}

type Audience = "public" | "friends" | "close";
type VisibilityMode = "feed24h" | "savedDirect";

const CANVAS = "#000000";
const CARD = "#121218";
const BORDER_SUB = "rgba(255,255,255,0.08)";
const TEXT_MUTED = "rgba(255,255,255,0.55)";

const DEFAULT_AVATAR =
  "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414";

async function resolveAvatarUrlForCompose(raw: string | null | undefined): Promise<string> {
  try {
    if (!raw) return DEFAULT_AVATAR;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    const { data, error } = await supabase.storage.from("avatars").createSignedUrl(raw, 60 * 60 * 24);
    if (error) return DEFAULT_AVATAR;
    return data?.signedUrl ?? DEFAULT_AVATAR;
  } catch {
    return DEFAULT_AVATAR;
  }
}

export default function ComposePostScreen() {
  const params = useLocalSearchParams<{
    imageUri?: string;
    trackId?: string;
    trackTitle?: string;
    trackArtist?: string;
    trackPreviewUrl?: string;
    trackCoverUrl?: string;
    expiresAt?: string;
    dailyPromptDate?: string;
    dailyPromptIndex?: string;
    publishKind?: string;
    publishMediaType?: string;
    returnPath?: string;
  }>();

  // ⚠️ IMPORTANT : si on reçoit "", on considère que c’est “vide”
  const imageUri = params.imageUri && params.imageUri.trim() !== "" ? params.imageUri : null;
  const trackId = params.trackId && params.trackId.trim() !== "" ? params.trackId : null;

  runTrackPreviewUrlDevSelfCheckOnce();

  const previewFromParams = normalizeHttpPreviewUrl(params.trackPreviewUrl);
  const previewFromBridge = trackId ? peekTrackPreviewSelectionBridge(trackId) : null;

  const [previewRefetched, setPreviewRefetched] = useState<string | null>(null);

  useEffect(() => {
    if (previewFromParams || previewFromBridge) {
      setPreviewRefetched(null);
      return;
    }
    if (!trackId?.trim()) {
      setPreviewRefetched(null);
      return;
    }
    const ac = new AbortController();
    void (async () => {
      const u = await fetchSpotifyTrackPreviewFromEdge(trackId.trim(), ac.signal);
      if (!ac.signal.aborted) setPreviewRefetched(u);
    })();
    return () => ac.abort();
  }, [trackId, params.trackPreviewUrl, previewFromParams, previewFromBridge]);

  const trackPreviewUrl = previewFromParams ?? previewFromBridge ?? previewRefetched ?? null;

  const coverFromParams =
    params.trackCoverUrl && String(params.trackCoverUrl).trim() !== "" ? String(params.trackCoverUrl).trim() : null;
  const trackCoverUrl = coverFromParams ?? (trackId ? peekTrackCoverSelectionBridge(trackId) : null);

  useEffect(() => {
    if (!__DEV__ || !trackId) return;
    console.log("[compose-post][preview]", {
      trackId,
      previewSnippet: trackPreviewUrl ? trackPreviewUrl.slice(0, 88) : null,
      source: previewFromParams ? "route" : previewFromBridge ? "selection_bridge" : previewRefetched ? "spotify_id_refetch" : "none",
    });
  }, [trackId, trackPreviewUrl, previewFromParams, previewFromBridge, previewRefetched]);

  const trackTitle = params.trackTitle ?? null;
  const trackArtist = params.trackArtist ?? null;
  const expiresAt = params.expiresAt ?? null;

  const returnCameraPath = useMemo(
    () => sanitizeReturnCameraPath(typeof params.returnPath === "string" ? params.returnPath : undefined),
    [params.returnPath]
  );

  // ✅ si jamais on arrive ici sans les infos -> redirect direct
  useEffect(() => {
    if (!imageUri) {
      router.replace(returnCameraPath as never);
      return;
    }
    if (!trackId) {
      router.replace({
        pathname: "/select-track",
        params: {
          imageUri,
          dailyPromptDate: params.dailyPromptDate ?? "",
          dailyPromptIndex: params.dailyPromptIndex ?? "",
          publishKind: params.publishKind ?? "",
          publishMediaType: params.publishMediaType ?? "",
          afterTrackPath: returnCameraPath,
        },
      });
      return;
    }
  }, [
    imageUri,
    trackId,
    params.dailyPromptDate,
    params.dailyPromptIndex,
    params.publishKind,
    params.publishMediaType,
    returnCameraPath,
  ]);

  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(false);

  const publishKindParam = useMemo(
    () => normalizeRouteParam(params.publishKind).toLowerCase(),
    [params.publishKind]
  );
  const isComposeTod = publishKindParam === POST_KIND_TOD;

  /** Métadonnées prompt du jour (utilisées à la publication si le post est un TOD). */
  const dailyMeta = useMemo(() => {
    const date = normalizeRouteParam(params.dailyPromptDate).trim();
    const rawIdx = params.dailyPromptIndex;
    const idx = rawIdx != null ? Number(Array.isArray(rawIdx) ? rawIdx[0] : rawIdx) : NaN;
    if (!date || !Number.isFinite(idx)) return null;
    return { date, index: Math.floor(idx) };
  }, [params.dailyPromptDate, params.dailyPromptIndex]);

  const dailyQuestionLine = useMemo(() => {
    if (!dailyMeta) return null;
    return getDailyQuestionForDateKey(dailyMeta.date).text;
  }, [dailyMeta]);

  const [audience, setAudience] = useState<Audience>("public");

  const [visibilityMode, setVisibilityMode] = useState<VisibilityMode>("feed24h");
  const [allowComments, setAllowComments] = useState(true);

  const [todDoneToday, setTodDoneToday] = useState<boolean | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewAuthor, setPreviewAuthor] = useState<{
    displayName: string;
    handle: string;
    avatarUrl: string;
  } | null>(null);

  const [locationExpanded, setLocationExpanded] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [selectedLocation, setSelectedLocation] = useState<JamCardLocation | null>(null);

  const [isCreator, setIsCreator] = useState(false);
  const [publishedCreations, setPublishedCreations] = useState<CreatorCreationView[]>([]);
  const [selectedCreationId, setSelectedCreationId] = useState<string | null>(null);

  const selectedCreation = useMemo(
    () => publishedCreations.find((c) => c.id === selectedCreationId) ?? null,
    [publishedCreations, selectedCreationId]
  );

  const effectiveTrackTitle = selectedCreation?.title ?? trackTitle ?? "Sans titre";
  const effectiveTrackArtist = selectedCreation
    ? previewAuthor?.displayName ?? trackArtist ?? ""
    : trackArtist ?? "";
  const effectiveTrackPreviewUrl = selectedCreation?.audio_url ?? trackPreviewUrl;
  const effectiveTrackCoverUrl = selectedCreation?.cover_url ?? trackCoverUrl;
  const effectiveTrackId = selectedCreation ? `creation:${selectedCreation.id}` : trackId;

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const tod = await hasMyTodCompletedToday().catch(() => true);
        if (cancelled) return;
        setTodDoneToday(tod);

        try {
          const prof = await getOrCreateProfile();
          if (cancelled) return;
          const handle = (prof.username ?? "utilisateur").replace(/^@/, "");
          const display = prof.display_name?.trim() || `@${handle}`;
          const av = await resolveAvatarUrlForCompose(prof.avatar_url);
          const creator = isCreatorAccountType(prof.account_type);
          if (!cancelled) {
            setIsCreator(creator);
            setPreviewAuthor({
              displayName: display,
              handle,
              avatarUrl: av,
            });
          }
          if (creator && !cancelled) {
            try {
              const list = await fetchMyPublishedCreationsForCardPicker();
              if (!cancelled) setPublishedCreations(list);
            } catch {
              if (!cancelled) setPublishedCreations([]);
            }
          } else if (!cancelled) {
            setPublishedCreations([]);
            setSelectedCreationId(null);
          }
        } catch {
          if (!cancelled) {
            setPreviewAuthor({
              displayName: "Toi",
              handle: "utilisateur",
              avatarUrl: DEFAULT_AVATAR,
            });
            setIsCreator(false);
            setPublishedCreations([]);
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  useFocusEffect(
    useCallback(() => {
      return () => {
        setPreviewOpen(false);
        void previewPlayer.stop();
      };
    }, [])
  );

  /** Titre : slot TOD encore dispo ce jour vs Jam ; avant chargement serveur, on suit l’intention (param). */
  const headerIsTod = todDoneToday === null ? isComposeTod : !todDoneToday;
  const headerQuestionText = headerIsTod
    ? dailyQuestionLine ?? getDailyQuestionForDateKey(getLocalDateKey()).text
    : null;

  const composeMediaType: "image" | "video" =
    String(params.publishMediaType ?? "").toLowerCase() === "video" ? "video" : "image";

  const locationSuggestions = useMemo(() => searchFrenchPlaces(locationQuery, 8), [locationQuery]);

  const previewCardData = useMemo((): JamMusicCardData | null => {
    if (!imageUri || !previewAuthor) return null;
    const cap = caption.trim();
    const loc = selectedLocation ?? undefined;
    const base = buildJamMusicCardData(
      {
        id: "compose-preview",
        image_url: imageUri,
        track_title: effectiveTrackTitle,
        track_artist: effectiveTrackArtist,
        track_cover_url: effectiveTrackCoverUrl,
        caption: cap.length > 0 ? cap : "Ta légende apparaîtra ici.",
        creation_id: selectedCreation?.id ?? null,
      },
      {
        displayName: previewAuthor.displayName,
        handle: previewAuthor.handle,
        avatarUrl: previewAuthor.avatarUrl,
        isCreator,
      }
    );
    return {
      ...base,
      trackMeta: { genre: "R&B", year: new Date().getFullYear() },
      location: loc,
      comments: [
        {
          id: "p1",
          authorDisplay: "Jam",
          body: "Les commentaires de ton entourage apparaîtront ici.",
        },
      ],
    };
  }, [
    imageUri,
    previewAuthor,
    effectiveTrackTitle,
    effectiveTrackArtist,
    effectiveTrackCoverUrl,
    caption,
    selectedLocation,
    selectedCreation,
    isCreator,
  ]);

  const thumbUri =
    effectiveTrackCoverUrl && effectiveTrackCoverUrl.trim() !== ""
      ? effectiveTrackCoverUrl
      : imageUri ?? "";

  async function publish() {
    try {
      // si jamais (sécurité)
      if (!imageUri) return;
      if (!trackId) return;
      if (!expiresAt) return Alert.alert("Erreur", "expiresAt manquant.");

      Keyboard.dismiss();
      setLoading(true);

      const [{ data: sessionData }, completedTodToday] = await Promise.all([
        supabase.auth.getSession(),
        hasMyTodCompletedToday(),
      ]);
      const user = sessionData?.session?.user;
      if (!user) throw new Error("Non connecté");

      const mediaType: MediaType =
        String(params.publishMediaType ?? "").toLowerCase() === "video"
          ? MEDIA_TYPE_VIDEO
          : MEDIA_TYPE_IMAGE;

      /** Flux Jam (`publishKind: jam`) → toujours `jam` en base = même carte qu’en aperçu dans le fil.
       *  Flux TOD → `tod` seulement si la case du jour n’est pas encore remplie. */
      const postKind: PostKind =
        isComposeTod && !completedTodToday ? POST_KIND_TOD : POST_KIND_JAM;
      const dk = getLocalDateKey();
      const dailyForTod =
        postKind === POST_KIND_TOD
          ? dailyMeta ??
            (() => {
              const { index } = getDailyQuestionForDateKey(dk);
              return { date: dk, index };
            })()
          : null;
      if (postKind === POST_KIND_TOD && !dailyForTod) {
        throw new Error("Données TOD manquantes. Reviens à la caméra et réessaie.");
      }

      const dailyQuestionForTag =
        postKind === POST_KIND_TOD && dailyForTod
          ? getDailyQuestionForDateKey(dailyForTod.date).text
          : null;

      const tagDaily =
        postKind === POST_KIND_TOD &&
        dailyForTod &&
        dailyForTod.date === getLocalDateKey() &&
        dailyQuestionForTag != null;

      const storagePath =
        mediaType === MEDIA_TYPE_VIDEO
          ? await uploadPostVideo({ userId: user.id, videoUri: imageUri })
          : await uploadPostImage({ userId: user.id, imageUri });

      const { id: newPostId } = await createPost({
        userId: user.id,
        imagePath: storagePath,
        caption: caption.trim() || null,
        trackId: effectiveTrackId,
        trackTitle: effectiveTrackTitle,
        trackArtist: effectiveTrackArtist,
        trackPreviewUrl: effectiveTrackPreviewUrl,
        trackCoverUrl: effectiveTrackCoverUrl,
        expiresAt,
        postKind,
        mediaType,
        dailyPromptDate: tagDaily ? dailyForTod!.date : null,
        dailyPromptIndex: tagDaily ? dailyForTod!.index : null,
        cardLocationCity: selectedLocation ? selectedLocation.city : null,
        cardLocationRegion: selectedLocation ? selectedLocation.regionLine : null,
        creationId: selectedCreation?.id ?? null,
      });

      router.replace("/(tabs)/home");

      void (async () => {
        try {
          if (visibilityMode === "savedDirect") await setSaved(newPostId, true);
          if (postKind === POST_KIND_TOD) await refreshMyTodStreakAfterTodPost();
        } catch (err) {
          console.warn("[publish] post-navigation side effects:", err);
        }
      })();
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  }

  function goBack() {
    Keyboard.dismiss();
    setTimeout(() => router.back(), 50);
  }

  // Pendant la micro-seconde où ça redirect, on affiche rien (ou loader)
  if (!imageUri || !trackId) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loadingCenter}>
          <ActivityIndicator color={JAM.text.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <Stack.Screen options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 56 : 0}
      >
        <ScrollView
          style={{ flex: 1, backgroundColor: CANVAS }}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 40,
            backgroundColor: CANVAS,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.composeHeader}>
            <Pressable onPress={goBack} style={styles.composeHeaderIcon} accessibilityLabel="Retour">
              <Ionicons name="chevron-back" size={24} color={JAM.text.primary} />
            </Pressable>
            <Text style={styles.composeTitle}>Publier</Text>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                if (previewCardData) setPreviewOpen(true);
              }}
              disabled={!previewCardData}
              hitSlop={12}
              style={({ pressed }) => [{ opacity: !previewCardData ? 0.4 : pressed ? 0.75 : 1 }]}
              accessibilityLabel="Aperçu dans le fil"
            >
              <Text style={styles.apercuPink}>Aperçu</Text>
            </Pressable>
          </View>

          {headerIsTod && headerQuestionText ? (
            <Text style={styles.todSubline} numberOfLines={3}>
              {headerQuestionText}
            </Text>
          ) : null}

          <View style={styles.kindShell}>
            <View style={styles.kindHalf}>
              {!headerIsTod ? (
                <LinearGradient
                  colors={PASTEL_GRADIENT}
                  start={JAM.uiWarmGradientStart}
                  end={JAM.uiWarmGradientEnd}
                  style={styles.kindOutline}
                >
                  <View style={styles.kindInnerOn}>
                    <Text style={styles.kindTextOn}>Jam</Text>
                  </View>
                </LinearGradient>
              ) : (
                <View style={styles.kindInnerOff}>
                  <Text style={styles.kindTextOff}>Jam</Text>
                </View>
              )}
            </View>
            <View style={styles.kindHalf}>
              {headerIsTod ? (
                <LinearGradient
                  colors={PASTEL_GRADIENT}
                  start={JAM.uiWarmGradientStart}
                  end={JAM.uiWarmGradientEnd}
                  style={styles.kindOutline}
                >
                  <View style={styles.kindInnerOn}>
                    <Text style={styles.kindTextOn}>Tod</Text>
                  </View>
                </LinearGradient>
              ) : (
                <View style={styles.kindInnerOff}>
                  <Text style={styles.kindTextOff}>Tod</Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.composeCard}>
            <Image source={{ uri: thumbUri }} style={styles.composeThumb} contentFit="cover" />
            <View style={styles.composeInputCol}>
              <TextInput
                placeholder={headerIsTod ? "Décris ton TOD…" : "Décris ton Jam…"}
                placeholderTextColor={TEXT_MUTED}
                value={caption}
                onChangeText={setCaption}
                style={styles.composeInput}
                multiline
                textAlignVertical="top"
                editable={!loading}
                maxLength={150}
                returnKeyType="done"
                blurOnSubmit
                onSubmitEditing={() => Keyboard.dismiss()}
              />
              <Text style={styles.charCount}>{caption.length}/150</Text>
            </View>
          </View>

          {isCreator && publishedCreations.length > 0 ? (
            <>
              <Text style={styles.sectionHeading}>Ma création (optionnel)</Text>
              <Text style={styles.audienceSub}>
                Associe un morceau original à cette carte pour afficher le badge Créateur.
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 8 }}
                contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
              >
                <Pressable
                  onPress={() => setSelectedCreationId(null)}
                  style={[
                    styles.creationChip,
                    !selectedCreationId && styles.creationChipOn,
                  ]}
                >
                  <Text style={[styles.creationChipTxt, !selectedCreationId && styles.creationChipTxtOn]}>
                    Aucune
                  </Text>
                </Pressable>
                {publishedCreations.map((c) => {
                  const on = selectedCreationId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setSelectedCreationId(c.id)}
                      style={[styles.creationChip, on && styles.creationChipOn]}
                    >
                      <Text style={[styles.creationChipTxt, on && styles.creationChipTxtOn]} numberOfLines={1}>
                        {c.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <Pressable
            style={styles.locRow}
            onPress={() => {
              Keyboard.dismiss();
              setLocationExpanded((e) => !e);
            }}
          >
            <Ionicons name="location-outline" size={20} color={JAM.text.primary} />
            <Text style={styles.locRowText} numberOfLines={1}>
              {selectedLocation ? selectedLocation.city : "Ajouter une localisation"}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={TEXT_MUTED} />
          </Pressable>

          {locationExpanded ? (
            <View style={styles.locationBlock}>
              <Text style={styles.locationHint}>Recherche une ville (optionnel).</Text>
              <TextInput
                placeholder="Ex. Lyon, Paris…"
                placeholderTextColor={TEXT_MUTED}
                value={locationQuery}
                onChangeText={setLocationQuery}
                style={styles.locationSearch}
                editable={!loading}
                autoCorrect={false}
              />
              {selectedLocation ? (
                <View style={styles.selectedLoc}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.selectedLocCity} numberOfLines={1}>
                      {selectedLocation.city}
                    </Text>
                    <Text style={styles.selectedLocReg} numberOfLines={2}>
                      {selectedLocation.regionLine}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setSelectedLocation(null);
                      setLocationQuery("");
                    }}
                    hitSlop={10}
                    accessibilityLabel="Retirer la localisation"
                  >
                    <Text style={styles.selectedLocClear}>✕</Text>
                  </Pressable>
                </View>
              ) : locationSuggestions.length > 0 ? (
                <ScrollView
                  style={styles.suggestScroll}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                >
                  {locationSuggestions.map((s) => (
                    <Pressable
                      key={`${s.city}-${s.regionLine}`}
                      onPress={() => {
                        setSelectedLocation(s);
                        setLocationQuery("");
                        Keyboard.dismiss();
                      }}
                      style={({ pressed }) => [
                        styles.suggestRow,
                        pressed && { backgroundColor: "rgba(255,255,255,0.06)" },
                      ]}
                    >
                      <Text style={styles.suggestCity}>{s.city}</Text>
                      <Text style={styles.suggestReg} numberOfLines={2}>
                        {s.regionLine}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : locationQuery.trim().length >= 2 ? (
                <Text style={styles.noSuggest}>Aucun résultat — affine ta recherche.</Text>
              ) : null}
            </View>
          ) : null}

          <Text style={styles.sectionHeading}>Visibilité</Text>
          <View style={styles.visShell}>
            <Pressable style={styles.visHalf} onPress={() => setVisibilityMode("savedDirect")}>
              {visibilityMode === "savedDirect" ? (
                <LinearGradient
                  colors={PASTEL_GRADIENT}
                  start={JAM.uiWarmGradientStart}
                  end={JAM.uiWarmGradientEnd}
                  style={styles.visOutline}
                >
                  <View style={styles.visInnerOn}>
                    <Text style={styles.visTextOn}>Sur mon profil</Text>
                  </View>
                </LinearGradient>
              ) : (
                <View style={styles.visInnerOff}>
                  <Text style={styles.visTextOff}>Sur mon profil</Text>
                </View>
              )}
            </Pressable>
            <Pressable style={styles.visHalf} onPress={() => setVisibilityMode("feed24h")}>
              {visibilityMode === "feed24h" ? (
                <LinearGradient
                  colors={PASTEL_GRADIENT}
                  start={JAM.uiWarmGradientStart}
                  end={JAM.uiWarmGradientEnd}
                  style={styles.visOutline}
                >
                  <View style={styles.visInnerOn}>
                    <View style={styles.visClockRow}>
                      <Ionicons name="time-outline" size={13} color={JAM.text.primary} />
                      <Text style={styles.visTextOn} numberOfLines={2}>
                        Seulement{"\n"}24h
                      </Text>
                    </View>
                  </View>
                </LinearGradient>
              ) : (
                <View style={styles.visInnerOff}>
                  <View style={styles.visClockRow}>
                    <Ionicons name="time-outline" size={13} color={TEXT_MUTED} />
                    <Text style={styles.visTextOff} numberOfLines={2}>
                      Seulement{"\n"}24h
                    </Text>
                  </View>
                </View>
              )}
            </Pressable>
          </View>

          <View style={styles.commentsRow}>
            <Text style={styles.commentsLabel}>Autoriser les commentaires</Text>
            <Toggle value={allowComments} onToggle={() => setAllowComments((v) => !v)} />
          </View>

          <Text style={styles.sectionHeading}>{headerIsTod ? "Qui peut voir ce TOD?" : "Qui peut voir ce Jam?"}</Text>
          <Text style={styles.audienceSub}>
            {headerIsTod
              ? "Choisis qui peut voir ton TOD dans son univers."
              : "Choisis qui peut voir ton Jam dans son univers."}
          </Text>
          <View style={styles.audienceRow}>
            <AudiencePill
              icon="globe-outline"
              label="Univers"
              selected={audience === "public"}
              onPress={() => setAudience("public")}
            />
            <AudiencePill
              icon="people-outline"
              label="Amis"
              selected={audience === "friends"}
              onPress={() => setAudience("friends")}
            />
            <AudiencePill
              icon="star-outline"
              label="Amis proches"
              selected={audience === "close"}
              onPress={() => setAudience("close")}
            />
          </View>

          <Pressable onPress={publish} disabled={loading} style={styles.publishWrap}>
            <LinearGradient
              colors={PASTEL_GRADIENT}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.publishOutline}
            >
              <View style={[styles.publishInner, loading && { opacity: 0.65 }]}>
                {loading ? (
                  <ActivityIndicator color={JAM.text.primary} />
                ) : (
                  <Text style={styles.publishInnerText}>Publier</Text>
                )}
              </View>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              Alert.alert("Brouillon", "Enregistrement bientôt disponible.");
            }}
            style={styles.draftBtn}
          >
            <Text style={styles.draftBtnText}>Brouillon</Text>
          </Pressable>
        </ScrollView>

        {previewCardData ? (
          <ComposeFeedPreviewModal
            visible={previewOpen}
            onClose={() => setPreviewOpen(false)}
            cardData={previewCardData}
            mediaType={composeMediaType}
            videoUri={composeMediaType === "video" ? imageUri : null}
            trackPreviewUrl={composeMediaType === "image" ? trackPreviewUrl : null}
            viewerAvatarUrl={
              previewAuthor?.avatarUrl ??
              "https://api.dicebear.com/7.x/thumbs/png?seed=jam&backgroundColor=141414"
            }
          />
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AudiencePill({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.audiencePillOuter}>
      {selected ? (
        <LinearGradient colors={PASTEL_GRADIENT} start={JAM.uiWarmGradientStart} end={JAM.uiWarmGradientEnd} style={styles.audiencePillOutline}>
          <View style={styles.audiencePillInner}>
            <Ionicons name={icon} size={18} color={JAM.text.primary} />
            <Text style={styles.audiencePillLabel}>{label}</Text>
          </View>
        </LinearGradient>
      ) : (
        <View style={styles.audiencePillPlain}>
          <Ionicons name={icon} size={18} color={JAM.text.primary} />
          <Text style={styles.audiencePillLabelMuted}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Toggle({ value, onToggle }: { value: boolean; onToggle: () => void }) {
  return (
    <Pressable onPress={onToggle} hitSlop={6}>
      <View style={[toggleStyles.track, value ? toggleStyles.trackOn : toggleStyles.trackOff]}>
        <View style={[toggleStyles.knob, { alignSelf: value ? "flex-end" : "flex-start" }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  loadingCenter: { flex: 1, alignItems: "center", justifyContent: "center" },

  composeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  composeHeaderIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  composeTitle: {
    flex: 1,
    textAlign: "center",
    color: JAM.text.primary,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  apercuPink: {
    color: "#FF4FDB",
    fontWeight: "700",
    fontSize: 15,
    minWidth: 64,
    textAlign: "right",
  },

  todSubline: {
    color: TEXT_MUTED,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: 14,
    paddingHorizontal: 8,
  },

  kindShell: {
    flexDirection: "row",
    alignSelf: "center",
    gap: 8,
    marginBottom: 12,
  },
  kindHalf: { flex: 0 },
  kindOutline: {
    borderRadius: 999,
    padding: 1,
  },
  kindInnerOn: {
    backgroundColor: CARD,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 56,
  },
  kindInnerOff: {
    backgroundColor: CARD,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER_SUB,
    minWidth: 56,
  },
  kindTextOn: {
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 0.2,
  },
  kindTextOff: {
    color: TEXT_MUTED,
    fontWeight: "600",
    fontSize: 11,
    letterSpacing: 0.2,
  },

  composeCard: {
    flexDirection: "row",
    backgroundColor: CARD,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    padding: 14,
    gap: 12,
    minHeight: 140,
    marginBottom: 12,
  },
  composeThumb: {
    width: 88,
    height: 88,
    borderRadius: RADIUS.md,
    backgroundColor: "#1a1a22",
  },
  composeInputCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: "space-between",
  },
  composeInput: {
    flex: 1,
    color: JAM.text.primary,
    fontSize: 16,
    fontWeight: "500",
    lineHeight: 22,
    minHeight: 72,
    paddingTop: 0,
  },
  charCount: {
    alignSelf: "flex-end",
    color: TEXT_MUTED,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 6,
  },

  creationChip: {
    maxWidth: 160,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER_SUB,
  },
  creationChipOn: {
    borderColor: "rgba(196,167,255,0.45)",
    backgroundColor: "rgba(196,167,255,0.14)",
  },
  creationChipTxt: {
    color: TEXT_MUTED,
    fontWeight: "800",
    fontSize: 13,
  },
  creationChipTxtOn: { color: JAM.text.primary },

  locRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  locRowText: {
    flex: 1,
    color: JAM.text.primary,
    fontSize: 15,
    fontWeight: "600",
  },

  locationBlock: { gap: 8, marginBottom: 18 },
  locationHint: { fontSize: 12, fontWeight: "600", lineHeight: 16, color: TEXT_MUTED },
  locationSearch: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    backgroundColor: CARD,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: "600",
    color: JAM.text.primary,
  },
  suggestScroll: { maxHeight: 200 },
  suggestRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    backgroundColor: CARD,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  suggestCity: { fontWeight: "800", fontSize: 15, color: JAM.text.primary },
  suggestReg: { marginTop: 2, fontSize: 12, fontWeight: "600", lineHeight: 16, color: TEXT_MUTED },
  noSuggest: { fontSize: 12, fontWeight: "600", paddingVertical: 4, color: TEXT_MUTED },
  selectedLoc: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    backgroundColor: CARD,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectedLocCity: { fontWeight: "800", fontSize: 15, color: JAM.text.primary },
  selectedLocReg: { marginTop: 2, fontSize: 12, fontWeight: "600", lineHeight: 16, color: TEXT_MUTED },
  selectedLocClear: { fontSize: 16, fontWeight: "700", paddingLeft: 4, color: TEXT_MUTED },

  sectionHeading: {
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 15,
    marginTop: 8,
    marginBottom: 10,
  },

  visShell: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  visHalf: { flex: 1, minWidth: 0 },
  visOutline: {
    borderRadius: RADIUS.md,
    padding: 1,
  },
  visInnerOn: {
    backgroundColor: CARD,
    borderRadius: RADIUS.md - 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
  },
  visInnerOff: {
    backgroundColor: CARD,
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER_SUB,
    minHeight: 52,
  },
  visTextOn: {
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 11,
    textAlign: "center",
    lineHeight: 13,
  },
  visTextOff: {
    color: TEXT_MUTED,
    fontWeight: "600",
    fontSize: 11,
    textAlign: "center",
    lineHeight: 13,
  },
  visClockRow: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },

  commentsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
    paddingVertical: 4,
  },
  commentsLabel: {
    color: JAM.text.primary,
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
    paddingRight: 12,
  },

  audienceSub: {
    color: TEXT_MUTED,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  audienceRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 22,
    justifyContent: "space-between",
  },
  audiencePillOuter: { flex: 1, minWidth: 0 },
  audiencePillOutline: {
    borderRadius: 14,
    padding: 1,
  },
  audiencePillInner: {
    borderRadius: 13,
    backgroundColor: CARD,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 4,
  },
  audiencePillPlain: {
    borderRadius: 14,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER_SUB,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    gap: 4,
  },
  audiencePillLabel: {
    color: JAM.text.secondary,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
  },
  audiencePillLabelMuted: {
    color: TEXT_MUTED,
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
  },

  publishWrap: {
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    marginTop: 4,
  },
  publishOutline: {
    padding: 2,
    borderRadius: RADIUS.lg,
  },
  publishInner: {
    backgroundColor: CANVAS,
    borderRadius: 20,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  publishInnerText: {
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 17,
    letterSpacing: 0.3,
  },

  draftBtn: {
    marginTop: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  draftBtnText: {
    color: "#FF4FDB",
    fontWeight: "700",
    fontSize: 16,
  },
});

const toggleStyles = StyleSheet.create({
  track: {
    width: 52,
    height: 30,
    borderRadius: 999,
    padding: 3,
    justifyContent: "center",
  },
  trackOn: {
    borderWidth: 1.5,
    borderColor: "rgba(251, 113, 133, 0.85)",
    backgroundColor: "rgba(251, 113, 133, 0.14)",
  },
  trackOff: {
    borderWidth: 1,
    borderColor: BORDER_SUB,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  knob: { width: 24, height: 24, borderRadius: 999, backgroundColor: "#0b0b10" },
});

