import { PersonAvatar } from "@/src/components/PersonAvatar";
import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { TodViewerModal } from "@/src/components/tod/TodViewerModal";
import {
  fetchUserTodPostToday,
  hasMyTodCompletedToday,
  type MyTodaysJamRow,
} from "@/src/lib/posts";
import { hasViewedUserTodToday, markUserTodViewed } from "@/src/lib/todViewed";
import { JAM } from "@/src/theme/jamTokens";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";

const BRAND = [...PASTEL_GRADIENT] as [string, string, string, string];
const RING_PAD = 2;

type Props = {
  userId: string;
  uri: string | null | undefined;
  size?: number;
  /** Mon propre profil : anneau si TOD posté, tap → édition (pas de viewer). */
  isSelf?: boolean;
  style?: ViewStyle;
  onViewed?: () => void;
};

export function TodStoryAvatar({
  userId,
  uri,
  size = 40,
  isSelf = false,
  style,
  onViewed,
}: Props) {
  const [showRing, setShowRing] = useState(false);
  const [todPost, setTodPost] = useState<MyTodaysJamRow | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId) {
      setShowRing(false);
      setTodPost(null);
      return;
    }

    if (isSelf) {
      const done = await hasMyTodCompletedToday();
      setShowRing(done);
      setTodPost(null);
      return;
    }

    const post = await fetchUserTodPostToday(userId);
    if (!post) {
      setShowRing(false);
      setTodPost(null);
      return;
    }

    const viewed = await hasViewedUserTodToday(userId);
    setTodPost(post);
    setShowRing(!viewed);
  }, [userId, isSelf]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  async function onPress() {
    if (!userId) return;

    if (isSelf) {
      router.push("/profile-edit");
      return;
    }

    if (showRing && todPost) {
      setViewerOpen(true);
      await markUserTodViewed(userId);
      setShowRing(false);
      onViewed?.();
      return;
    }

    router.push(`/user/${userId}`);
  }

  function closeViewer() {
    setViewerOpen(false);
    void refresh();
  }

  const innerSize = size;
  const outerSize = showRing ? size + RING_PAD * 2 : size;

  const avatar = <PersonAvatar uri={uri} size={innerSize} />;

  return (
    <>
      <Pressable
        onPress={() => void onPress()}
        style={({ pressed }) => [style, pressed && { opacity: 0.88 }]}
        accessibilityRole="button"
        accessibilityLabel={
          showRing ? "Voir le Jam du jour" : isSelf ? "Modifier le profil" : "Voir le profil"
        }
      >
        {showRing ? (
          <LinearGradient
            colors={BRAND}
            start={JAM.gradientStart}
            end={JAM.gradientEnd}
            style={[
              styles.ring,
              {
                width: outerSize,
                height: outerSize,
                borderRadius: outerSize / 2,
                padding: RING_PAD,
              },
            ]}
          >
            <View
              style={[
                styles.ringInner,
                {
                  borderRadius: innerSize / 2,
                  backgroundColor: "#000",
                },
              ]}
            >
              {avatar}
            </View>
          </LinearGradient>
        ) : (
          <View style={{ width: outerSize, height: outerSize, alignItems: "center", justifyContent: "center" }}>
            {avatar}
          </View>
        )}
      </Pressable>

      {!isSelf ? (
        <TodViewerModal visible={viewerOpen} post={todPost} onClose={closeViewer} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  ring: {
    alignItems: "center",
    justifyContent: "center",
  },
  ringInner: {
    flex: 1,
    width: "100%",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
