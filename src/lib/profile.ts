import { supabase } from "@/src/lib/supabase";

export async function getOrCreateProfile() {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;

  if (!user) throw new Error("User non connecté");

  // 1. tenter de lire
  const { data: existing, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (readError) throw readError;

  if (existing) return existing;

  // 2. créer si absent
  const usernameFallback = "jam_" + user.id.slice(0, 6);

  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .insert({
      id: user.id,
      username: usernameFallback,
      display_name: user.email?.split("@")[0] ?? "Jam",
    })
    .select()
    .single();

  if (insertError) throw insertError;

  return created;
}
