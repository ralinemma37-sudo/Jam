import {
  extensionForCreationAudioUri,
  mimeForCreationAudioUri,
  type CreationStatus,
  validateCreationAudioUri,
  validateCreationTitle,
} from "@/src/lib/creationsValidation";
import { isCreatorAccountType } from "@/src/lib/creatorAccount";
import { uploadCreationAudio, uploadCreationCover } from "@/src/lib/storageUpload";
import { supabase } from "@/src/lib/supabase";

export type CreatorCreationRow = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  audio_path: string;
  cover_path: string | null;
  status: CreationStatus;
  total_reactions_count: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

export type CreatorCreationView = CreatorCreationRow & {
  audio_url: string | null;
  cover_url: string | null;
};

const CREATIONS_BUCKET = "creations";

async function signCreationPath(path: string | null | undefined, ttl = 60 * 60): Promise<string | null> {
  if (!path?.trim()) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const { data, error } = await supabase.storage.from(CREATIONS_BUCKET).createSignedUrl(path, ttl);
  if (error) return null;
  return data?.signedUrl ?? null;
}

export async function enrichCreations(rows: CreatorCreationRow[]): Promise<CreatorCreationView[]> {
  return Promise.all(
    rows.map(async (r) => ({
      ...r,
      audio_url: await signCreationPath(r.audio_path),
      cover_url: await signCreationPath(r.cover_path),
    }))
  );
}

/** Créations publiées d’un profil (lecture publique authentifiée). */
export async function fetchPublishedCreationsForUser(userId: string): Promise<CreatorCreationView[]> {
  const { data, error } = await supabase
    .from("creator_creations")
    .select(
      "id,user_id,title,description,audio_path,cover_path,status,total_reactions_count,created_at,updated_at,published_at"
    )
    .eq("user_id", userId)
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false });

  if (error) throw new Error(error.message);
  return enrichCreations((data ?? []) as CreatorCreationRow[]);
}

/** Toutes les créations du créateur connecté (brouillons inclus). */
export async function fetchMyCreations(): Promise<CreatorCreationView[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const accountType = await supabase
    .from("profiles")
    .select("account_type")
    .eq("id", user.id)
    .single();

  if (accountType.error?.message?.includes("account_type")) {
    throw new Error(
      "Compte créateur indisponible : exécute supabase/migrations/20260421_creator_accounts.sql sur ton projet Supabase."
    );
  }
  if (accountType.error) throw new Error(accountType.error.message);

  if (!isCreatorAccountType(accountType.data?.account_type)) {
    throw new Error("Compte créateur requis pour gérer des créations.");
  }

  const { data, error } = await supabase
    .from("creator_creations")
    .select(
      "id,user_id,title,description,audio_path,cover_path,status,total_reactions_count,created_at,updated_at,published_at"
    )
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) throw new Error(error.message);
  return enrichCreations((data ?? []) as CreatorCreationRow[]);
}

/** Créations publiées du créateur connecté (sélection sur une carte). */
export async function fetchMyPublishedCreationsForCardPicker(): Promise<CreatorCreationView[]> {
  const all = await fetchMyCreations();
  return all.filter((c) => c.status === "published");
}

export async function fetchCreationById(creationId: string): Promise<CreatorCreationView | null> {
  const { data, error } = await supabase
    .from("creator_creations")
    .select(
      "id,user_id,title,description,audio_path,cover_path,status,total_reactions_count,created_at,updated_at,published_at"
    )
    .eq("id", creationId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  const [view] = await enrichCreations([data as CreatorCreationRow]);
  return view ?? null;
}

export type UpsertCreationInput = {
  title: string;
  description?: string | null;
  audioUri: string;
  coverUri?: string | null;
  status: CreationStatus;
};

export async function createCreatorCreation(input: UpsertCreationInput): Promise<CreatorCreationView> {
  const titleErr = validateCreationTitle(input.title);
  if (titleErr) throw new Error(titleErr);
  const audioErr = validateCreationAudioUri(input.audioUri);
  if (audioErr) throw new Error(audioErr);

  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const audioPath = await uploadCreationAudio({
    userId: user.id,
    audioUri: input.audioUri,
    mimeType: mimeForCreationAudioUri(input.audioUri),
    extension: extensionForCreationAudioUri(input.audioUri),
  });

  let coverPath: string | null = null;
  if (input.coverUri?.trim()) {
    coverPath = await uploadCreationCover({ userId: user.id, imageUri: input.coverUri.trim() });
  }

  const { data, error } = await supabase
    .from("creator_creations")
    .insert({
      user_id: user.id,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      audio_path: audioPath,
      cover_path: coverPath,
      status: input.status,
    })
    .select(
      "id,user_id,title,description,audio_path,cover_path,status,total_reactions_count,created_at,updated_at,published_at"
    )
    .single();

  if (error) throw new Error(error.message);
  const [view] = await enrichCreations([data as CreatorCreationRow]);
  if (!view) throw new Error("Création enregistrée mais introuvable.");
  return view;
}

export type UpdateCreationInput = {
  creationId: string;
  title?: string;
  description?: string | null;
  audioUri?: string | null;
  coverUri?: string | null;
  clearCover?: boolean;
  status?: CreationStatus;
};

export async function updateCreatorCreation(input: UpdateCreationInput): Promise<CreatorCreationView> {
  const patch: Record<string, unknown> = {};

  if (input.title != null) {
    const titleErr = validateCreationTitle(input.title);
    if (titleErr) throw new Error(titleErr);
    patch.title = input.title.trim();
  }
  if (input.description !== undefined) {
    patch.description = input.description?.trim() || null;
  }
  if (input.status != null) {
    patch.status = input.status;
  }

  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  if (input.audioUri?.trim()) {
    const audioErr = validateCreationAudioUri(input.audioUri);
    if (audioErr) throw new Error(audioErr);
    patch.audio_path = await uploadCreationAudio({
      userId: user.id,
      audioUri: input.audioUri,
      mimeType: mimeForCreationAudioUri(input.audioUri),
      extension: extensionForCreationAudioUri(input.audioUri),
    });
  }

  if (input.clearCover) {
    patch.cover_path = null;
  } else if (input.coverUri?.trim()) {
    patch.cover_path = await uploadCreationCover({ userId: user.id, imageUri: input.coverUri.trim() });
  }

  const { data, error } = await supabase
    .from("creator_creations")
    .update(patch)
    .eq("id", input.creationId)
    .eq("user_id", user.id)
    .select(
      "id,user_id,title,description,audio_path,cover_path,status,total_reactions_count,created_at,updated_at,published_at"
    )
    .single();

  if (error) throw new Error(error.message);
  const [view] = await enrichCreations([data as CreatorCreationRow]);
  if (!view) throw new Error("Mise à jour impossible.");
  return view;
}

export async function deleteCreatorCreation(creationId: string): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error } = await supabase
    .from("creator_creations")
    .delete()
    .eq("id", creationId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
}

/** Associe une création publiée à un post (carte) — le post doit appartenir au même utilisateur. */
export async function linkCreationToPost(postId: string, creationId: string | null): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { error } = await supabase
    .from("posts")
    .update({ creation_id: creationId })
    .eq("id", postId)
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
}
