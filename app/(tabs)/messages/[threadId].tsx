import { PlaylistShareBubble } from "@/src/components/messaging/PlaylistShareBubble";
import { SwipeRevealTimestamp } from "@/src/components/messaging/SwipeRevealTimestamp";
import { JAM_BRAND_GRADIENT } from "@/src/components/pastel";
import { TodStoryAvatar } from "@/src/components/tod/TodStoryAvatar";
import { parsePlaylistShare } from "@/src/lib/playlistShare";
import {
  assertParticipant,
  fetchMessages,
  fetchOtherParticipantProfile,
  sendMessage,
  type ChatMessage,
} from "@/src/lib/messaging";
import { supabase } from "@/src/lib/supabase";
import { JAM } from "@/src/theme/jamTokens";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const CANVAS = "#000000";
const BRAND = [...JAM_BRAND_GRADIENT] as [string, string, string, string];
const BUBBLE_MINE = "#0066FF";
const BUBBLE_OTHER = "#7D00FF";

type OtherProfile = { id: string; label: string; avatarUrl: string | null };

/** Heure seule (pas de date sous la bulle). */
function timeMsgFr(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function MessageBubble({
  item,
  mine,
  otherUserId,
  otherAvatar,
}: {
  item: ChatMessage;
  mine: boolean;
  otherUserId: string | null;
  otherAvatar: string | null;
}) {
  const playlistShare = parsePlaylistShare(item.content);
  const time = timeMsgFr(item.created_at);

  const body = playlistShare ? (
    <PlaylistShareBubble content={item.content} share={playlistShare} mine={mine} onColoredBubble />
  ) : (
    <Text style={styles.bubbleText}>{item.content}</Text>
  );

  if (mine) {
    return (
      <SwipeRevealTimestamp time={time} mine>
        <View style={styles.rowMine}>
          <View style={styles.bubbleColMine}>
            <View style={styles.bubbleMine}>{body}</View>
          </View>
        </View>
      </SwipeRevealTimestamp>
    );
  }

  return (
    <SwipeRevealTimestamp time={time}>
      <View style={styles.rowOther}>
        {otherUserId ? (
          <TodStoryAvatar userId={otherUserId} uri={otherAvatar} size={28} />
        ) : null}
        <View style={styles.bubbleColOther}>
          <View style={styles.bubbleOther}>{body}</View>
        </View>
      </View>
    </SwipeRevealTimestamp>
  );
}

export default function MessageThreadScreen() {
  const insets = useSafeAreaInsets();
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const convId = typeof threadId === "string" ? threadId : "";

  const listRef = useRef<FlatList<ChatMessage>>(null);

  const [meId, setMeId] = useState<string | null>(null);
  const [other, setOther] = useState<OtherProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const lastLoadedConv = useRef<string>("");

  const load = useCallback(async () => {
    if (!convId) return;

    if (lastLoadedConv.current !== convId) {
      lastLoadedConv.current = convId;
      setMessages([]);
      setOther(null);
    }

    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id ?? null;
    setMeId(uid);

    if (!uid) return;

    const ok = await assertParticipant(convId, uid);
    if (!ok) {
      Alert.alert("Accès refusé", "Tu ne fais pas partie de cette conversation.");
      router.back();
      return;
    }

    const otherProfile = await fetchOtherParticipantProfile(convId, uid);
    if (otherProfile) {
      setOther({ id: otherProfile.id, label: otherProfile.label, avatarUrl: otherProfile.avatarUrl });
    }

    const msgs = await fetchMessages(convId);
    setMessages(msgs);

    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: false });
    });
  }, [convId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function onSend() {
    const text = input.trim();
    if (!text || !convId || !meId) return;

    try {
      setSending(true);
      setInput("");
      await sendMessage(convId, meId, text);
      const msgs = await fetchMessages(convId);
      setMessages(msgs);
      requestAnimationFrame(() => {
        listRef.current?.scrollToEnd({ animated: true });
      });
    } catch (e: any) {
      Alert.alert("Erreur", e?.message ?? "Envoi impossible");
    } finally {
      setSending(false);
    }
  }

  const canSend = !!input.trim() && !sending;

  if (!convId) {
    return (
      <View style={[styles.safe, styles.center]}>
        <Text style={styles.errText}>Conversation invalide</Text>
      </View>
    );
  }

  return (
    <View style={styles.safe}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 8) }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.75 }]}
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </Pressable>

        <View style={styles.headerCenter}>
          {other?.id ? (
            <TodStoryAvatar userId={other.id} uri={other.avatarUrl} size={40} />
          ) : null}
          <Pressable
            onPress={() => other?.id && router.push(`/user/${other.id}`)}
            style={({ pressed }) => [styles.headerTitleWrap, pressed && { opacity: 0.88 }]}
            disabled={!other?.id}
          >
            <Text style={styles.headerTitle} numberOfLines={1}>
              {other?.label ?? "Conversation"}
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => other?.id && router.push(`/user/${other.id}`)}
          hitSlop={12}
          style={({ pressed }) => [styles.profileBtn, pressed && { opacity: 0.75 }]}
          disabled={!other?.id}
          accessibilityLabel="Voir le profil"
        >
          <Ionicons name="person-circle-outline" size={26} color="rgba(255,255,255,0.55)" />
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        style={styles.list}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyThread}>
            <Ionicons name="chatbubble-ellipses-outline" size={40} color="rgba(255,255,255,0.28)" />
            <Text style={styles.emptyThreadTitle}>Démarre la conversation</Text>
            <Text style={styles.emptyThreadText}>Envoie un message ou partage une playlist.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <MessageBubble
            item={item}
            mine={!!meId && item.sender_id === meId}
            otherUserId={other?.id ?? null}
            otherAvatar={other?.avatarUrl ?? null}
          />
        )}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <View style={styles.inputRow}>
          <View style={styles.inputWrap}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Message…"
              placeholderTextColor={JAM.text.tertiary}
              style={styles.input}
              multiline
              maxLength={2000}
            />
          </View>
          <Pressable
            onPress={() => void onSend()}
            disabled={!canSend}
            style={({ pressed }) => [{ opacity: !canSend ? 0.4 : pressed ? 0.88 : 1 }]}
            accessibilityLabel="Envoyer"
          >
            <LinearGradient
              colors={canSend ? BRAND : ["rgba(255,255,255,0.12)", "rgba(255,255,255,0.12)"]}
              start={JAM.uiWarmGradientStart}
              end={JAM.uiWarmGradientEnd}
              style={styles.sendGrad}
            >
              <Ionicons name="paper-plane" size={20} color={canSend ? "#fff" : "rgba(255,255,255,0.35)"} />
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const BUBBLE_R = 20;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: CANVAS },
  list: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  errText: { color: JAM.text.secondary, fontWeight: "800" },

  header: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: JAM.border.hairline,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 4,
  },
  headerTitleWrap: { flex: 1 },
  headerTitle: {
    color: JAM.text.primary,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  profileBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },

  listContent: {
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 12,
    flexGrow: 1,
  },

  emptyThread: {
    flex: 1,
    paddingTop: 48,
    alignItems: "center",
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyThreadTitle: {
    color: JAM.text.primary,
    fontWeight: "900",
    fontSize: 17,
    marginTop: 8,
  },
  emptyThreadText: {
    color: JAM.text.secondary,
    fontWeight: "600",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },

  rowMine: {
    alignItems: "flex-end",
  },
  rowOther: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    maxWidth: "92%",
  },
  bubbleColMine: {
    maxWidth: "82%",
    alignItems: "flex-end",
  },
  bubbleColOther: {
    flex: 1,
    maxWidth: "100%",
    alignItems: "flex-start",
  },

  bubbleMine: {
    borderRadius: BUBBLE_R,
    backgroundColor: BUBBLE_MINE,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: "100%",
  },
  bubbleOther: {
    borderRadius: BUBBLE_R,
    backgroundColor: BUBBLE_OTHER,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: "100%",
  },

  bubbleText: {
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 21,
    color: "#FFFFFF",
  },

  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: JAM.border.hairline,
    backgroundColor: CANVAS,
  },
  inputWrap: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.hairline,
    justifyContent: "center",
  },
  input: {
    color: JAM.text.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontWeight: "600",
    fontSize: 16,
    maxHeight: 120,
  },
  sendGrad: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
