import { getDailyQuestionForDateKey, getLocalDateKey } from "@/src/lib/jam/todQuestions";
import type { MyTodaysJamRow } from "@/src/lib/posts";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { ResizeMode, Video } from "expo-av";
import { Image } from "expo-image";
import React, { useEffect, useRef } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MEDIA_TYPE_VIDEO } from "@/src/lib/jam/constants";

type Props = {
  visible: boolean;
  post: MyTodaysJamRow | null;
  authorLabel?: string;
  onClose: () => void;
};

export function TodViewerModal({ visible, post, authorLabel, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const videoRef = useRef<Video>(null);

  const question = getDailyQuestionForDateKey(getLocalDateKey()).text;
  const isVideo = post?.media_type === MEDIA_TYPE_VIDEO;

  useEffect(() => {
    if (!visible) {
      void videoRef.current?.stopAsync().catch(() => {});
    }
  }, [visible]);

  if (!post) return null;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} hitSlop={14} style={({ pressed }) => pressed && { opacity: 0.8 }}>
            <Ionicons name="close" size={30} color="#fff" />
          </Pressable>
          <View style={styles.topMid}>
            {authorLabel ? (
              <Text style={styles.author} numberOfLines={1}>
                {authorLabel}
              </Text>
            ) : null}
            <Text style={styles.badge}>Jam du jour</Text>
          </View>
          <View style={{ width: 30 }} />
        </View>

        <Text style={styles.question}>{question}</Text>

        <View style={[styles.mediaWrap, { width: width - 32, maxHeight: height * 0.52 }]}>
          {isVideo && post.image_url ? (
            <Video
              ref={videoRef}
              source={{ uri: post.image_url }}
              style={styles.media}
              resizeMode={ResizeMode.COVER}
              shouldPlay
              isLooping
              useNativeControls
            />
          ) : post.image_url ? (
            <Image source={{ uri: post.image_url }} style={styles.media} contentFit="cover" />
          ) : (
            <View style={[styles.media, styles.mediaPlaceholder]}>
              <Ionicons name="image-outline" size={40} color="rgba(255,255,255,0.35)" />
            </View>
          )}
        </View>

        {post.caption ? (
          <Text style={styles.caption} numberOfLines={4}>
            {post.caption}
          </Text>
        ) : null}

        {post.track_title ? (
          <View style={styles.trackRow}>
            <Ionicons name="musical-note" size={16} color="#FF4FDB" />
            <Text style={styles.track} numberOfLines={1}>
              {post.track_title}
              {post.track_artist ? ` · ${post.track_artist}` : ""}
            </Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.94)",
    paddingHorizontal: 16,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  topMid: { flex: 1, alignItems: "center" },
  author: { color: JAM.text.primary, fontWeight: "900", fontSize: 16 },
  badge: {
    marginTop: 2,
    color: JAM.text.secondary,
    fontWeight: "700",
    fontSize: 12,
  },
  question: {
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 17,
    lineHeight: 24,
    textAlign: "center",
    marginBottom: 16,
  },
  mediaWrap: {
    alignSelf: "center",
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#111",
  },
  media: {
    width: "100%",
    aspectRatio: 3 / 4,
    maxHeight: 480,
  },
  mediaPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  caption: {
    marginTop: 14,
    color: JAM.text.secondary,
    fontWeight: "600",
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
  trackRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 8,
  },
  track: {
    flex: 1,
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 14,
  },
});
