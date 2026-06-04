import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
    Animated,
    Easing,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    View,
} from "react-native";

import { PASTEL_GRADIENT, PASTEL_TEXT_ON } from "@/src/components/pastel";
import { COLORS, RADIUS } from "@/src/theme/colors";

import type { DefaultCardSkin, ProfileBg } from "./profilePrefs";
import { getProfilePrefs, setProfileBg, setProfileDefaultSkin } from "./profilePrefs";

import type { CardPrefs, ProfileCardKey } from "./profileCardsPrefs";
import { getCardPrefs, getDefaultCardPrefs, setCardPrefs } from "./profileCardsPrefs";

import { PROFILE_PRESETS, type ProfilePresetId } from "./profilePresets";

const ALL_KEYS: ProfileCardKey[] = ["stats", "posts", "playlist", "bio", "gallery"];

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  if (active) {
    return (
      <Pressable onPress={onPress} style={{ borderRadius: 999, overflow: "hidden" }}>
        <LinearGradient
          colors={[...PASTEL_GRADIENT]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.chipOn}
        >
          <Text style={styles.chipOnText}>{label}</Text>
        </LinearGradient>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chipOff, pressed && { opacity: 0.85 }]}
    >
      <Text style={styles.chipOffText}>{label}</Text>
    </Pressable>
  );
}

function PresetPill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  if (active) {
    return (
      <Pressable onPress={onPress} style={{ borderRadius: 999, overflow: "hidden" }}>
        <LinearGradient
          colors={[...PASTEL_GRADIENT]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.presetOn}
        >
          <Text style={styles.presetOnText}>{label}</Text>
        </LinearGradient>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.presetOff, pressed && { opacity: 0.85 }]}
    >
      <Text style={styles.presetOffText}>{label}</Text>
    </Pressable>
  );
}

