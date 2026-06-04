import type { JamMusicCardData } from "@/src/features/jam-cards/types";
import { JamCardBackFeed, type JamCardBackFeedChrome } from "@/src/features/jam-cards/components/JamCardBackFeed";
import React, { useMemo } from "react";

/**
 * Dos « fil » complet (pochette, titre, bookmark + compteur, cœur + j’aime, commentaires,
 * tri « Plus récents », composer, partage) — rendu par {@link JamCardBackFeed}.
 *
 * Branche ce composant dans la face « dos » de la carte (sans flip 3D).
 */
export type CardBackContentProps = {
  /** Données carte (aligné `MusicCard` / `JamMusicCardData`). */
  post: JamMusicCardData;
  /**
   * Réservé : les commentaires sont chargés dans `JamCardBackFeed` via `postId`.
   * Quand le parent pilotera une liste, étendre `JamCardBackFeed` puis brancher ici.
   */
  comments?: unknown;
  likeCount: number;
  liked: boolean;
  onLike: () => void;
  onShare: () => void;
  trackSaveCount: number;
  feedSaveTrack: JamCardBackFeedChrome["feedSaveTrack"];
  currentUserId: string | null;
  currentUserAvatarUrl: string;
  /** Id post Supabase pour fetch commentaires (aperçu sans post : `null`). */
  postId?: string | null;
  onFlipBack: () => void;
  slotSize?: { width: number; height: number };
  /** Après envoi d’un commentaire réussi (rechargement liste inclus). */
  onSubmitComment?: () => void;
};

export function CardBackContent({
  post,
  comments: _comments,
  likeCount,
  liked,
  onLike,
  onShare,
  trackSaveCount,
  feedSaveTrack,
  currentUserId,
  currentUserAvatarUrl,
  postId,
  onFlipBack,
  slotSize,
  onSubmitComment,
}: CardBackContentProps) {
  const chrome = useMemo(
    (): JamCardBackFeedChrome => ({
      postId: postId ?? post.id,
      currentUserId,
      currentUserAvatarUrl,
      likeCount,
      liked,
      onToggleLike: onLike,
      onShare,
      trackSaveCount,
      feedSaveTrack,
    }),
    [
      post.id,
      postId,
      currentUserId,
      currentUserAvatarUrl,
      likeCount,
      liked,
      onLike,
      onShare,
      trackSaveCount,
      feedSaveTrack,
    ]
  );

  return (
    <JamCardBackFeed
      data={post}
      onBack={onFlipBack}
      chrome={chrome}
      slotSize={slotSize}
      onCommentPosted={onSubmitComment}
    />
  );
}
