import { Camera, CameraView } from "expo-camera";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import type { PermissionResponse } from "expo-modules-core";
import { PermissionStatus } from "expo-modules-core";
import { LinearGradient } from "expo-linear-gradient";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useIsFocused } from "@react-navigation/native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  LayoutAnimation,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  useWindowDimensions,
  View,
} from "react-native";
import { ResizeMode, Video } from "expo-av";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { PastelGradient } from "@/src/components/PastelGradient";
import { ZoomablePostMedia } from "@/src/components/ZoomablePostMedia";
import { MAX_VIDEO_DURATION_SEC, POST_KIND_JAM, POST_KIND_TOD } from "@/src/lib/jam/constants";
import { TOD_CAPTURE_PATH_CREATE_TAB } from "@/src/lib/jam/todNavPaths";
import { getDailyQuestionForDateKey, getLocalDateKey } from "@/src/lib/jam/todQuestions";
import { hasMyTodCompletedToday } from "@/src/lib/posts";
import { AudioSnippetEditorModal } from "@/src/components/audio-snippet";
import { getMediaDurationSec } from "@/src/lib/audioSnippet/mediaDuration";
import { buildSnippetSelection } from "@/src/lib/audioSnippet/snippetMath";
import { loadAudioSnippet, saveAudioSnippet } from "@/src/lib/audioSnippet/snippetStorage";
import type { AudioSnippetSelection } from "@/src/lib/audioSnippet/types";
import { fetchSpotifyTrackPreviewFromEdge } from "@/src/lib/spotifyTrackPreviewFromEdge";
import {
  peekTrackCoverSelectionBridge,
  peekTrackAudioSnippetBridge,
  peekTrackPreviewSelectionBridge,
  setTrackPreviewSelectionBridge,
} from "@/src/lib/trackPreviewSelectionBridge";
import { mergeVideoClips } from "@/src/lib/mergeVideoClips";
import { normalizeHttpPreviewUrl, runTrackPreviewUrlDevSelfCheckOnce } from "@/src/lib/trackPreviewUrl";
import { COLORS, JAM } from "@/src/theme/colors";
import { useJamTheme } from "@/src/theme/JamThemeContext";

/** Aligné sur `home.tsx` (aperçus publication) — styles legacy carte feed. */
const FEED_SIDE_PADDING = 10;
const FEED_CARD_RADIUS = 22;

const H_PAD = 20;
const LONG_PRESS_MS = 420;

/** Largeur preview ≈ 92 % de l’écran (marges ~4 % de chaque côté). */
const CAMERA_WIDTH_RATIO = 0.92;
/** Hauteur fixe de la rangée header (pilule + icônes), hors safe area top. */
const HEADER_ROW_H = 52;
const SPACE_AFTER_HEADER = 2;
/** Plus d’espace sous la preview → contrôles plus bas. */
const SPACE_BEFORE_CONTROLS = 18;
/** Bloc Galerie / Capture / Musique + libellés (réserve pour le calcul de hauteur caméra). */
const CONTROLS_SECTION_H = 108;
/** Espace minimal sous les contrôles (padding tab). */
const SPACE_ABOVE_TAB_BAR = 0;
/** Ratio portrait — un peu plus haut pour agrandir la preview. */
const CAMERA_PORTRAIT_RATIO = 8 / 5;
/** Coins arrondis preview (28–34). */
const CAMERA_CORNER_RADIUS = 30;
/** Marge fixe au-dessus de la photo (aperçu avec piste) — plus petit = bloc plus haut. */
const REVIEW_TRACK_TOP_GAP = 4;

/** Hauteur tab bar si `useBottomTabBarHeight()` vaut 0 au 1er frame. */
const TAB_BAR_HEIGHT_FALLBACK = Platform.OS === "ios" ? 90 : 64;

/** Chrome écran capture — noir pur + texte/icônes blancs (comme maquette), indépendant du thème clair. */
const CAPTURE_BG = "#000000";
const CAPTURE_FG = "#FFFFFF";

/** Évite le flash « Autoriser la caméra » au 1er focus après refresh. */
let cachedCameraPermission: PermissionResponse | null = null;
let cameraPermissionLoad: Promise<PermissionResponse> | null = null;

function prefetchCreateCameraPermission(): Promise<PermissionResponse> {
  if (cachedCameraPermission) return Promise.resolve(cachedCameraPermission);
  if (!cameraPermissionLoad) {
    cameraPermissionLoad = Camera.getCameraPermissionsAsync().then((p) => {
      cachedCameraPermission = p;
      return p;
    });
  }
  return cameraPermissionLoad;
}

void prefetchCreateCameraPermission();

type FrostedOrbProps = {
  size: number;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel: string;
  children: React.ReactNode;
};

function FrostedOrb({ size, onPress, disabled, accessibilityLabel, children }: FrostedOrbProps) {
  const r = size / 2;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [{ opacity: disabled ? 0.38 : pressed ? 0.88 : 1 }]}
    >
      <View
        style={[
          styles.frostedOrb,
          {
            width: size,
            height: size,
            borderRadius: r,
          },
        ]}
      >
        <BlurView
          intensity={Platform.OS === "ios" ? 34 : 26}
          tint="dark"
          experimentalBlurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
          style={StyleSheet.absoluteFillObject}
        />
        <View
          style={[StyleSheet.absoluteFillObject, styles.frostedOrbTint]}
          pointerEvents="none"
        />
        <View style={styles.frostedOrbContent} pointerEvents="none">
          {children}
        </View>
      </View>
    </Pressable>
  );
}

function ModePillInactiveFace({ label }: { label: string }) {
  return (
    <View style={styles.modePillInactiveFill}>
      <BlurView
        intensity={Platform.OS === "ios" ? 30 : 22}
        tint="dark"
        experimentalBlurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={[StyleSheet.absoluteFillObject, styles.modePillInactiveVeil]} pointerEvents="none" />
      <Text style={styles.modePillTextInactive}>{label}</Text>
    </View>
  );
}

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function layoutAnim() {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
}

