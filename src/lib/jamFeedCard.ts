import type { JamMusicCardData } from "@/src/features/jam-cards/types";
import { MEDIA_TYPE_VIDEO, POST_KIND_JAM, POST_KIND_TOD } from "@/src/lib/jam/constants";
import { isCreatorAccountType } from "@/src/lib/creatorAccount";
import { buildJamMusicCardData, DEFAULT_JAM_AVATAR } from "@/src/lib/jamCardData";
import type { JamProfileFeedPost } from "@/src/lib/posts";

export function isJamCardFeedPost(post: JamProfileFeedPost | null | undefined): boolean {
  if (!post?.image_url) return false;
  if (post.media_type === "video") return false;
  const kind = post.post_kind ?? POST_KIND_JAM;
  return kind === POST_KIND_JAM || kind === POST_KIND_TOD;
}

export function jamProfileFeedPostToCardData(post: JamProfileFeedPost): JamMusicCardData {
  const rawUser = post.author_username ?? "utilisateur";
  const handle = rawUser.replace(/^@/, "");
  return buildJamMusicCardData(
    {
      id: post.id,
      image_url: post.image_url,
      track_title: post.track_title,
      track_artist: post.track_artist,
      track_cover_url: post.track_cover_url,
      caption: post.caption,
      card_location_city: post.card_location_city,
      card_location_region: post.card_location_region,
      creation_id: post.creation_id,
    },
    {
      displayName: post.author_display_name?.trim() || `@${handle}`,
      handle,
      avatarUrl: post.author_avatar_url ?? DEFAULT_JAM_AVATAR,
      isCreator: isCreatorAccountType(post.author_account_type),
      creatorBadgeLevel: post.author_creator_badge_level ?? 0,
    }
  );
}
