import type { JamMenuAnchor } from "@/src/components/JamContextMenu";
import { MusicCard } from "@/src/features/jam-cards/components/MusicCard";
import type { JamCardBackFeedChrome } from "@/src/features/jam-cards/components/JamCardBackFeed";
import { isJamCardFeedPost, jamProfileFeedPostToCardData } from "@/src/lib/jamFeedCard";
import type { JamProfileFeedPost } from "@/src/lib/posts";
import { JAM } from "@/src/theme/colors";
import { router } from "expo-router";
import React, { useMemo } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";

const SIDE_PADDING = 10;
/** Petit écart sous la barre « Mes cartes » — volontairement serré pour remonter la carte. */
const CARD_TOP_OFFSET = 4;
const BOTTOM_SPACE = 0;

type Props = {
  post: JamProfileFeedPost;
  safeTop: number;
  safeBottom: number;
  cellHeight: number;
  currentUserId: string | null;
  viewerAvatarUrl: string;
  likeCount: number;
  liked: boolean;
  trackSaved: boolean;
  onToggleLike: () => void;
  onPressShare: () => void;
  onToggleSaveTrack: () => void;
  onOwnPostMenuPress?: (anchor: JamMenuAnchor) => void;
};

export function ProfileJamFeedCell({
  post,
  safeTop,
  safeBottom,
  cellHeight,
  currentUserId,
  viewerAvatarUrl,
  likeCount,
  liked,
  trackSaved,
  onToggleLike,
  onPressShare,
  onToggleSaveTrack,
  onOwnPostMenuPress,
}: Props) {
  const { width: winW } = useWindowDimensions();

  const jamData = useMemo(() => jamProfileFeedPostToCardData(post), [post]);

  const feedBackChrome: JamCardBackFeedChrome = useMemo(
    () => ({
      postId: post.id,
      currentUserId,
      currentUserAvatarUrl: viewerAvatarUrl,
      likeCount,
      liked,
      onToggleLike,
      onShare: onPressShare,
      trackSaveCount: 0,
      feedSaveTrack:
        post.track_id != null && post.track_id.length > 0
          ? { saved: trackSaved, onPress: onToggleSaveTrack }
          : null,
    }),
    [
      post.id,
      post.track_id,
      currentUserId,
      viewerAvatarUrl,
      likeCount,
      liked,
      onToggleLike,
      onPressShare,
      trackSaved,
      onToggleSaveTrack,
    ]
  );

  if (!isJamCardFeedPost(post)) {
    return <View style={[styles.screen, { height: cellHeight }]} />;
  }

  const padT = safeTop + CARD_TOP_OFFSET;
  const padB = Math.max(0, safeBottom + BOTTOM_SPACE - 8);
  const musicH = Math.max(280, cellHeight - padT - padB);
  const musicW = winW - SIDE_PADDING * 2;

  return (
    <View style={styles.screen}>
      <View style={[styles.cardWrap, { paddingTop: padT, paddingBottom: padB, paddingHorizontal: SIDE_PADDING }]}>
        <View style={styles.jamCardShell}>
          <MusicCard
            data={jamData}
            width={musicW}
            height={musicH}
            frontVariant="minimal"
            layout="rounded"
            previewChrome="center"
            previewAudioKey={post.track_preview_url ? `feed-${post.id}` : null}
            previewAudioUrl={post.track_preview_url}
            onAuthorPress={() => {
              if (post.user_id) router.push(`/user/${post.user_id}`);
            }}
            cardBackVariant="feed"
            feedBackChrome={feedBackChrome}
            onOwnPostMenuPress={onOwnPostMenuPress}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: JAM.canvas.sunken },
  cardWrap: { flex: 1 },
  jamCardShell: {
    flex: 1,
    position: "relative",
    alignItems: "stretch",
    justifyContent: "center",
    overflow: "visible",
  },
});
