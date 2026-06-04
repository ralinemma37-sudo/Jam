import { supabase } from "@/src/lib/supabase";

/** Message d’aide si les tables messagerie n’existent pas encore sur Supabase. */
export function messagingTablesMissingHint(err: unknown): string | null {
  const msg = String((err as { message?: string })?.message ?? err ?? "");
  if (
    /could not find the table|schema cache|42P01|relation.*does not exist/i.test(msg)
  ) {
    return (
      "Les tables de messagerie n’existent pas encore sur Supabase.\n\n" +
      "1) Ouvre ton projet sur supabase.com\n" +
      "2) SQL Editor → New query\n" +
      "3) Colle tout le contenu du fichier :\n   supabase/migrations/20260402_messaging.sql\n" +
      "4) Run\n\n" +
      "Ensuite réessaie (parfois attendre ~1 min pour le cache schéma)."
    );
  }
  return null;
}

/** URL affichable ou null (silhouette côté UI avec PersonAvatar). */
async function resolveAvatarUrl(raw: string | null | undefined): Promise<string | null> {
  try {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;

    const { data, error } = await supabase.storage
      .from("avatars")
      .createSignedUrl(raw, 60 * 60 * 24);

    if (error) return null;
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

export type ConversationListItem = {
  id: string;
  otherUserId: string;
  otherDisplayName: string;
  otherUsername: string;
  otherAvatarUrl: string | null;
  lastMessage: string;
  lastMessageAt: string;
  unread: boolean;
  /** Nombre approximatif pour badge (1 si non lu). */
  unreadCount: number;
  participantCount: number;
  /** Plus de 2 participants dans la conversation. */
  isGroup: boolean;
};

export type ChatMessage = {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

export type ProfileSearchRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  avatarDisplayUrl: string | null;
};

/** Conversation DM 1:1 existante entre deux utilisateurs, ou null. */
export async function findExistingDmConversation(
  myUserId: string,
  otherUserId: string
): Promise<string | null> {
  const { data: mine, error: e1 } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", myUserId);

  if (e1) throw new Error(e1.message);
  const myConvIds = [...new Set((mine ?? []).map((r: { conversation_id: string }) => r.conversation_id))];
  if (myConvIds.length === 0) return null;

  const { data: theirs, error: e2 } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", otherUserId)
    .in("conversation_id", myConvIds);

  if (e2) throw new Error(e2.message);
  const candidateIds = [...new Set((theirs ?? []).map((r: { conversation_id: string }) => r.conversation_id))];

  for (const cid of candidateIds) {
    const { count, error: e3 } = await supabase
      .from("conversation_participants")
      .select("*", { count: "exact", head: true })
      .eq("conversation_id", cid);

    if (e3) continue;
    if ((count ?? 0) === 2) return cid;
  }

  return null;
}

export async function getOrCreateDmConversation(
  myUserId: string,
  otherUserId: string
): Promise<string> {
  if (myUserId === otherUserId) throw new Error("Impossible de discuter avec soi-même");

  const existing = await findExistingDmConversation(myUserId, otherUserId);
  if (existing) return existing;

  const { data: conv, error: cErr } = await supabase
    .from("conversations")
    .insert({ created_by: myUserId })
    .select("id")
    .single();

  if (cErr) throw new Error(cErr.message);
  const convId = (conv as { id: string }).id;

  // Deux requêtes : une seule INSERT multi-lignes fait échouer la 2e ligne RLS
  // (conv_has_participant ne « voit » pas encore la 1re ligne dans la même commande).
  const { error: p1 } = await supabase.from("conversation_participants").insert({
    conversation_id: convId,
    user_id: myUserId,
  });
  if (p1) throw new Error(p1.message);

  const { error: p2 } = await supabase.from("conversation_participants").insert({
    conversation_id: convId,
    user_id: otherUserId,
  });
  if (p2) throw new Error(p2.message);

  return convId;
}

export async function fetchMyConversations(myUserId: string): Promise<ConversationListItem[]> {
  const { data: parts, error } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", myUserId);

  if (error) throw new Error(error.message);

  const convIds = [...new Set((parts ?? []).map((r: { conversation_id: string }) => r.conversation_id))];
  if (convIds.length === 0) return [];

  const { data: allParts, error: ep } = await supabase
    .from("conversation_participants")
    .select("conversation_id, user_id")
    .in("conversation_id", convIds);

  if (ep) throw new Error(ep.message);

  const participantsByConv = new Map<string, string[]>();
  for (const row of allParts ?? []) {
    const r = row as { conversation_id: string; user_id: string };
    const arr = participantsByConv.get(r.conversation_id) ?? [];
    arr.push(r.user_id);
    participantsByConv.set(r.conversation_id, arr);
  }

  const { data: allMsgs, error: em } = await supabase
    .from("messages")
    .select("conversation_id, content, created_at, sender_id")
    .in("conversation_id", convIds)
    .order("created_at", { ascending: false });

  if (em) throw new Error(em.message);

  const lastByConv = new Map<string, { content: string; created_at: string; sender_id: string }>();
  for (const m of allMsgs ?? []) {
    const row = m as {
      conversation_id: string;
      content: string;
      created_at: string;
      sender_id: string;
    };
    if (!lastByConv.has(row.conversation_id)) {
      lastByConv.set(row.conversation_id, {
        content: row.content,
        created_at: row.created_at,
        sender_id: row.sender_id,
      });
    }
  }

  const allOtherUserIds = new Set<string>();
  for (const cid of convIds) {
    const members = participantsByConv.get(cid) ?? [];
    for (const uid of members) {
      if (uid !== myUserId) allOtherUserIds.add(uid);
    }
  }
  const otherIds = [...allOtherUserIds];
  const profileMap = new Map<string, { username: string | null; display_name: string | null; avatar_url: string | null }>();

  if (otherIds.length > 0) {
    const { data: profs, error: prErr } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .in("id", otherIds);

    if (!prErr && profs) {
      for (const p of profs as any[]) {
        profileMap.set(p.id, {
          username: p.username ?? null,
          display_name: p.display_name ?? null,
          avatar_url: p.avatar_url ?? null,
        });
      }
    }
  }

  const out: ConversationListItem[] = [];

  for (const convId of convIds) {
    const members = participantsByConv.get(convId) ?? [];
    const participantCount = members.length;
    if (participantCount < 2) continue;

    const others = members.filter((uid) => uid !== myUserId);
    if (others.length === 0) continue;

    const isGroup = participantCount > 2;
    const primaryOtherId = others[0]!;

    const pr = profileMap.get(primaryOtherId);
    const label = isGroup
      ? `Groupe · ${participantCount}`
      : ((pr?.display_name?.trim() || pr?.username || "Utilisateur") as string);
    const last = lastByConv.get(convId);
    const unread = last ? last.sender_id !== myUserId : false;

    out.push({
      id: convId,
      otherUserId: primaryOtherId,
      otherDisplayName: label,
      otherUsername: isGroup ? "" : pr?.username ?? "",
      otherAvatarUrl: isGroup ? null : await resolveAvatarUrl(pr?.avatar_url),
      lastMessage: last?.content ?? "",
      lastMessageAt: last?.created_at ?? new Date(0).toISOString(),
      unread,
      unreadCount: unread ? 1 : 0,
      participantCount,
      isGroup,
    });
  }

  out.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  return out;
}

export async function fetchMessages(conversationId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from("messages")
    .select("id, sender_id, content, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as ChatMessage[];
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  content: string
): Promise<void> {
  const trimmed = content.trim();
  if (!trimmed) return;

  const { error } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: senderId,
    content: trimmed,
  });

  if (error) throw new Error(error.message);
}

export async function searchProfilesForMessaging(
  myUserId: string,
  query: string
): Promise<ProfileSearchRow[]> {
  const t = query.trim().toLowerCase();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url")
    .neq("id", myUserId)
    .order("username", { ascending: true })
    .limit(120);

  if (error) throw new Error(error.message);

  let list = (data ?? []) as any[];
  if (t.length > 0) {
    list = list.filter(
      (p) =>
        (p.username && String(p.username).toLowerCase().includes(t)) ||
        (p.display_name && String(p.display_name).toLowerCase().includes(t))
    );
  }
  list = list.slice(0, 50);

  const rows: ProfileSearchRow[] = [];
  for (const p of list) {
    rows.push({
      id: p.id,
      username: p.username ?? null,
      display_name: p.display_name ?? null,
      avatar_url: p.avatar_url ?? null,
      avatarDisplayUrl: await resolveAvatarUrl(p.avatar_url),
    });
  }
  return rows;
}

export async function assertParticipant(
  conversationId: string,
  userId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("conversation_participants")
    .select("id")
    .eq("conversation_id", conversationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) return false;
  return !!data;
}

export async function fetchOtherParticipantProfile(
  conversationId: string,
  myUserId: string
): Promise<{ id: string; label: string; avatarUrl: string | null } | null> {
  const { data: others, error } = await supabase
    .from("conversation_participants")
    .select("user_id")
    .eq("conversation_id", conversationId)
    .neq("user_id", myUserId)
    .limit(1);

  if (error || !others?.length) return null;
  const oid = (others[0] as { user_id: string }).user_id;

  const { data: pr } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url")
    .eq("id", oid)
    .maybeSingle();

  const p = pr as any;
  if (!p) {
    return {
      id: oid,
      label: "Utilisateur",
      avatarUrl: null,
    };
  }

  const label = (p.display_name?.trim() || p.username || "Utilisateur") as string;
  return {
    id: p.id,
    label,
    avatarUrl: await resolveAvatarUrl(p.avatar_url),
  };
}
