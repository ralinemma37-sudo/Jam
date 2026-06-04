import { supabase } from "@/src/lib/supabase";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";

export async function uploadPostImage(params: { userId: string; imageUri: string }) {
  const { userId, imageUri } = params;

  // 1) compresser / resize (évite timeouts)
  const manipulated = await ImageManipulator.manipulateAsync(
    imageUri,
    [{ resize: { width: 1080 } }],
    { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG }
  );

  // 2) récupérer la session (obligatoire pour Storage RLS)
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("Session expirée, reconnecte-toi");

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error("ENV Supabase manquante");

  const filename = `${Date.now()}-${Math.random().toString(16).slice(2)}.jpg`;
  const path = `${userId}/${filename}`;

  const uploadUrl = `${supabaseUrl}/storage/v1/object/posts/${path}`;

  const res = await FileSystem.uploadAsync(uploadUrl, manipulated.uri, {
    httpMethod: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: anonKey,
      "Content-Type": "image/jpeg",
    },
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Upload échoué (${res.status}) : ${res.body?.slice(0, 200) ?? ""}`);
  }

  return path;
}

export async function uploadPostVideo(params: { userId: string; videoUri: string }) {
  const { userId, videoUri } = params;

  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("Session expirée, reconnecte-toi");

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error("ENV Supabase manquante");

  const filename = `${Date.now()}-${Math.random().toString(16).slice(2)}.mp4`;
  const path = `${userId}/${filename}`;

  const uploadUrl = `${supabaseUrl}/storage/v1/object/posts/${path}`;

  const res = await FileSystem.uploadAsync(uploadUrl, videoUri, {
    httpMethod: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: anonKey,
      "Content-Type": "video/mp4",
    },
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Upload vidéo échoué (${res.status}) : ${res.body?.slice(0, 200) ?? ""}`);
  }

  return path;
}

const CREATIONS_BUCKET = "creations";

export async function uploadCreationAudio(params: {
  userId: string;
  audioUri: string;
  mimeType: string;
  extension: string;
}) {
  const { userId, audioUri, mimeType, extension } = params;

  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("Session expirée, reconnecte-toi");

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error("ENV Supabase manquante");

  const filename = `${Date.now()}-${Math.random().toString(16).slice(2)}.${extension}`;
  const path = `${userId}/audio/${filename}`;
  const uploadUrl = `${supabaseUrl}/storage/v1/object/${CREATIONS_BUCKET}/${path}`;

  const res = await FileSystem.uploadAsync(uploadUrl, audioUri, {
    httpMethod: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: anonKey,
      "Content-Type": mimeType,
    },
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Upload audio échoué (${res.status}) : ${res.body?.slice(0, 200) ?? ""}`);
  }

  return path;
}

export async function uploadCreationCover(params: { userId: string; imageUri: string }) {
  const { userId, imageUri } = params;

  const manipulated = await ImageManipulator.manipulateAsync(
    imageUri,
    [{ resize: { width: 800 } }],
    { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
  );

  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("Session expirée, reconnecte-toi");

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error("ENV Supabase manquante");

  const filename = `${Date.now()}-${Math.random().toString(16).slice(2)}.jpg`;
  const path = `${userId}/covers/${filename}`;
  const uploadUrl = `${supabaseUrl}/storage/v1/object/${CREATIONS_BUCKET}/${path}`;

  const res = await FileSystem.uploadAsync(uploadUrl, manipulated.uri, {
    httpMethod: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: anonKey,
      "Content-Type": "image/jpeg",
    },
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Upload cover échoué (${res.status}) : ${res.body?.slice(0, 200) ?? ""}`);
  }

  return path;
}