export function ProfileCustomizeSheet({
  visible,
  editMode,
  onToggleEditMode,
  onClose,
  onChanged,
}: {
  visible: boolean;
  editMode: boolean;
  onToggleEditMode: (next: boolean) => void;
  onClose: () => void;
  onChanged: () => void; // refresh profil
}) {
  const [bg, setBg] = useState<ProfileBg>("plain");
  const [skin, setSkin] = useState<DefaultCardSkin>("glass_clear");
  const [activePreset, setActivePreset] = useState<ProfilePresetId | null>(null);

  const translateY = useRef(new Animated.Value(9999)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const show = () => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const hide = (cb?: () => void) => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 900,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => finished && cb?.());
  };

  async function loadPrefs() {
    const p = await getProfilePrefs();
    setBg(p.bg);
    setSkin(p.skin);
    setActivePreset(null);
  }

  useEffect(() => {
    if (visible) {
      translateY.setValue(900);
      backdropOpacity.setValue(0);
      void loadPrefs();
      show();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function requestClose() {
    hide(() => onClose());
  }

  /**
   * ✅ IMPORTANT :
   * Quand tu choisis un style global, on l’applique à toutes les cartes,
   * sinon tu as l’impression que “ça ne marche pas”.
   */
  async function applySkinToAll(nextSkin: DefaultCardSkin) {
    for (const k of ALL_KEYS) {
      const base = getDefaultCardPrefs(k);
      const existing = await getCardPrefs(k);

      const next: CardPrefs = {
        skin: nextSkin as any,
        shape: existing.shape ?? base.shape,
        size: existing.size ?? base.size,
      };

      await setCardPrefs(k, next);
    }
  }

  async function pickBg(next: ProfileBg) {
    setActivePreset(null);
    setBg(next);
    await setProfileBg(next);
    onChanged();
  }

  async function pickSkin(next: DefaultCardSkin) {
    setActivePreset(null);
    setSkin(next);

    // 1) save global
    await setProfileDefaultSkin(next);

    // 2) ✅ force all cards
    await applySkinToAll(next);

    // 3) refresh UI
    onChanged();
  }

  async function applyPreset(id: ProfilePresetId) {
    const preset = PROFILE_PRESETS.find((p) => p.id === id);
    if (!preset) return;

    setActivePreset(id);

    // global
    setBg(preset.bg);
    setSkin(preset.defaultSkin);
    await setProfileBg(preset.bg);
    await setProfileDefaultSkin(preset.defaultSkin);

    // per-card
    for (const k of ALL_KEYS) {
      const base = getDefaultCardPrefs(k);
      const existing = await getCardPrefs(k);
      const patch = preset.perCard?.[k] ?? {};

      const next: CardPrefs = {
        skin: (patch.skin ?? preset.defaultSkin ?? existing.skin ?? base.skin) as any,
        shape: patch.shape ?? existing.shape ?? base.shape,
        size: patch.size ?? existing.size ?? base.size,
      };

      await setCardPrefs(k, next);
    }

    onChanged();
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={requestClose}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={requestClose} />

        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          {/* HEADER (toujours visible) */}
          <View style={styles.header}>
            <Text style={styles.title}>Personnaliser</Text>
            <Pressable onPress={requestClose} hitSlop={10} style={styles.closeBtn}>
              <Text style={{ color: COLORS.text, fontWeight: "900" }}>✕</Text>
            </Pressable>
          </View>

          {/* ✅ SCROLL */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 14, paddingBottom: 110, gap: 16 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Presets */}
            <View>
              <Text style={styles.section}>Presets</Text>
              <Text style={styles.hint}>
                Un style complet (fond + cartes). Effet immédiat.
              </Text>

              <View style={styles.rowPresets}>
                {PROFILE_PRESETS.map((p) => (
                  <PresetPill
                    key={p.id}
                    label={p.label}
                    active={activePreset === p.id}
                    onPress={() => applyPreset(p.id)}
                  />
                ))}
              </View>
            </View>

            {/* Mode édition */}
            <View style={styles.modeRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.section}>Mode édition</Text>
                <Text style={styles.hint}>
                  Active pour modifier chaque carte + ordre ↑↓.
                </Text>
              </View>
              <Switch value={editMode} onValueChange={onToggleEditMode} />
            </View>

            {/* Fond */}
            <View>
              <Text style={styles.section}>Fond</Text>
              <View style={styles.rowChips}>
                <Chip label="Simple" active={bg === "plain"} onPress={() => pickBg("plain")} />
                <Chip label="Grille" active={bg === "grid"} onPress={() => pickBg("grid")} />
                <Chip label="Grain" active={bg === "noise"} onPress={() => pickBg("noise")} />
              </View>
            </View>

            {/* Style global */}
            <View>
              <Text style={styles.section}>Style global des cartes</Text>
              <View style={styles.rowChips}>
                <Chip label="Verre" active={skin === "glass_clear"} onPress={() => pickSkin("glass_clear")} />
                <Chip label="Noir mat" active={skin === "matte_black"} onPress={() => pickSkin("matte_black")} />
                <Chip label="Jam" active={skin === "nuance_light"} onPress={() => pickSkin("nuance_light")} />
              </View>
              <Text style={styles.hint}>
                Ici, ça applique aussi à toutes les cartes (effet immédiat).
              </Text>
            </View>

            <View style={styles.footerNote}>
              <Text style={styles.footerText}>
                Conseil : “Verre” marche mieux avec fond Grille/Grain.
              </Text>
            </View>
          </ScrollView>

          {/* FOOTER BUTTON (toujours visible) */}
          <View style={styles.bottomBar}>
            <Pressable onPress={requestClose} style={{ borderRadius: 999, overflow: "hidden", flex: 1 }}>
              <LinearGradient
                colors={[...PASTEL_GRADIENT]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.doneBtn}
              >
                <Text style={styles.doneText}>Terminer</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.55)" },

  sheet: {
    width: "100%",
    height: "85%",
    backgroundColor: "#0B0B10",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    overflow: "hidden",
  },

  header: {
    height: 54,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  title: { color: COLORS.text, fontWeight: "900", fontSize: 16 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
  },

  modeRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: "rgba(235,235,235,0.10)",
    backgroundColor: "rgba(255,255,255,0.04)",
    padding: 12,
  },

  section: { color: COLORS.text, fontWeight: "900", marginBottom: 8 },
  rowChips: { flexDirection: "row", flexWrap: "wrap", gap: 10 },

  chipOff: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "transparent",
  },
  chipOffText: { color: COLORS.textMuted, fontWeight: "900" },

  chipOn: {
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOnText: { color: PASTEL_TEXT_ON, fontWeight: "900" },

  rowPresets: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },

  presetOff: {
    borderWidth: 1,
    borderColor: "rgba(235,235,235,0.14)",
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  presetOffText: { color: "rgba(235,235,235,0.86)", fontWeight: "900" },

  presetOn: {
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  presetOnText: { color: PASTEL_TEXT_ON, fontWeight: "900" },

  hint: { marginTop: 4, color: COLORS.textMuted, fontWeight: "700", fontSize: 12 },

  footerNote: {
    marginTop: 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: "rgba(235,235,235,0.10)",
    backgroundColor: "rgba(255,255,255,0.04)",
    padding: 12,
  },
  footerText: { color: "rgba(235,235,235,0.78)", fontWeight: "800", fontSize: 12 },

  bottomBar: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    backgroundColor: "#0B0B10",
  },
  doneBtn: {
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  doneText: { color: PASTEL_TEXT_ON, fontWeight: "900", fontSize: 14 },
});
