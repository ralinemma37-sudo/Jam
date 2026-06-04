import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { getDailyQuestionForDateKey, getLocalDateKey } from "@/src/lib/jam/todQuestions";
import { MEDIA_TYPE_VIDEO } from "@/src/lib/jam/constants";
import { fetchMyTodaysTodPost, fetchUserTodPostToday, type MyTodaysJamRow } from "@/src/lib/posts";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { ResizeMode, Video } from "expo-av";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];

type Props = {
  userId: string;
  isSelf?: boolean;
};

/** Bloc TOD du jour sur la page profil (toujours visible ici une fois posté). */
export function ProfileTodSection({ userId, isSelf = false }: Props) {
  const [post, setPost] = useState<MyTodaysJamRow | null>(null);

  const load = useCallback(async () => {
    if (!userId) {
      setPost(null);
      return;
    }
    const row = isSelf ? await fetchMyTodaysTodPost() : await fetchUserTodPostToday(userId);
    setPost(row);
  }, [userId, isSelf]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!post) return null;

  const question = getDailyQuestionForDateKey(getLocalDateKey()).text;
  const isVideo = post.media_type === MEDIA_TYPE_VIDEO;

  return (
    <View style={styles.wrap}>
      <LinearGradient colors={BRAND} start={JAM.gradientStart} end={JAM.gradientEnd} style={styles.labelGrad}>
        <Text style={styles.label}>Jam du jour</Text>
      </LinearGradient>
      <Text style={styles.question}>{question}</Text>
      <View style={styles.mediaCard}>
        {isVideo && post.image_url ? (
          <Video
            source={{ uri: post.image_url }}
            style={styles.media}
            resizeMode={ResizeMode.COVER}
            shouldPlay={false}
            isLooping
            useNativeControls
          />
        ) : post.image_url ? (
          <Image source={{ uri: post.image_url }} style={styles.media} contentFit="cover" />
        ) : (
          <View style={[styles.media, styles.mediaPh]}>
            <Ionicons name="image-outline" size={32} color="rgba(255,255,255,0.3)" />
          </View>
        )}
      </View>
      {post.caption ? <Text style={styles.caption}>{post.caption}</Text> : null}
      {post.track_title ? (
        <Text style={styles.track} numberOfLines={1}>
          {post.track_title}
          {post.track_artist ? ` · ${post.track_artist}` : ""}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    marginBottom: 20,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.hairline,
  },
  labelGrad: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
  },
  label: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 11,
    letterSpacing: 0.3,
  },
  question: {
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 12,
  },
  mediaCard: {
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#0a0a0c",
  },
  media: {
    width: "100%",
    aspectRatio: 4 / 5,
    maxHeight: 320,
  },
  mediaPh: {
    alignItems: "center",
    justifyContent: "center",
  },
  caption: {
    marginTop: 10,
    color: JAM.text.secondary,
    fontWeight: "600",
    fontSize: 14,
    lineHeight: 20,
  },
  track: {
    marginTop: 8,
    color: JAM.text.primary,
    fontWeight: "800",
    fontSize: 13,
  },
});
