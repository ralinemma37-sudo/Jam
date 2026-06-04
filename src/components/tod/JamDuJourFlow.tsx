import { Camera, CameraView } from "expo-camera";
import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";
import type { PermissionResponse } from "expo-modules-core";
import { PermissionStatus } from "expo-modules-core";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ResizeMode, Video } from "expo-av";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { PastelGradient } from "@/src/components/PastelGradient";
import { JAM_LOGO_PRIMARY } from "@/src/components/pastel";
import { ZoomablePostMedia } from "@/src/components/ZoomablePostMedia";
import { MAX_VIDEO_DURATION_SEC, POST_KIND_TOD } from "@/src/lib/jam/constants";
import { TOD_CAPTURE_PATH_JAM_DU_JOUR } from "@/src/lib/jam/todNavPaths";
import { getDailyQuestionForDateKey, getLocalDateKey } from "@/src/lib/jam/todQuestions";
import { fetchSpotifyTrackPreviewFromEdge } from "@/src/lib/spotifyTrackPreviewFromEdge";
import {
  peekTrackCoverSelectionBridge,
  peekTrackPreviewSelectionBridge,
} from "@/src/lib/trackPreviewSelectionBridge";
import { normalizeHttpPreviewUrl, runTrackPreviewUrlDevSelfCheckOnce } from "@/src/lib/trackPreviewUrl";
import { COLORS, JAM } from "@/src/theme/colors";
import { useJamTheme } from "@/src/theme/JamThemeContext";

/** Même cadre que le post dans le feed (`index.tsx` FeedPostItem). */
const FEED_SIDE_PADDING = 10;
const FEED_HEADER_SPACE = 44;
const FEED_CARD_TOP_OFFSET = 16;
const FEED_BOTTOM_SPACE = 2;
const FEED_CARD_RADIUS = 22;

const JAM_LOGO_SHUTTER = require("@/assets/Logo jam.png");

/**
 * Flux plein écran « Jam du jour » : caméra seule, pas de galerie, retour navigation vers cette route.
 */