export default function CreateScreen() {
  const { colors, jam } = useJamTheme();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const params = useLocalSearchParams<{
    trackId?: string;
    trackTitle?: string;
    trackArtist?: string;
    trackPreviewUrl?: string;
    trackCoverUrl?: string;
    trackSnippetStart?: string;
    trackSnippetEnd?: string;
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
  const [storedSnippet, setStoredSnippet] = useState<AudioSnippetSelection | null>(null);
  const [snippetSheetOpen, setSnippetSheetOpen] = useState(false);
  const snippetSegmentRef = useRef<{ startTime: number; endTime: number } | null>(null);

  const snippetFromParams = useMemo(() => {
    const start = parseFloat(String(params.trackSnippetStart ?? ""));
    const end = parseFloat(String(params.trackSnippetEnd ?? ""));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    return { startTime: start, endTime: end };
  }, [params.trackSnippetEnd, params.trackSnippetStart]);

  const snippetFromBridge = useMemo(
    () => (trackId ? peekTrackAudioSnippetBridge(trackId) : null),
    [trackId]
  );

  useEffect(() => {
    if (!trackId?.trim()) {
      setStoredSnippet(null);
      return;
    }
    const fromBridge = peekTrackAudioSnippetBridge(trackId);
    if (fromBridge) {
      setStoredSnippet((prev) =>
        prev &&
        prev.trackId === fromBridge.trackId &&
        prev.startTime === fromBridge.startTime &&
        prev.endTime === fromBridge.endTime
          ? prev
          : fromBridge
      );
      return;
    }
    let cancelled = false;
    void loadAudioSnippet(trackId).then((s) => {
      if (!cancelled) setStoredSnippet(s);
    });
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const activeSnippetSegment = useMemo(() => {
    if (snippetFromParams) return snippetFromParams;
    if (storedSnippet) {
      return { startTime: storedSnippet.startTime, endTime: storedSnippet.endTime };
    }
    if (snippetFromBridge) {
      return { startTime: snippetFromBridge.startTime, endTime: snippetFromBridge.endTime };
    }
    return null;
  }, [snippetFromBridge, snippetFromParams, storedSnippet]);

  useEffect(() => {
    snippetSegmentRef.current = activeSnippetSegment;
  }, [activeSnippetSegment]);

  useEffect(() => {
    if (mediaKind !== "video" || !imageUri?.trim()) {
      setVideoDurationSec(null);
      return;
    }
    let cancelled = false;
    void getMediaDurationSec(imageUri).then((d) => {
      if (!cancelled) setVideoDurationSec(d);
    });
    return () => {
      cancelled = true;
    };
  }, [mediaKind, imageUri]);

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

  useEffect(() => {
    if (mediaKind !== "video" || videoDurationSec == null || !storedSnippet) return;
    if (storedSnippet.duration <= videoDurationSec) return;
    const reclamped = buildSnippetSelection({
      trackId: storedSnippet.trackId,
      title: storedSnippet.title,
      artist: storedSnippet.artist,
      previewUrl: storedSnippet.previewUrl,
      source: storedSnippet.source,
      startTime: storedSnippet.startTime,
      endTime: storedSnippet.endTime,
      previewDurationSec: storedSnippet.previewDurationSec,
      maxSnippetSec: videoDurationSec,
    });
    setStoredSnippet(reclamped);
    snippetSegmentRef.current = {
      startTime: reclamped.startTime,
      endTime: reclamped.endTime,
    };
  }, [mediaKind, storedSnippet, videoDurationSec]);

  const coverFromParams =
    params.trackCoverUrl && String(params.trackCoverUrl).trim().length > 0
      ? String(params.trackCoverUrl).trim()
      : null;
  const trackCoverUrl = coverFromParams ?? (trackId ? peekTrackCoverSelectionBridge(trackId) : null);

  useEffect(() => {
    if (!__DEV__ || !trackId) return;
    console.log("[create][preview]", {
      trackId,
      trackTitle,
      previewSnippet: trackPreviewUrl ? trackPreviewUrl.slice(0, 88) : null,
      source: previewFromParams ? "route" : previewFromBridge ? "selection_bridge" : previewRefetched ? "spotify_id_refetch" : "none",
      hiddenReason: trackPreviewUrl ? null : "no_valid_preview_after_route_bridge_refetch",
    });
  }, [trackId, trackTitle, trackPreviewUrl, previewFromParams, previewFromBridge, previewRefetched]);

  const [cameraPermission, setCameraPermission] = useState<PermissionResponse | null>(
    () => cachedCameraPermission
  );
  const [cameraPermRequesting, setCameraPermRequesting] = useState(false);

  const [flash, setFlash] = useState<"off" | "on">("off");
  const [cameraFacing, setCameraFacing] = useState<"back" | "front">("back");
  const cameraRef = useRef<InstanceType<typeof CameraView> | null>(null);
  const previewSoundRef = useRef<Audio.Sound | null>(null);
  const [previewSoundPlaying, setPreviewSoundPlaying] = useState(false);
  const [everPlayedPreview, setEverPlayedPreview] = useState(false);
  const [previewPreparing, setPreviewPreparing] = useState(false);

  const [imageUri, setImageUri] = useState<string | null>(params.imageUri ?? null);
  const [mediaKind, setMediaKind] = useState<"image" | "video">(
    params.publishMediaType === "video" ? "video" : "image"
  );
  const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);

  const [todContext, setTodContext] = useState<{ question: string; done: boolean } | null>(null);
  const [createIntent, setCreateIntent] = useState<"jam" | "tod">("jam");
  /** Session capture (long press) — masque le chrome avant que recordAsync démarre. */
  const [captureSessionActive, setCaptureSessionActive] = useState(false);
  const captureSessionActiveRef = useRef(false);
  /** Enregistrement effectif — pulse sur le bouton. */
  const [isRecording, setIsRecording] = useState(false);
  const recordingActiveRef = useRef(false);
  const recordingPromiseRef = useRef<Promise<{ uri: string }> | null>(null);
  const cameraReadyRef = useRef(false);
  const videoStartGenRef = useRef(0);
  const videoSegmentsRef = useRef<string[]>([]);
  const pendingFlipRef = useRef(false);
  const pendingVideoTodFlowRef = useRef(false);
  const recordPulse = useRef(new Animated.Value(1)).current;
  const recordPulseLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const captureBusyRef = useRef(false);
  const [shutterBusy, setShutterBusy] = useState(false);
  const [cameraZoom, setCameraZoom] = useState(0);
  const cameraZoomRef = useRef(0);
  const zoomAtRecordStartRef = useRef(0);
  const recordGestureEndHandledRef = useRef(false);
  /** Flash « selfie » : écran / cadre blanc brièvement (caméra avant + flash activé). */
  const [screenFlashActive, setScreenFlashActive] = useState(false);
  const longRecordArmedRef = useRef(false);

  useEffect(() => {
    cameraZoomRef.current = cameraZoom;
  }, [cameraZoom]);

  useEffect(() => {
    captureSessionActiveRef.current = captureSessionActive;
  }, [captureSessionActive]);

  const tabBarHeightRaw = useBottomTabBarHeight();
  const tabBarHeight = useMemo(
    () => (tabBarHeightRaw > 2 ? tabBarHeightRaw : TAB_BAR_HEIGHT_FALLBACK),
    [tabBarHeightRaw]
  );

  const wantsTodPublish =
    createIntent === "tod" && !!todContext && !todContext.done;

  const hasMedia = !!(imageUri && String(imageUri).trim().length > 0);
  const hasTrack = !!trackId;
  const isTrackReview = hasMedia && hasTrack;
  const isMediaOnly = hasMedia && !hasTrack;

  /** Plus petit = contrôles plus bas, plus proches de la tab bar. */
  const captureBottomPad = useMemo(() => Math.max(28, tabBarHeight - 32), [tabBarHeight]);

  /** Espace sous les boutons aperçu piste → au-dessus de la tab bar. */
  const reviewFooterPad = useMemo(
    () => tabBarHeight + Math.max(insets.bottom, 8),
    [tabBarHeight, insets.bottom]
  );

  const cameraLayout = useMemo(() => {
    const camW = screenW * CAMERA_WIDTH_RATIO;
    const idealH = camW * CAMERA_PORTRAIT_RATIO;
    const hPad = (screenW - camW) / 2;

    /** Zone sous status bar (gérée par SafeAreaView top) : header + marge. */
    const usedBelowStatus = HEADER_ROW_H + SPACE_AFTER_HEADER;
    /** Zone au-dessus de la tab bar : marges + contrôles + padding bas (réduit pour coller à la tab). */
    const usedAboveTab =
      SPACE_BEFORE_CONTROLS + CONTROLS_SECTION_H + SPACE_ABOVE_TAB_BAR + captureBottomPad + insets.bottom;

    const available = screenH - insets.top - usedBelowStatus - usedAboveTab;
    const camH = Math.min(idealH, Math.max(0, available));

    return { camWidth: camW, camHeight: camH, hPad };
  }, [screenW, screenH, insets.top, insets.bottom, captureBottomPad]);

  useEffect(() => {
    if (todContext?.done && createIntent === "tod") {
      setCreateIntent("jam");
    }
  }, [todContext?.done, createIntent]);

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
    if (!isTrackReview || !trackPreviewUrl || !isFocused || snippetSheetOpen) {
      setPreviewPreparing(false);
      void unloadPreviewSound();
      setPreviewSoundPlaying(false);
      if (!snippetSheetOpen) setEverPlayedPreview(false);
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
        const seg = snippetSegmentRef.current;
        const { sound } = await Audio.Sound.createAsync(
          { uri: trackPreviewUrl },
          {
            shouldPlay: false,
            isLooping: false,
            progressUpdateIntervalMillis: 200,
            positionMillis: seg ? seg.startTime * 1000 : 0,
          }
        );
        if (cancelled) {
          await sound.unloadAsync();
          setPreviewPreparing(false);
          return;
        }
        previewSoundRef.current = sound;
        let clearedPrepare = false;
        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.isLoaded && !clearedPrepare) {
            clearedPrepare = true;
            setPreviewPreparing(false);
          }
          if (!status.isLoaded) return;
          const segment = snippetSegmentRef.current;
          const posSec = (status.positionMillis ?? 0) / 1000;
          if (status.isPlaying && segment && posSec >= segment.endTime - 0.05) {
            void sound.pauseAsync();
            void sound.setPositionAsync(segment.startTime * 1000);
            setPreviewSoundPlaying(false);
            return;
          }
          if (status.isPlaying) setEverPlayedPreview(true);
          if (status.didJustFinish) {
            setPreviewSoundPlaying(false);
          } else {
            setPreviewSoundPlaying(!!status.isPlaying);
          }
        });
        await sound.playAsync();
        setPreviewSoundPlaying(true);
      } catch {
        setPreviewPreparing(false);
      }
    })();

    return () => {
      cancelled = true;
      setPreviewPreparing(false);
      void unloadPreviewSound();
      setPreviewSoundPlaying(false);
    };
  }, [
    isTrackReview,
    trackPreviewUrl,
    isFocused,
    snippetSheetOpen,
    swapOutPreviewSound,
    unloadPreviewSound,
  ]);

  useEffect(() => {
    void prefetchCreateCameraPermission().then((p) => setCameraPermission(p));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void prefetchCreateCameraPermission().then((p) => setCameraPermission(p));
      void Camera.requestMicrophonePermissionsAsync();
    }, [])
  );

  useEffect(() => {
    if (!isRecording) {
      recordPulseLoopRef.current?.stop();
      recordPulse.setValue(1);
      return;
    }
    recordPulseLoopRef.current = Animated.loop(
      Animated.sequence([
        Animated.timing(recordPulse, {
          toValue: 1.12,
          duration: 520,
          useNativeDriver: true,
        }),
        Animated.timing(recordPulse, {
          toValue: 1,
          duration: 520,
          useNativeDriver: true,
        }),
      ])
    );
    recordPulseLoopRef.current.start();
    return () => {
      recordPulseLoopRef.current?.stop();
    };
  }, [isRecording, recordPulse]);

  useFocusEffect(
    useCallback(() => {
      if (hasMedia) return;
      let cancelled = false;
      void (async () => {
        try {
          const done = await hasMyTodCompletedToday();
          const dk = getLocalDateKey();
          const { text } = getDailyQuestionForDateKey(dk);
          if (!cancelled) {
            setTodContext({ question: text, done });
            if (!done) setCameraFacing("front");
            else setCameraFacing("back");
          }
        } catch {
          if (!cancelled) setTodContext(null);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [hasMedia])
  );

  async function handleAuthorizeCamera() {
    if (cameraPermRequesting) return;
    setCameraPermRequesting(true);
    try {
      const result = await Camera.requestCameraPermissionsAsync();
      cachedCameraPermission = result;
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
    if (!trackPreviewUrl) return;
    let s = previewSoundRef.current;
    if (!s && isTrackReview && isFocused) {
      setPreviewPreparing(true);
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
        });
        const { sound } = await Audio.Sound.createAsync(
          { uri: trackPreviewUrl },
          { shouldPlay: false, isLooping: false, progressUpdateIntervalMillis: 200 }
        );
        previewSoundRef.current = sound;
        let clearedPrepare = false;
        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.isLoaded && !clearedPrepare) {
            clearedPrepare = true;
            setPreviewPreparing(false);
          }
          if (!status.isLoaded) return;
          const segment = snippetSegmentRef.current;
          const posSec = (status.positionMillis ?? 0) / 1000;
          if (status.isPlaying && segment && posSec >= segment.endTime - 0.05) {
            void sound.pauseAsync();
            void sound.setPositionAsync(segment.startTime * 1000);
            setPreviewSoundPlaying(false);
            return;
          }
          if (status.isPlaying) setEverPlayedPreview(true);
          if (status.didJustFinish) {
            setPreviewSoundPlaying(false);
          } else {
            setPreviewSoundPlaying(!!status.isPlaying);
          }
        });
        s = sound;
      } catch {
        setPreviewPreparing(false);
        return;
      }
    }
    if (!s) return;
    try {
      const st = await s.getStatusAsync();
      if (!st.isLoaded) return;
      if (st.isPlaying) {
        await s.pauseAsync();
        setPreviewSoundPlaying(false);
      } else {
        const seg = snippetSegmentRef.current;
        const atEnd =
          st.positionMillis != null &&
          st.durationMillis != null &&
          st.positionMillis >= st.durationMillis - 80;
        if (seg) {
          const posSec = (st.positionMillis ?? 0) / 1000;
          if (posSec < seg.startTime || posSec >= seg.endTime - 0.05 || atEnd) {
            await s.setPositionAsync(seg.startTime * 1000);
          }
        } else if (atEnd) {
          await s.setPositionAsync(0);
        }
        await s.playAsync();
        setPreviewSoundPlaying(true);
      }
    } catch {
      /* ignore */
    }
  }

  async function pickFromGallery() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission refusée", "Autorise l’accès à ta galerie.");

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      videoMaxDuration: MAX_VIDEO_DURATION_SEC,
      quality: 0.9,
      allowsEditing: false,
    });

    if (!res.canceled) {
      const asset = res.assets[0];
      const uri = asset.uri;
      const isVideo =
        asset.type === "video" ||
        (typeof asset.duration === "number" && asset.duration > 0);
      layoutAnim();
      setMediaKind(isVideo ? "video" : "image");
      setImageUri(uri);
      const dk = getLocalDateKey();
      const { index } = getDailyQuestionForDateKey(dk);
      router.setParams({
        imageUri: uri,
        ...(wantsTodPublish
          ? {
              dailyPromptDate: dk,
              dailyPromptIndex: String(index),
              publishKind: "tod",
            }
          : {
              dailyPromptDate: params.dailyPromptDate ?? "",
              dailyPromptIndex: params.dailyPromptIndex ?? "",
              publishKind: params.publishKind ?? "",
            }),
        publishMediaType: isVideo ? "video" : "image",
      });
    }
  }

  function openMusic(forcedImageUri?: string, forcedMedia?: "image" | "video") {
    const resolvedMedia: "image" | "video" =
      forcedMedia ?? (mediaKind === "video" ? "video" : "image");
    const dk = getLocalDateKey();
    const { index } = getDailyQuestionForDateKey(dk);
    const daily =
      wantsTodPublish || String(params.publishKind ?? "").toLowerCase() === "tod"
        ? { dailyPromptDate: dk, dailyPromptIndex: String(index), publishKind: "tod" }
        : {
            dailyPromptDate: params.dailyPromptDate ?? "",
            dailyPromptIndex: params.dailyPromptIndex ?? "",
            publishKind: params.publishKind ?? "",
          };
    router.push({
      pathname: "/select-track",
      params: {
        imageUri: forcedImageUri ?? imageUri ?? "",
        trackId: trackId ?? "",
        trackTitle: trackTitle ?? "",
        trackArtist: trackArtist ?? "",
        trackPreviewUrl: trackPreviewUrl ?? "",
        trackCoverUrl: trackCoverUrl ?? "",
        ...daily,
        publishMediaType: resolvedMedia === "video" ? "video" : "image",
        afterTrackPath: TOD_CAPTURE_PATH_CREATE_TAB,
      },
    });
  }

  async function takePhoto() {
    if (captureBusyRef.current) return;
    captureBusyRef.current = true;
    setShutterBusy(true);
    try {
      const cam = cameraRef.current;
      if (!cam) {
        Alert.alert("Caméra", "Caméra pas prête, réessaie.");
        return;
      }

      const wantsScreenFlash = cameraFacing === "front" && flash === "on";
      /** Flash écran : uniquement AVANT la capture pour éclairer le visage ; overlay retiré pendant `takePictureAsync` pour éviter surexposition / qualité dégradée. */
      if (wantsScreenFlash) {
        setScreenFlashActive(true);
        await new Promise<void>((r) => setTimeout(r, Platform.OS === "ios" ? 160 : 200));
        setScreenFlashActive(false);
        await new Promise<void>((r) => setTimeout(r, Platform.OS === "ios" ? 220 : 260));
      }

      const photo = await cam.takePictureAsync({
        quality: 1,
        exif: false,
        imageType: "jpg",
        mirror: cameraFacing === "front",
      });

      if (wantsScreenFlash) {
        setScreenFlashActive(true);
        await new Promise<void>((r) => setTimeout(r, 70));
        setScreenFlashActive(false);
      }

      if (photo?.uri) {
        if (!trackId) {
          setMediaKind("image");
          setImageUri(photo.uri);
          const dk = getLocalDateKey();
          const { index } = getDailyQuestionForDateKey(dk);
          router.setParams({
            imageUri: photo.uri,
            ...(wantsTodPublish
              ? {
                  dailyPromptDate: dk,
                  dailyPromptIndex: String(index),
                  publishKind: "tod",
                }
              : {
                  dailyPromptDate: params.dailyPromptDate ?? "",
                  dailyPromptIndex: params.dailyPromptIndex ?? "",
                  publishKind: params.publishKind ?? "",
                }),
            publishMediaType: "image",
          });
          return;
        }

        requestAnimationFrame(() => {
          setMediaKind("image");
          setImageUri(photo.uri!);
          const dk = getLocalDateKey();
          const { index } = getDailyQuestionForDateKey(dk);
          router.setParams({
            imageUri: photo.uri!,
            ...(wantsTodPublish
              ? {
                  dailyPromptDate: dk,
                  dailyPromptIndex: String(index),
                  publishKind: "tod",
                }
              : {
                  dailyPromptDate: params.dailyPromptDate ?? "",
                  dailyPromptIndex: params.dailyPromptIndex ?? "",
                  publishKind: params.publishKind ?? "",
                }),
            publishMediaType: "image",
          });
        });
      }
    } catch (e: any) {
      Alert.alert("Erreur caméra", e?.message ?? "Erreur");
    } finally {
      setScreenFlashActive(false);
      captureBusyRef.current = false;
      setShutterBusy(false);
    }
  }

  async function goCompose() {
    if (!imageUri || !trackId) return;
    void swapOutPreviewSound();

    const publishKind = wantsTodPublish ? POST_KIND_TOD : POST_KIND_JAM;
    const dk = getLocalDateKey();
    const { index } = getDailyQuestionForDateKey(dk);

    const snippet =
      storedSnippet ??
      (activeSnippetSegment
        ? {
            trackId,
            title: trackTitle ?? "",
            artist: trackArtist ?? "",
            previewUrl: trackPreviewUrl ?? "",
            source: "spotify" as const,
            startTime: activeSnippetSegment.startTime,
            endTime: activeSnippetSegment.endTime,
            duration: activeSnippetSegment.endTime - activeSnippetSegment.startTime,
            previewDurationSec: 30,
            updatedAt: Date.now(),
          }
        : null);

    if (snippet && trackPreviewUrl) {
      await saveAudioSnippet(snippet);
      setTrackPreviewSelectionBridge({
        trackId,
        trackTitle: trackTitle ?? "",
        trackArtist: trackArtist ?? "",
        trackPreviewUrl,
        trackCoverUrl: trackCoverUrl ?? null,
        audioSnippet: snippet,
      });
    }

    router.push({
      pathname: "/compose-post",
      params: {
        imageUri,
        trackId: trackId ?? "",
        trackTitle: trackTitle ?? "",
        trackArtist: trackArtist ?? "",
        trackPreviewUrl: trackPreviewUrl ?? "",
        trackCoverUrl: trackCoverUrl ?? "",
        trackSnippetStart: snippet ? String(snippet.startTime) : "",
        trackSnippetEnd: snippet ? String(snippet.endTime) : "",
        expiresAt,
        dailyPromptDate: publishKind === POST_KIND_TOD ? dk : "",
        dailyPromptIndex: publishKind === POST_KIND_TOD ? String(index) : "",
        publishKind,
        publishMediaType: mediaKind === "video" ? "video" : "image",
        returnPath: TOD_CAPTURE_PATH_CREATE_TAB,
      },
    });
  }

  function clearPhoto() {
    void unloadPreviewSound();
    setImageUri(null);
    setMediaKind("image");
    layoutAnim();
    router.setParams({
      imageUri: "",
      trackId: "",
      trackTitle: "",
      trackArtist: "",
      trackPreviewUrl: "",
      trackCoverUrl: "",
      dailyPromptDate: params.dailyPromptDate ?? "",
      dailyPromptIndex: params.dailyPromptIndex ?? "",
      publishKind: params.publishKind ?? "",
      publishMediaType: "image",
    });
  }

  /** Depuis l’aperçu photo+vérif musique : garder le média et rouvrir le choix de titre. */
  function returnToTrackPickerKeepingMedia() {
    void swapOutPreviewSound();
    layoutAnim();
    const uri = (imageUri ?? params.imageUri ?? "").trim();
    if (!uri) {
      clearPhoto();
      return;
    }
    const resolvedMedia: "image" | "video" = mediaKind === "video" ? "video" : "image";
    const dk = getLocalDateKey();
    const { index } = getDailyQuestionForDateKey(dk);
    const daily =
      wantsTodPublish || String(params.publishKind ?? "").toLowerCase() === "tod"
        ? { dailyPromptDate: dk, dailyPromptIndex: String(index), publishKind: "tod" }
        : {
            dailyPromptDate: params.dailyPromptDate ?? "",
            dailyPromptIndex: params.dailyPromptIndex ?? "",
            publishKind: params.publishKind ?? "",
          };

    router.setParams({
      imageUri: uri,
      trackId: "",
      trackTitle: "",
      trackArtist: "",
      trackPreviewUrl: "",
      trackCoverUrl: "",
      dailyPromptDate: daily.dailyPromptDate,
      dailyPromptIndex: daily.dailyPromptIndex,
      publishKind: daily.publishKind,
      publishMediaType: resolvedMedia === "video" ? "video" : "image",
    });

    queueMicrotask(() => {
      router.push({
        pathname: "/select-track",
        params: {
          imageUri: uri,
          trackId: "",
          trackTitle: "",
          trackArtist: "",
          trackPreviewUrl: "",
          trackCoverUrl: "",
          ...daily,
          publishMediaType: resolvedMedia === "video" ? "video" : "image",
          afterTrackPath: TOD_CAPTURE_PATH_CREATE_TAB,
          jamSelectEntry: "changeMusic",
        },
      });
    });
  }

  function resetRecordingUi() {
    recordingActiveRef.current = false;
    recordingPromiseRef.current = null;
    videoSegmentsRef.current = [];
    pendingFlipRef.current = false;
    setIsRecording(false);
    setCaptureSessionActive(false);
    longRecordArmedRef.current = false;
    setCameraZoom(0);
  }

  function applyRecordedVideoUri(uri: string, todFlow: boolean) {
    const dk = getLocalDateKey();
    const { index } = getDailyQuestionForDateKey(dk);
    setMediaKind("video");
    setImageUri(uri);
    router.setParams({
      imageUri: uri,
      ...(todFlow
        ? {
            dailyPromptDate: dk,
            dailyPromptIndex: String(index),
            publishKind: "tod",
          }
        : {
            dailyPromptDate: params.dailyPromptDate ?? "",
            dailyPromptIndex: params.dailyPromptIndex ?? "",
            publishKind: params.publishKind ?? "",
          }),
      publishMediaType: "video",
    });
  }

  function attachRecordingPromise(p: Promise<{ uri: string } | undefined>, gen: number, todFlow: boolean) {
    void p
      .then((vid) => {
        void handleRecordingSegmentEnded(vid, gen, todFlow);
      })
      .catch((e: unknown) => {
        void handleRecordingSegmentEnded(undefined, gen, todFlow, e);
      });
  }

  async function handleRecordingSegmentEnded(
    vid: { uri: string } | undefined,
    gen: number,
    todFlow: boolean,
    err?: unknown
  ) {
    if (gen !== videoStartGenRef.current) return;
    recordingPromiseRef.current = null;
    recordingActiveRef.current = false;
    setIsRecording(false);

    if (pendingFlipRef.current) {
      pendingFlipRef.current = false;
      if (vid?.uri) videoSegmentsRef.current.push(vid.uri);
      setTimeout(() => {
        if (gen === videoStartGenRef.current && captureSessionActiveRef.current) {
          void continueVideoRecordingAfterFlip(gen, todFlow);
        }
      }, 380);
      return;
    }

    const all = [...videoSegmentsRef.current, vid?.uri].filter(Boolean) as string[];
    videoSegmentsRef.current = [];
    resetRecordingUi();

    if (all.length === 0) {
      const msg = err instanceof Error ? err.message : String(err ?? "");
      if (msg && !msg.toLowerCase().includes("unmount")) {
        Alert.alert("Vidéo", msg || "Enregistrement impossible.");
      }
      return;
    }

    try {
      const finalUri = await mergeVideoClips(all);
      applyRecordedVideoUri(finalUri, todFlow);
    } catch {
      const fallback = all[all.length - 1];
      if (fallback) applyRecordedVideoUri(fallback, todFlow);
    }
  }

  async function continueVideoRecordingAfterFlip(gen: number, todFlow: boolean) {
    const cam = cameraRef.current;
    if (!cam || gen !== videoStartGenRef.current || !captureSessionActiveRef.current) {
      resetRecordingUi();
      return;
    }

    recordingActiveRef.current = true;
    setIsRecording(true);

    try {
      const p = cam.recordAsync({ maxDuration: MAX_VIDEO_DURATION_SEC });
      if (gen !== videoStartGenRef.current) {
        try {
          cam.stopRecording();
        } catch {
          /* ignore */
        }
        return;
      }
      recordingPromiseRef.current = p;
      attachRecordingPromise(p, gen, todFlow);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      resetRecordingUi();
      Alert.alert("Vidéo", msg || "Enregistrement impossible.");
    }
  }

  async function startVideoRecording() {
    const gen = ++videoStartGenRef.current;
    const cam = cameraRef.current;
    if (!cam || recordingActiveRef.current) {
      resetRecordingUi();
      return;
    }

    let micGranted = (await Camera.getMicrophonePermissionsAsync()).granted;
    if (!micGranted) {
      const mic = await Camera.requestMicrophonePermissionsAsync();
      if (gen !== videoStartGenRef.current) return;
      micGranted = mic.granted;
    }
    if (!micGranted) {
      Alert.alert("Micro", "Autorise le micro pour filmer.");
      resetRecordingUi();
      return;
    }
    if (gen !== videoStartGenRef.current) return;

    pendingVideoTodFlowRef.current = createIntent === "tod" && !!todContext && !todContext.done;
    const todFlow = pendingVideoTodFlowRef.current;

    recordingActiveRef.current = true;
    setIsRecording(true);

    try {
      const p = cam.recordAsync({ maxDuration: MAX_VIDEO_DURATION_SEC });
      if (gen !== videoStartGenRef.current) {
        try {
          cam.stopRecording();
        } catch {
          /* ignore */
        }
        resetRecordingUi();
        return;
      }

      recordingPromiseRef.current = p;
      attachRecordingPromise(p, gen, todFlow);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      resetRecordingUi();
      Alert.alert("Vidéo", msg || "Enregistrement impossible.");
    }
  }

  function stopVideoRecording() {
    const cam = cameraRef.current;

    /** Annule un démarrage async (micro) — ne pas invalider le gen du clip en cours. */
    if (!recordingPromiseRef.current) {
      videoStartGenRef.current += 1;
      longRecordArmedRef.current = false;
      if (recordingActiveRef.current && cam) {
        try {
          cam.stopRecording();
        } catch {
          /* ignore */
        }
      }
      resetRecordingUi();
      return;
    }

    if (!cam || !recordingActiveRef.current) {
      resetRecordingUi();
      return;
    }

    try {
      cam.stopRecording();
    } catch {
      resetRecordingUi();
    }
  }

  const onQuickTapPhoto = useCallback(() => {
    if (recordingActiveRef.current || captureBusyRef.current) return;
    void takePhoto();
  }, []);

  const onVideoRecordStart = useCallback(() => {
    recordGestureEndHandledRef.current = false;
    longRecordArmedRef.current = true;
    zoomAtRecordStartRef.current = cameraZoomRef.current;
    setCaptureSessionActive(true);
    void startVideoRecording();
  }, []);

  const onVideoZoom = useCallback((translationY: number) => {
    if (!longRecordArmedRef.current && !recordingActiveRef.current) return;
    const next = Math.min(1, Math.max(0, zoomAtRecordStartRef.current - translationY / 280));
    setCameraZoom(next);
  }, []);

  const onVideoRecordEnd = useCallback(() => {
    if (recordGestureEndHandledRef.current) return;
    recordGestureEndHandledRef.current = true;
    if (recordingActiveRef.current || longRecordArmedRef.current) {
      stopVideoRecording();
    }
    longRecordArmedRef.current = false;
  }, []);

  const shutterTapPhotoGesture = useMemo(
    () =>
      Gesture.Tap()
        .maxDuration(LONG_PRESS_MS - 100)
        .maxDistance(14)
        .onEnd(() => {
          runOnJS(onQuickTapPhoto)();
        }),
    [onQuickTapPhoto]
  );

  /** Long press + relâcher : zone large (tout le bas) pour capter le lift même si le doigt bouge. */
  const captureShutterGesture = useMemo(() => {
    return Gesture.Pan()
      .activateAfterLongPress(LONG_PRESS_MS)
      .minDistance(0)
      .onBegin(() => {
        recordGestureEndHandledRef.current = false;
      })
      .onStart(() => {
        runOnJS(onVideoRecordStart)();
      })
      .onUpdate((e) => {
        runOnJS(onVideoZoom)(e.translationY);
      })
      .onEnd(() => {
        runOnJS(onVideoRecordEnd)();
      })
      .onFinalize(() => {
        runOnJS(onVideoRecordEnd)();
      });
  }, [onVideoRecordEnd, onVideoRecordStart, onVideoZoom]);

  const cameraGranted = cameraPermission?.granted === true;
  const cameraDenied = cameraPermission != null && !cameraGranted;

  const glassBtn = useCallback(
    (pressed: boolean) => ({
      backgroundColor: pressed ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.1)",
      borderColor: "rgba(255,255,255,0.14)",
    }),
    []
  );

  const flipCameraFacing = useCallback(() => {
    layoutAnim();
    if (!captureSessionActive) {
      cameraReadyRef.current = false;
    }
    setCameraFacing((f) => (f === "back" ? "front" : "back"));
  }, [captureSessionActive]);

  const flipCameraDuringRecording = useCallback(() => {
    if (captureSessionActive && recordingActiveRef.current && !pendingFlipRef.current) {
      layoutAnim();
      pendingFlipRef.current = true;
      setCameraFacing((f) => (f === "back" ? "front" : "back"));
      return;
    }
    flipCameraFacing();
  }, [captureSessionActive, flipCameraFacing]);

  const doubleTapFlipCameraGesture = useMemo(
    () =>
      Gesture.Tap()
        .numberOfTaps(2)
        .maxDuration(280)
        .onEnd(() => {
          runOnJS(flipCameraDuringRecording)();
        }),
    [flipCameraDuringRecording]
  );

  /** Zoom vertical sur le cadre pendant l’enregistrement (sans déclencher photo). */
  const recordingZoomPanGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(captureSessionActive)
        .minDistance(10)
        .activeOffsetY([-12, 12])
        .failOffsetX([-24, 24])
        .onUpdate((e) => {
          runOnJS(onVideoZoom)(e.translationY);
        })
        .onEnd(() => {
          runOnJS(onVideoRecordEnd)();
        })
        .onFinalize(() => {
          runOnJS(onVideoRecordEnd)();
        }),
    [captureSessionActive, onVideoRecordEnd, onVideoZoom]
  );

  const cameraFrameGestures = useMemo(
    () => Gesture.Exclusive(doubleTapFlipCameraGesture, recordingZoomPanGesture),
    [doubleTapFlipCameraGesture, recordingZoomPanGesture]
  );

  if (!hasMedia && cameraDenied) {
    const showSettingsLink =
      cameraPermission?.status === PermissionStatus.DENIED && cameraPermission?.canAskAgain === false;

    return (
      <SafeAreaView style={styles.captureSafeRoot} edges={["top", "bottom"]}>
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

  /** Aperçu avec piste — même taille / proportions que le viseur caméra ; actions sous l’image. */
  if (isTrackReview) {
    return (
      <View style={[styles.reviewRoot, { backgroundColor: jam.canvas.base }]}>
        <SafeAreaView edges={["top"]} style={styles.reviewSafeTop}>
          <View style={[styles.reviewTopBar, { paddingHorizontal: H_PAD }]}>
            <Pressable
              onPress={() => void returnToTrackPickerKeepingMedia()}
              style={({ pressed }) => [styles.reviewCircleBtn, glassBtn(pressed)]}
              hitSlop={12}
              accessibilityLabel="Changer de musique"
            >
              <Ionicons name="chevron-back" size={28} color={jam.text.primary} />
            </Pressable>
            <Text style={[styles.reviewTopTitle, { color: jam.text.primary }]} numberOfLines={1}>
              Aperçu
            </Text>
            <View style={{ width: 44 }} />
          </View>
        </SafeAreaView>

        <View style={styles.reviewTrackBody}>
          <View style={styles.reviewTrackSpacerTop} />
          <View style={styles.reviewTrackContentBlock}>
            <View
              style={[
                styles.reviewTrackPreviewWrap,
                { paddingHorizontal: cameraLayout.hPad },
              ]}
            >
              <View
                style={[
                  styles.reviewTrackFrame,
                  {
                    width: cameraLayout.camWidth,
                    height: cameraLayout.camHeight,
                    borderRadius: CAMERA_CORNER_RADIUS,
                  },
                ]}
              >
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
                colors={["rgba(0,0,0,0.35)", "transparent"]}
                style={styles.reviewTopGrad}
                pointerEvents="none"
              />

              <Pressable onPress={() => openMusic()} style={styles.reviewMusicChip} hitSlop={8}>
                <Ionicons name="musical-notes" size={17} color="#FFFFFF" />
                <Text style={styles.reviewMusicChipText} numberOfLines={2}>
                  {trackTitle && trackArtist
                    ? `${trackTitle} — ${trackArtist}`
                    : (trackTitle ?? "Son")}
                </Text>
              </Pressable>
              </View>
            </View>

            <View style={styles.reviewTrackFooter}>
              {!trackPreviewUrl ? (
                <Text style={styles.reviewNoPreview}>Pas d’extrait audio pour ce titre</Text>
              ) : null}

              {trackPreviewUrl && trackId ? (
                <Pressable
                  onPress={() => setSnippetSheetOpen(true)}
                  style={({ pressed }) => [styles.chooseSnippetBtn, pressed && { opacity: 0.88 }]}
                  accessibilityLabel="Choisir un extrait audio"
                >
                  <Ionicons name="cut-outline" size={16} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.chooseSnippetBtnText}>
                    {storedSnippet ? "Modifier l’extrait" : "Choisir l’extrait"}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => void goCompose()}
                style={({ pressed }) => [styles.reviewNextGhostOuter, pressed && { opacity: 0.92 }]}
                accessibilityRole="button"
                accessibilityLabel="Suivant"
              >
                <LinearGradient
                  colors={[...jam.uiWarmGradient]}
                  start={jam.uiWarmGradientStart}
                  end={jam.uiWarmGradientEnd}
                  style={styles.reviewNextGhostBorder}
                >
                  <View style={[styles.reviewNextGhostInner, { backgroundColor: jam.canvas.base }]}>
                    <Text style={styles.reviewNextGhostText}>Suivant</Text>
                    <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
                  </View>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
          <View style={[styles.reviewTrackSpacerBottom, { minHeight: reviewFooterPad }]} />
        </View>

        {trackPreviewUrl && trackId ? (
          <AudioSnippetEditorModal
            visible={snippetSheetOpen}
            trackId={trackId}
            title={trackTitle ?? ""}
            artist={trackArtist ?? ""}
            previewUrl={trackPreviewUrl}
            source={storedSnippet?.source ?? "spotify"}
            initialSnippet={storedSnippet}
            mediaDurationSec={mediaKind === "video" ? videoDurationSec : null}
            onClose={() => setSnippetSheetOpen(false)}
            onConfirm={(snippet) => {
              void saveAudioSnippet(snippet);
              setStoredSnippet(snippet);
              snippetSegmentRef.current = {
                startTime: snippet.startTime,
                endTime: snippet.endTime,
              };
              setSnippetSheetOpen(false);
            }}
          />
        ) : null}
      </View>
    );
  }

  /** Média sans piste — photo centrée (inchangée) ; bouton sous l’image. */
  if (isMediaOnly) {
    const reviewBottomInset = Math.max(insets.bottom, 12) + 8;
    return (
      <View style={[styles.reviewRoot, { backgroundColor: jam.canvas.base }]}>
        <SafeAreaView edges={["top"]} style={styles.reviewSafeTop}>
          <View style={[styles.reviewTopBar, { paddingHorizontal: H_PAD }]}>
            <Pressable
              onPress={() => void clearPhoto()}
              style={({ pressed }) => [styles.reviewCircleBtn, glassBtn(pressed)]}
              hitSlop={12}
              accessibilityLabel="Retour"
            >
              <Ionicons name="chevron-back" size={28} color={jam.text.primary} />
            </Pressable>
            <Text style={[styles.reviewTopTitle, { color: jam.text.primary }]} numberOfLines={1}>
              Ta carte
            </Text>
            <View style={{ width: 44 }} />
          </View>
        </SafeAreaView>

        <View style={styles.reviewTrackBody}>
          <View style={styles.reviewTrackPreviewCenter}>
            <View
              style={[
                styles.reviewTrackFrame,
                {
                  width: cameraLayout.camWidth,
                  height: cameraLayout.camHeight,
                  borderRadius: CAMERA_CORNER_RADIUS,
                },
              ]}
            >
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
                <Image source={{ uri: imageUri! }} style={styles.reviewCardImage} resizeMode="cover" />
              )}

              <LinearGradient
                colors={["rgba(0,0,0,0.35)", "transparent"]}
                style={styles.reviewTopGrad}
                pointerEvents="none"
              />
            </View>
          </View>

          <View style={[styles.reviewTrackFooter, { paddingBottom: reviewBottomInset }]}>
            <Pressable
              onPress={() => openMusic()}
              style={({ pressed }) => [styles.reviewNextGhostOuter, pressed && { opacity: 0.92 }]}
              accessibilityRole="button"
              accessibilityLabel="Choisir une musique"
            >
              <LinearGradient
                colors={[...jam.uiWarmGradient]}
                start={jam.uiWarmGradientStart}
                end={jam.uiWarmGradientEnd}
                style={styles.reviewNextGhostBorder}
              >
                <View style={[styles.reviewNextGhostInner, { backgroundColor: jam.canvas.base }]}>
                  <Ionicons name="musical-notes" size={20} color="#FFFFFF" />
                  <Text style={styles.reviewNextGhostText}>Choisir une musique</Text>
                </View>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  const showTodQuestionOverlay =
    createIntent === "tod" && !!todContext && !todContext.done && !!todContext.question;

  const controlsBottomPad = captureBottomPad;

  return (
    <SafeAreaView style={styles.captureSafeRoot} edges={["top"]}>
      <View style={[styles.captureColumn, { backgroundColor: CAPTURE_BG }]}>
        <View
          style={[
            styles.captureHeader,
            { height: HEADER_ROW_H, paddingHorizontal: cameraLayout.hPad },
            captureSessionActive && styles.captureChromeHidden,
          ]}
          pointerEvents={captureSessionActive ? "none" : "auto"}
        >
          <View style={styles.topBarInner}>
            <View style={[styles.topBarSide, styles.topBarSideLeft]} pointerEvents="none" />

            <View style={styles.topBarPillCenter} pointerEvents="box-none">
              <View style={styles.modePillOuter} pointerEvents="auto">
                <Pressable
                  onPress={() => {
                    layoutAnim();
                    setCreateIntent("jam");
                  }}
                  style={styles.modePillHalf}
                >
                  {createIntent === "jam" ? (
                    <LinearGradient
                      colors={[...jam.uiWarmGradient]}
                      start={jam.uiWarmGradientStart}
                      end={jam.uiWarmGradientEnd}
                      style={styles.modePillGradientFill}
                    >
                      <Text style={styles.modePillTextOn}>Jam</Text>
                    </LinearGradient>
                  ) : (
                    <ModePillInactiveFace label="Jam" />
                  )}
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (!todContext || todContext.done) return;
                    layoutAnim();
                    setCreateIntent("tod");
                  }}
                  disabled={!todContext || todContext.done}
                  style={[
                    styles.modePillHalf,
                    (!todContext || todContext.done) && styles.modePillHalfDisabled,
                  ]}
                >
                  {createIntent === "tod" && todContext && !todContext.done ? (
                    <LinearGradient
                      colors={[...jam.uiWarmGradient]}
                      start={jam.uiWarmGradientStart}
                      end={jam.uiWarmGradientEnd}
                      style={styles.modePillGradientFill}
                    >
                      <Text style={styles.modePillTextOn}>TOD</Text>
                    </LinearGradient>
                  ) : (
                    <ModePillInactiveFace label="TOD" />
                  )}
                </Pressable>
              </View>
            </View>

            <View style={[styles.topBarSide, styles.topBarSideRight]}>
              <FrostedOrb
                size={40}
                onPress={() => setCameraFacing((f) => (f === "back" ? "front" : "back"))}
                accessibilityLabel="Changer de caméra"
              >
                <Ionicons name="camera-reverse-outline" size={20} color={CAPTURE_FG} />
              </FrostedOrb>
              <FrostedOrb
                size={40}
                onPress={() => setFlash((f) => (f === "on" ? "off" : "on"))}
                accessibilityLabel={
                  cameraFacing === "front"
                    ? "Flash écran (selfie)"
                    : flash === "on"
                      ? "Flash activé"
                      : "Flash désactivé"
                }
              >
                <Ionicons name={flash === "on" ? "flash" : "flash-off"} size={20} color={CAPTURE_FG} />
              </FrostedOrb>
            </View>
          </View>
        </View>
        <View style={{ height: SPACE_AFTER_HEADER }} />

        <View style={styles.captureBodyFlex}>
          <View style={styles.captureBodySpacer} />
          <View style={styles.cameraPreviewSlot}>
            <GestureDetector gesture={cameraFrameGestures}>
              <View
                style={[
                  styles.cameraFrame,
                  {
                    width: cameraLayout.camWidth,
                    height: cameraLayout.camHeight,
                    borderRadius: CAMERA_CORNER_RADIUS,
                  },
                ]}
                collapsable={false}
              >
                <CameraView
                  style={styles.camera}
                  facing={cameraFacing}
                  mirror={cameraFacing === "front"}
                  flash={cameraFacing === "back" ? flash : "off"}
                  ref={cameraRef}
                  mode="video"
                  mute={false}
                  zoom={cameraZoom}
                  onCameraReady={() => {
                    cameraReadyRef.current = true;
                  }}
                />

                {screenFlashActive ? (
                  <>
                    <View style={styles.screenFlashRing} pointerEvents="none" />
                    <View style={styles.screenFlashFill} pointerEvents="none" />
                  </>
                ) : null}

                {showTodQuestionOverlay ? (
                  <View
                    style={[styles.todQuestionOverlay, captureSessionActive && styles.captureChromeHidden]}
                    pointerEvents="none"
                  >
                    <View style={styles.todQuestionBubble}>
                      <Text style={styles.todQuestionText} numberOfLines={5}>
                        {todContext!.question}
                      </Text>
                    </View>
                  </View>
                ) : null}

                <View style={styles.cameraGestureOverlay} />
              </View>
            </GestureDetector>
          </View>

          <View style={{ height: SPACE_BEFORE_CONTROLS }} />

          <View
            style={[
              styles.controlsBlock,
              { paddingHorizontal: cameraLayout.hPad, paddingBottom: controlsBottomPad },
            ]}
          >
          <View style={styles.bottomActions}>
            <View
              style={[styles.sideCol, captureSessionActive && styles.captureChromeHidden]}
              pointerEvents={captureSessionActive ? "none" : "auto"}
            >
              <FrostedOrb
                size={56}
                onPress={() => void pickFromGallery()}
                accessibilityLabel="Galerie"
              >
                <Ionicons name="images-outline" size={26} color={CAPTURE_FG} />
              </FrostedOrb>
              <Text style={styles.sideLabel}>Galerie</Text>
            </View>

            <GestureDetector gesture={captureShutterGesture}>
              <View style={styles.captureRecordZone}>
                <View style={styles.centerSlot} pointerEvents="box-none">
                  <GestureDetector gesture={shutterTapPhotoGesture}>
                    <Animated.View
                      style={[
                        styles.shutterOuter,
                        isRecording && { transform: [{ scale: recordPulse }] },
                      ]}
                    >
                      <LinearGradient
                        colors={[...jam.uiWarmGradient]}
                        start={jam.uiWarmGradientStart}
                        end={jam.uiWarmGradientEnd}
                        style={StyleSheet.absoluteFillObject}
                      />
                      <View style={styles.shutterBlackInset}>
                        <View style={styles.shutterWhiteBtn}>
                          {shutterBusy ? (
                            <ActivityIndicator color="rgba(0,0,0,0.45)" size="small" />
                          ) : null}
                        </View>
                      </View>
                    </Animated.View>
                  </GestureDetector>
                </View>
              </View>
            </GestureDetector>

            <View
              style={[styles.sideCol, captureSessionActive && styles.captureChromeHidden]}
              pointerEvents={captureSessionActive ? "none" : "auto"}
            >
              <FrostedOrb size={56} onPress={() => openMusic()} accessibilityLabel="Musique">
                <Ionicons name="musical-notes" size={26} color={CAPTURE_FG} />
              </FrostedOrb>
              <Text style={styles.sideLabel}>Musique</Text>
            </View>
          </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  captureSafeRoot: {
    flex: 1,
    backgroundColor: CAPTURE_BG,
  },
  captureColumn: {
    flex: 1,
    backgroundColor: CAPTURE_BG,
  },
  captureHeader: {
    justifyContent: "center",
  },

  topBarInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    position: "relative",
  },
  topBarSide: {
    width: 108,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    zIndex: 10,
    elevation: 10,
  },
  topBarSideLeft: {
    justifyContent: "flex-start",
  },
  topBarSideRight: {
    justifyContent: "flex-end",
    gap: 8,
  },
  topBarPillCenter: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 0,
  },
  modePillOuter: {
    flexDirection: "row",
    height: 32,
    width: "100%",
    maxWidth: 156,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: "rgba(255,255,255,0.1)",
    padding: 2,
  },
  modePillHalf: {
    flex: 1,
    borderRadius: 14,
    overflow: "hidden",
    minHeight: 26,
    position: "relative",
  },
  modePillHalfDisabled: {
    opacity: 0.42,
  },
  modePillGradientFill: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  modePillInactiveFill: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  modePillInactiveVeil: {
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  modePillTextOn: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 12,
    letterSpacing: 0.12,
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowOffset: { width: 0, height: 0.5 },
    textShadowRadius: 3,
  },
  modePillTextInactive: {
    color: "rgba(255,255,255,0.92)",
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 0.12,
    zIndex: 2,
  },

  cameraPreviewSlot: {
    alignItems: "center",
  },
  captureBodyFlex: {
    flex: 1,
    minHeight: 0,
  },
  captureChromeHidden: {
    opacity: 0,
  },
  captureBodySpacer: {
    flex: 1,
    minHeight: 0,
  },
  frostedOrb: {
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: "rgba(255,255,255,0.2)",
  },
  frostedOrbTint: {
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  frostedOrbContent: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },

  cameraFrame: {
    overflow: "hidden",
    backgroundColor: "#000",
    position: "relative",
  },
  screenFlashRing: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 14,
    borderColor: "#FFFFFF",
    borderRadius: CAMERA_CORNER_RADIUS,
    zIndex: 60,
  },
  screenFlashFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: CAMERA_CORNER_RADIUS,
    zIndex: 59,
  },
  camera: { width: "100%", height: "100%" },
  cameraGestureOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
  },

  todQuestionOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingTop: 14,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  todQuestionBubble: {
    maxWidth: "100%",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
  },
  todQuestionText: {
    color: "rgba(255,255,255,0.95)",
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    textAlign: "center",
  },

  controlsBlock: {
    minHeight: 108,
  },
  bottomActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sideCol: {
    width: 88,
    alignItems: "center",
    gap: 6,
  },
  sideLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: -0.1,
    color: "rgba(255,255,255,0.92)",
  },
  centerSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  captureRecordZone: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 108,
  },
  /** Anneau dégradé fin + noir + disque blanc. */
  shutterOuter: {
    width: 92,
    height: 92,
    borderRadius: 46,
    overflow: "hidden",
    position: "relative",
  },
  shutterBlackInset: {
    position: "absolute",
    left: 2,
    right: 2,
    top: 2,
    bottom: 2,
    borderRadius: 44,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterWhiteBtn: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  safe: { flex: 1, backgroundColor: COLORS.background },
  reviewRoot: { flex: 1 },
  reviewSafeTop: { backgroundColor: "transparent" },
  reviewTrackBody: {
    flex: 1,
    minHeight: 0,
  },
  reviewTrackPreviewCenter: {
    flex: 1,
    minHeight: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  /** Aperçu piste : marge haute fixe (réglage visible au pixel près). */
  reviewTrackSpacerTop: {
    height: REVIEW_TRACK_TOP_GAP,
    flexShrink: 0,
  },
  reviewTrackSpacerBottom: {
    flex: 1,
    minHeight: 8,
  },
  reviewTrackContentBlock: {
    alignSelf: "stretch",
  },
  reviewTrackPreviewWrap: {
    alignItems: "center",
  },
  reviewTrackFrame: {
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  reviewTrackFooter: {
    alignSelf: "stretch",
    width: "100%",
    paddingHorizontal: H_PAD,
    paddingTop: 10,
    gap: 10,
    alignItems: "stretch",
  },
  reviewTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  reviewCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  reviewTopTitle: {
    flex: 1,
    textAlign: "center",
    fontWeight: "800",
    fontSize: 16,
    paddingHorizontal: 8,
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
    ...JAM.shadow.soft,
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
    height: 88,
  },
  reviewMusicChip: {
    position: "absolute",
    right: 12,
    top: 14,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    maxWidth: "78%",
    paddingVertical: 4,
    paddingLeft: 4,
    backgroundColor: "transparent",
  },
  reviewMusicChipText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 17,
    flexShrink: 1,
    textShadowColor: "rgba(0,0,0,0.75)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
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
  chooseSnippetBtn: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  chooseSnippetBtnText: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 13,
    fontWeight: "700",
  },
  reviewNextGhostOuter: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 420,
    borderRadius: 999,
  },
  reviewNextGhostBorder: {
    borderRadius: 999,
    padding: 2,
  },
  reviewNextGhostInner: {
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 22,
    gap: 8,
  },
  reviewNextGhostText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: 0.2,
  },

  /** Média seul : CTA plein dégradé (inchangé). */
  reviewNextOuter: {
    borderRadius: 999,
    alignSelf: "stretch",
    overflow: "hidden",
  },
  reviewNextGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 999,
  },
  reviewNextTextDark: {
    color: "#0B0B10",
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
