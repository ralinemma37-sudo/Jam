import { supabase } from "@/src/lib/supabase";

export async function publishPost(params: {
  imagePath: string;
  caption?: string | null;

  track_id?: string | null;
  track_title?: string | null;
  track_artist?: string | null;
  track_preview_url?: string | null;
}) {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("posts")
    .insert({
      user_id: user.id,
      image_path: params.imagePath,
      caption: params.caption ?? null,

      track_id: params.track_id ?? null,
      track_title: params.track_title ?? null,
      track_artist: params.track_artist ?? null,
      track_preview_url: params.track_preview_url ?? null,

      expires_at: expiresAt,

      // ✅ si tu as bien fait le SQL des colonnes
      is_kept: false,
      is_archived: false,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  // ❌ IMPORTANT : PAS d’auto-save dans saved_posts ici

  return data.id as string;
}