export default function JamDuJourFlow() {
  const { colors } = useJamTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    trackId?: string;
    trackTitle?: string;
    trackArtist?: string;
    trackPreviewUrl?: string;
    trackCoverUrl?: string;
    imageUri?: string;
    dailyPromptDate?: string;
    dailyPromptIndex?: string;
    publishKind?: string;
    publishMediaType?: string;
  }>();

  const trackId = params.trackId ?? null;
  const trackTitle = params.trackTitle ?? null;
  const trackArtist = params.trackArtist ?? null;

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
    params.trackCoverUrl && String(params.trackCoverUrl).trim().length > 0
      ? String(params.trackCoverUrl).trim()
      : null;
  const trackCoverUrl = coverFromParams ?? (trackId ? peekTrackCoverSelectionBridge(trackId) : null);

  useEffect(() => {
    if (!__DEV__ || !trackId) return;
    console.log("[jam-du-jour][preview]", {
      trackId,
      trackTitle,
      previewSnippet: trackPreviewUrl ? trackPreviewUrl.slice(0, 88) : null,
      source: previewFromParams ? "route" : previewFromBridge ? "selection_bridge" : previewRefetched ? "spotify_id_refetch" : "none",
      hiddenReason: trackPreviewUrl ? null : "no_valid_preview_after_route_bridge_refetch",
    });
  }, [trackId, trackTitle, trackPreviewUrl, previewFromParams, previewFromBridge, previewRefetched]);

  const [cameraPermission, setCameraPermission] = useState<PermissionResponse | null>(null);
  const [cameraPermReady, setCameraPermReady] = useState(false);
  const [cameraPermRequesting, setCameraPermRequesting] = useState(false);

  const [flash, setFlash] = useState<"off" | "on">("off");
  const [cameraFacing, setCameraFacing] = useState<"back" | "front">("front");
  const [loading, setLoading] = useState(false);
  const cameraRef = useRef<InstanceType<typeof CameraView> | null>(null);
  const previewSoundRef = useRef<Audio.Sound | null>(null);
  const [previewSoundPlaying, setPreviewSoundPlaying] = useState(false);
  const [everPlayedPreview, setEverPlayedPreview] = useState(false);
  const [previewPreparing, setPreviewPreparing] = useState(false);

  const [imageUri, setImageUri] = useState<string | null>(params.imageUri ?? null);
  const [mediaKind, setMediaKind] = useState<"image" | "video">(
    params.publishMediaType === "video" ? "video" : "image"
  );

  const [dayTick, setDayTick] = useState(0);
  const [todCaptureMode, setTodCaptureMode] = useState<"photo" | "video">("photo");
  const [isRecording, setIsRecording] = useState(false);
  const recordingActiveRef = useRef(false);
  const videoAwaitingCameraReadyRef = useRef(false);
  const videoReadyWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cameraReadyRef = useRef(false);

  const questionText = useMemo(() => {
    void dayTick;
    return getDailyQuestionForDateKey(getLocalDateKey()).text;
  }, [dayTick]);

  const isReview = !!(imageUri && trackId);

  const expiresAt = useMemo(() => {
    const d = new Date();
    d.setHours(d.getHours() + 24);
    return d.toISOString();
  }, []);

  const swapOutPreviewSound = useCallback(async () => {
    const s = previewSoundRef.current;
    previewSoundRef.current = null;
    if (!s) return;
    try {
      await s.stopAsync();
    } catch {
      /* ignore */
    }
    void s.unloadAsync().catch(() => {});
  }, []);

  const unloadPreviewSound = useCallback(async () => {
    const s = previewSoundRef.current;
    previewSoundRef.current = null;
    if (!s) return;
    try {
      await s.stopAsync();
      await s.unloadAsync();
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!isReview || !trackPreviewUrl) {
      setPreviewPreparing(false);
      void unloadPreviewSound();
      setPreviewSoundPlaying(false);
      setEverPlayedPreview(false);
      return;
    }

    let cancelled = false;

    (async () => {
      setPreviewPreparing(true);
      await swapOutPreviewSound();
      setPreviewSoundPlaying(false);
      setEverPlayedPreview(false);
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
        });
        const { sound } = await Audio.Sound.createAsync(
          { uri: trackPreviewUrl },
          { shouldPlay: true, isLooping: false, progressUpdateIntervalMillis: 200 }
        );
        if (cancelled) {
          await sound.unloadAsync();
          setPreviewPreparing(false);
          return;
        }
        previewSoundRef.current = sound;
        setPreviewSoundPlaying(true);
        let clearedPrepare = false;
        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.isLoaded && !clearedPrepare) {
            clearedPrepare = true;
            setPreviewPreparing(false);
          }
          if (!status.isLoaded) return;
          if (status.isPlaying) setEverPlayedPreview(true);
          if (status.didJustFinish) {
            setPreviewSoundPlaying(false);
          } else {
            setPreviewSoundPlaying(!!status.isPlaying);
          }
        });
      } catch {
        setPreviewPreparing(false);
        /* pas d’extrait / erreur réseau */
      }
    })();

    return () => {
      cancelled = true;
      setPreviewPreparing(false);
      void unloadPreviewSound();
      setPreviewSoundPlaying(false);
    };
  }, [isReview, trackPreviewUrl, swapOutPreviewSound, unloadPreviewSound]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        try {
          const p = await Camera.getCameraPermissionsAsync();
          if (!cancelled) setCameraPermission(p);
        } finally {
          if (!cancelled) setCameraPermReady(true);
        }
      })();

      return () => {
        cancelled = true;
        void unloadPreviewSound();
        setPreviewSoundPlaying(false);
      };
    }, [unloadPreviewSound])
  );

  useFocusEffect(
    useCallback(() => {
      if (isReview) return;
      setDayTick((n) => n + 1);
      setTodCaptureMode("photo");
    }, [isReview])
  );

  useEffect(() => {
    if (todCaptureMode === "photo" && recordingActiveRef.current) {
      if (videoAwaitingCameraReadyRef.current) {
        videoAwaitingCameraReadyRef.current = false;
        if (videoReadyWatchdogRef.current) {
          clearTimeout(videoReadyWatchdogRef.current);
          videoReadyWatchdogRef.current = null;
        }
        recordingActiveRef.current = false;
        setIsRecording(false);
        setLoading(false);
        return;
      }
      try {
        cameraRef.current?.stopRecording();
      } catch {
        /* ignore */
      }
    }
  }, [todCaptureMode]);

  useLayoutEffect(() => {
    cameraReadyRef.current = false;
  }, [cameraFacing, todCaptureMode]);

  async function handleAuthorizeCamera() {
    if (cameraPermRequesting) return;
    setCameraPermRequesting(true);
    try {
      const result = await Camera.requestCameraPermissionsAsync();
      setCameraPermission(result);

      if (result.granted) return;

      if (result.status === PermissionStatus.DENIED && result.canAskAgain === false) {
        Alert.alert(
          "Caméra désactivée",
          "Autorise l’accès à la caméra pour Jam dans les réglages de l’appareil.",
          [
            { text: "Annuler", style: "cancel" },
            { text: "Réglages", onPress: () => void Linking.openSettings() },
          ]
        );
        return;
      }

      if (result.status === PermissionStatus.DENIED) {
        Alert.alert("Accès refusé", "Tu peux réessayer ou ouvrir les réglages.", [
          { text: "OK", style: "cancel" },
          { text: "Réglages", onPress: () => void Linking.openSettings() },
        ]);
      }
    } catch (e: any) {
      Alert.alert("Caméra", e?.message ?? "Impossible de demander l’autorisation.");
    } finally {
      setCameraPermRequesting(false);
    }
  }

  async function togglePreviewPlayback() {
    const s = previewSoundRef.current;
    if (!s || !trackPreviewUrl) return;
    try {
      const st = await s.getStatusAsync();
      if (!st.isLoaded) return;
      if (st.isPlaying) {
        await s.pauseAsync();
        setPreviewSoundPlaying(false);
      } else {
        const atEnd = st.positionMillis != null && st.durationMillis != null && st.positionMillis >= st.durationMillis - 80;
        if (atEnd) {
          await s.setPositionAsync(0);
        }
        await s.playAsync();
        setPreviewSoundPlaying(true);
      }
    } catch {
      /* ignore */
    }
  }

  function openMusic(forcedImageUri?: string, forcedMedia: "image" | "video" = "image") {
    const dk = getLocalDateKey();
    const { index } = getDailyQuestionForDateKey(dk);
    router.push({
      pathname: "/select-track",
      params: {
        imageUri: forcedImageUri ?? imageUri ?? "",
        trackId: trackId ?? "",
        trackTitle: trackTitle ?? "",
        trackArtist: trackArtist ?? "",
        trackPreviewUrl: trackPreviewUrl ?? "",
        trackCoverUrl: trackCoverUrl ?? "",
        dailyPromptDate: dk,
        dailyPromptIndex: String(index),
        publishKind: "tod",
        publishMediaType: forcedMedia === "video" ? "video" : "image",
        afterTrackPath: TOD_CAPTURE_PATH_JAM_DU_JOUR,
      },
    });
  }

  async function takePhoto() {
    try {
      const cam = cameraRef.current;
      if (!cam) return Alert.alert("Caméra", "Caméra pas prête, réessaie.");

      const photo = await cam.takePictureAsync({
        quality: 0.9,
        exif: false,
        mirror: cameraFacing === "front",
      });

      if (photo?.uri) {
        if (!trackId) {
          setMediaKind("image");
          setImageUri(photo.uri);
          router.setParams({
            imageUri: photo.uri,
            ...(() => {
              const dk = getLocalDateKey();
              const { index } = getDailyQuestionForDateKey(dk);
              return {
                dailyPromptDate: dk,
                dailyPromptIndex: String(index),
                publishKind: "tod",
              };
            })(),
            publishMediaType: "image",
          });
          openMusic(photo.uri, "image");
          return;
        }

        requestAnimationFrame(() => {
          setMediaKind("image");
          setImageUri(photo.uri!);
          router.setParams({
            imageUri: photo.uri!,
            ...(() => {
              const dk = getLocalDateKey();
              const { index } = getDailyQuestionForDateKey(dk);
              return {
                dailyPromptDate: dk,
                dailyPromptIndex: String(index),
                publishKind: "tod",
              };
            })(),
            publishMediaType: "image",
          });
        });
      }
    } catch (e: any) {
      Alert.alert("Erreur caméra", e?.message ?? "Erreur");
    }
  }

  async function mainAction() {
    if (loading) return;
    if (todCaptureMode === "video") {
      await handleTodVideoShutter();
      return;
    }
    if (!trackId) return openMusic(undefined, "image");
    return takePhoto();
  }

  async function goCompose() {
    if (!imageUri || !trackId) return;
    void swapOutPreviewSound();

    const dk = getLocalDateKey();
    const { index } = getDailyQuestionForDateKey(dk);

    router.push({
      pathname: "/compose-post",
      params: {
        imageUri,
        trackId: trackId ?? "",
        trackTitle: trackTitle ?? "",
        trackArtist: trackArtist ?? "",
        trackPreviewUrl: trackPreviewUrl ?? "",
        trackCoverUrl: trackCoverUrl ?? "",
        expiresAt,
        dailyPromptDate: dk,
        dailyPromptIndex: String(index),
        publishKind: POST_KIND_TOD,
        publishMediaType: mediaKind === "video" ? "video" : "image",
        returnPath: TOD_CAPTURE_PATH_JAM_DU_JOUR,
      },
    });
  }

  function clearPhoto() {
    void unloadPreviewSound();
    setImageUri(null);
    setMediaKind("image");
    router.setParams({
      imageUri: "",
      dailyPromptDate: params.dailyPromptDate ?? "",
      dailyPromptIndex: params.dailyPromptIndex ?? "",
      publishKind: params.publishKind ?? "",
      publishMediaType: "image",
    });
  }

  function clearVideoReadyWatchdog() {
    if (videoReadyWatchdogRef.current) {
      clearTimeout(videoReadyWatchdogRef.current);
      videoReadyWatchdogRef.current = null;
    }
  }

  async function beginNativeTodVideoRecording() {
    const cam = cameraRef.current;
    if (!cam) {
      recordingActiveRef.current = false;
      setIsRecording(false);
      setLoading(false);
      Alert.alert("Vidéo", "Caméra indisponible.");
      return;
    }
    try {
      const p = cam.recordAsync({ maxDuration: MAX_VIDEO_DURATION_SEC });
      void p
        .then((vid) => {
          if (vid?.uri) {
            const dk = getLocalDateKey();
            const { index } = getDailyQuestionForDateKey(dk);
            setMediaKind("video");
            setImageUri(vid.uri);
            router.setParams({
              imageUri: vid.uri,
              dailyPromptDate: dk,
              dailyPromptIndex: String(index),
              publishKind: "tod",
              publishMediaType: "video",
            });
            if (!trackId) {
              openMusic(vid.uri, "video");
            }
          }
        })
        .catch((e: unknown) => {
          const msg = e instanceof Error ? e.message : String(e);
          Alert.alert("Vidéo", msg || "Enregistrement impossible.");
        })
        .finally(() => {
          recordingActiveRef.current = false;
          setIsRecording(false);
          setLoading(false);
        });
    } catch (e: any) {
      recordingActiveRef.current = false;
      setIsRecording(false);
      setLoading(false);
      Alert.alert("Vidéo", e?.message ?? "Enregistrement impossible.");
    }
  }

  async function handleTodVideoShutter() {
    const cam = cameraRef.current;
    if (!cam || loading) return;

    if (recordingActiveRef.current) {
      if (videoAwaitingCameraReadyRef.current) {
        videoAwaitingCameraReadyRef.current = false;
        clearVideoReadyWatchdog();
        recordingActiveRef.current = false;
        setIsRecording(false);
        setLoading(false);
        return;
      }
      try {
        cam.stopRecording();
      } catch {
        /* ignore */
      }
      return;
    }

    const mic = await Camera.requestMicrophonePermissionsAsync();
    if (!mic.granted) {
      Alert.alert("Micro", "Autorise le micro pour enregistrer une courte vidéo.");
      return;
    }

    setLoading(true);
    recordingActiveRef.current = true;
    setIsRecording(true);

    if (cameraReadyRef.current) {
      clearVideoReadyWatchdog();
      void beginNativeTodVideoRecording();
      return;
    }

    videoAwaitingCameraReadyRef.current = true;
    videoReadyWatchdogRef.current = setTimeout(() => {
      if (!videoAwaitingCameraReadyRef.current) return;
      videoAwaitingCameraReadyRef.current = false;
      recordingActiveRef.current = false;
      setIsRecording(false);
      setLoading(false);
      videoReadyWatchdogRef.current = null;
      Alert.alert("Vidéo", "La caméra met trop de temps à se préparer. Réessaie.");
    }, 8000);
  }

  const cameraGranted = cameraPermission?.granted === true;

  if (!isReview && !cameraPermReady) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "bottom"]}>
        <View style={styles.permissionGate}>
          <ActivityIndicator color={colors.text} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  if (!isReview && !cameraGranted) {
    const showSettingsLink =
      cameraPermission?.status === PermissionStatus.DENIED && cameraPermission?.canAskAgain === false;

    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "bottom"]}>
        <View style={styles.permissionGate}>
          <Pressable
            onPress={() => void handleAuthorizeCamera()}
            disabled={cameraPermRequesting}
            style={({ pressed }) => [
              styles.permissionPrimaryWrap,
              pressed && !cameraPermRequesting ? { opacity: 0.9 } : null,
              cameraPermRequesting ? { opacity: 0.65 } : null,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Autoriser la caméra"
          >
            <PastelGradient style={styles.permissionPrimaryBtn}>
              {cameraPermRequesting ? (
                <ActivityIndicator color="#0b0b10" />
              ) : (
                <Text style={styles.permissionPrimaryBtnText}>Autoriser la caméra</Text>
              )}
            </PastelGradient>
          </Pressable>

          {showSettingsLink ? (
            <Pressable
              onPress={() => void Linking.openSettings()}
              style={styles.permissionSettingsLink}
              hitSlop={12}
            >
              <Text style={[styles.permissionSettingsLinkText, { color: colors.primary }]}>
                Ouvrir Réglages
              </Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  /** Aperçu aux dimensions du feed (carte + marges), pas plein écran. */
  if (isReview) {
    const wrapPadTop = insets.top + FEED_HEADER_SPACE + FEED_CARD_TOP_OFFSET;
    const wrapPadBottom = insets.bottom + FEED_BOTTOM_SPACE;

    return (
      <View style={[styles.reviewScreen, { backgroundColor: colors.background }]}>
        <View style={[styles.reviewCardWrap, { paddingTop: wrapPadTop, paddingBottom: wrapPadBottom }]}>
          <View style={styles.reviewCard}>
            {mediaKind === "video" ? (
              <Video
                source={{ uri: imageUri! }}
                style={styles.reviewCardImage}
                resizeMode={ResizeMode.COVER}
                shouldPlay
                isLooping
                isMuted
              />
            ) : (
              <ZoomablePostMedia
                uri={imageUri!}
                tapEnabled
                containerStyle={StyleSheet.absoluteFillObject}
                imageStyle={styles.reviewCardImage}
                onSingleTap={() => void togglePreviewPlayback()}
                onDoubleTap={() => {}}
              />
            )}

            {everPlayedPreview && !previewSoundPlaying && trackPreviewUrl ? (
              <View style={styles.reviewPausedOverlay} pointerEvents="none">
                <View style={styles.reviewPausedCircle}>
                  <Ionicons name="play" size={26} color="#fff" />
                </View>
              </View>
            ) : null}

            {mediaKind === "image" && trackPreviewUrl && previewPreparing ? (
              <View style={styles.reviewPrepareOverlay} pointerEvents="none">
                <ActivityIndicator color="#fff" size="small" />
              </View>
            ) : null}

            <LinearGradient
              colors={["rgba(0,0,0,0.55)", "transparent"]}
              style={styles.reviewTopGrad}
              pointerEvents="none"
            />

            <Pressable
              onPress={clearPhoto}
              style={styles.reviewClose}
              hitSlop={14}
              accessibilityLabel="Supprimer la photo"
            >
              <View style={styles.reviewCloseInner}>
                <Ionicons name="close" size={26} color="#fff" />
              </View>
            </Pressable>

            <Pressable onPress={() => openMusic()} style={styles.reviewMusicChip} hitSlop={8}>
              <Ionicons name="musical-notes" size={16} color="#0B0B10" />
              <Text style={styles.reviewMusicChipText} numberOfLines={1}>
                {trackTitle && trackArtist
                  ? `${trackTitle} — ${trackArtist}`
                  : (trackTitle ?? "Son")}
              </Text>
            </Pressable>

            <LinearGradient
              colors={["transparent", "rgba(0,0,0,0.75)"]}
              style={styles.reviewBottomGrad}
              pointerEvents="box-none"
            >
              <View style={[styles.reviewBottomInner, { paddingBottom: 12 }]}>
                {!trackPreviewUrl ? (
                  <Text style={styles.reviewNoPreview}>Pas d’extrait audio pour ce titre</Text>
                ) : null}

                <Pressable onPress={() => void goCompose()} style={styles.reviewNextOuter}>
                  <View style={styles.reviewNextBtn}>
                    <Text style={styles.reviewNextText}>Suivant</Text>
                    <Ionicons name="chevron-forward" size={20} color="#fff" style={{ marginLeft: 4 }} />
                  </View>
                </Pressable>
              </View>
            </LinearGradient>
          </View>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "bottom"]}>
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.dailyStrip,
            { borderColor: colors.border, backgroundColor: colors.card },
          ]}
        >
          <Text style={[styles.dailyStripLabel, { color: colors.textMuted }]}>Jam du jour</Text>
          <Text style={[styles.dailyStripQ, { color: colors.text }]} numberOfLines={2}>
            {questionText}
          </Text>
          <Text style={[styles.dailyStripMeta, { color: colors.textMuted }]}>
            Photo ou vidéo {MAX_VIDEO_DURATION_SEC}s max · caméra uniquement · puis choisis ta musique.
          </Text>
        </View>

        <View style={styles.topBar}>
          <Text style={[styles.topTitle, { color: colors.text }]}>Jam du jour</Text>

          <View style={styles.topBarActions}>
            {!isReview ? (
              <Pressable
                onPress={() => setCameraFacing((f) => (f === "back" ? "front" : "back"))}
                style={[
                  styles.flashIconBtn,
                  { backgroundColor: colors.input, borderColor: colors.border },
                ]}
                disabled={loading}
                hitSlop={10}
                accessibilityLabel="Changer de caméra"
              >
                <Ionicons name="camera-reverse-outline" size={22} color={colors.text} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setFlash((f) => (f === "on" ? "off" : "on"))}
              style={[
                styles.flashIconBtn,
                { backgroundColor: colors.input, borderColor: colors.border },
              ]}
              disabled={loading}
              hitSlop={10}
            >
              <Ionicons name={flash === "on" ? "flash" : "flash-off"} size={22} color={colors.text} />
            </Pressable>
          </View>
        </View>

        <View style={styles.cameraCard}>
          <CameraView
            style={styles.camera}
            facing={cameraFacing}
            mirror={cameraFacing === "front"}
            flash={flash}
            ref={cameraRef}
            mode={todCaptureMode === "video" ? "video" : "picture"}
            mute
            onCameraReady={() => {
              cameraReadyRef.current = true;
              if (!videoAwaitingCameraReadyRef.current) return;
              videoAwaitingCameraReadyRef.current = false;
              clearVideoReadyWatchdog();
              void beginNativeTodVideoRecording();
            }}
          />
          <View style={styles.todQuestionOverlay} pointerEvents="none">
            <Text style={[styles.todQuestionOverlayText, { color: "#fff" }]} numberOfLines={3}>
              {questionText}
            </Text>
          </View>
        </View>

        <View style={styles.todModeRow}>
            <Pressable
              onPress={() => setTodCaptureMode("photo")}
              style={[
                styles.todModeChip,
                {
                  backgroundColor: todCaptureMode === "photo" ? "rgba(255,255,255,0.22)" : colors.input,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.todModeChipText, { color: colors.text }]}>Photo</Text>
            </Pressable>
            <Pressable
              onPress={() => setTodCaptureMode("video")}
              style={[
                styles.todModeChip,
                {
                  backgroundColor: todCaptureMode === "video" ? "rgba(255,255,255,0.22)" : colors.input,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.todModeChipText, { color: colors.text }]}>Vidéo</Text>
            </Pressable>
          </View>

        <View style={styles.bottomRow}>
          <View style={[styles.bottomRowSide, styles.bottomRowSideLeft]}>
            <View style={styles.galleryBtns} />
          </View>

          <View style={styles.bottomRowCenter}>
            <Pressable
              onPress={mainAction}
              style={styles.shutterOuter}
              disabled={loading}
              accessibilityLabel={
                todCaptureMode === "video"
                  ? isRecording
                    ? "Arrêter l’enregistrement"
                    : "Enregistrer une vidéo"
                  : trackId
                    ? "Prendre une photo"
                    : "Choisir la musique"
              }
            >
              <View style={styles.shutterInner}>
                {loading ? (
                  <ActivityIndicator color={JAM_LOGO_PRIMARY} />
                ) : (
                  <Image source={JAM_LOGO_SHUTTER} style={styles.shutterLogo} resizeMode="contain" />
                )}
              </View>
            </Pressable>
          </View>

          <View style={[styles.bottomRowSide, styles.bottomRowSideRight]}>
            <View style={styles.roundIconSpacer} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  screen: { flex: 1, paddingHorizontal: 10, backgroundColor: COLORS.background },

  topBar: {
    paddingTop: 4,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topBarActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  topTitle: { color: COLORS.text, fontWeight: "900", fontSize: 17 },
  flashIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },

  cameraCard: {
    flex: 1,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#000",
    position: "relative",
  },
  camera: { width: "100%", height: "100%" },

  todQuestionOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  todQuestionOverlayText: {
    fontWeight: "900",
    fontSize: 16,
    lineHeight: 21,
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },

  todModeRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    paddingTop: 8,
    paddingBottom: 4,
  },
  todModeChip: {
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
  },
  todModeChipText: { fontWeight: "900", fontSize: 13 },

  bottomRow: {
    paddingTop: 12,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  bottomRowSide: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  bottomRowSideLeft: {
    justifyContent: "flex-start",
  },
  galleryBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bottomRowSideRight: {
    justifyContent: "flex-end",
  },
  bottomRowCenter: {
    width: 84,
    alignItems: "center",
    justifyContent: "center",
  },

  roundIconBtn: {
    width: 52,
    height: 52,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  roundIconSpacer: { width: 52 },

  shutterOuter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.96)",
  },
  shutterLogo: {
    width: 56,
    height: 56,
  },

  dailyStrip: {
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  dailyStripLabel: { fontWeight: "800", fontSize: 11, letterSpacing: 0.4, textTransform: "uppercase" },
  dailyStripQ: { fontWeight: "900", fontSize: 15, lineHeight: 20 },
  dailyStripMeta: { fontWeight: "700", fontSize: 12, lineHeight: 16 },

  /* —— Aperçu taille feed —— */
  reviewScreen: {
    flex: 1,
    backgroundColor: JAM.canvas.sunken,
  },
  reviewCardWrap: {
    flex: 1,
    paddingHorizontal: FEED_SIDE_PADDING,
  },
  reviewCard: {
    flex: 1,
    borderRadius: FEED_CARD_RADIUS,
    overflow: "hidden",
    backgroundColor: JAM.matte.fill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
  },
  reviewCardImage: {
    ...StyleSheet.absoluteFillObject,
  },
  reviewPausedOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  reviewPausedCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "rgba(0,0,0,0.38)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  reviewPrepareOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  reviewTopGrad: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 120,
  },
  reviewClose: {
    position: "absolute",
    left: 12,
    top: 12,
    zIndex: 20,
  },
  reviewCloseInner: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  reviewMusicChip: {
    position: "absolute",
    right: 12,
    top: 12,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "52%",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  reviewMusicChipText: {
    color: "#0B0B10",
    fontWeight: "900",
    fontSize: 12,
    flexShrink: 1,
  },
  reviewBottomGrad: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 200,
    justifyContent: "flex-end",
  },
  reviewBottomInner: {
    paddingHorizontal: 16,
    paddingTop: 24,
    gap: 14,
  },
  reviewNoPreview: {
    color: "rgba(255,255,255,0.7)",
    fontWeight: "800",
    fontSize: 13,
    textAlign: "center",
  },
  reviewNextOuter: {
    borderRadius: 999,
    alignSelf: "stretch",
  },
  reviewNextBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  reviewNextText: {
    color: "#ffffff",
    fontWeight: "900",
    fontSize: 17,
  },

  permissionGate: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 20,
  },
  permissionPrimaryWrap: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    borderRadius: 16,
    overflow: "hidden",
  },
  permissionPrimaryBtn: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
  },
  permissionPrimaryBtnText: { color: "#0b0b10", fontWeight: "900", fontSize: 17 },
  permissionSettingsLink: {
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  permissionSettingsLinkText: { fontWeight: "800", fontSize: 15 },
});
