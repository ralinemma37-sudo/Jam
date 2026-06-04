import { PASTEL_GRADIENT, PASTEL_TEXT_ON } from "@/src/components/pastel";
import { COLORS, RADIUS } from "@/src/theme/colors";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
    Animated,
    Easing,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import type { CardPrefs, CardShape, CardSize, CardSkin } from "./profileCardsPrefs";
import { normalizeCardShape } from "./profileCardsPrefs";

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
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chipOff, pressed && { opacity: 0.85 }]}>
      <Text style={styles.chipOffText}>{label}</Text>
    </Pressable>
  );
}

export function CardEditSheet({
  visible,
  title,
  initial,
  onClose,
  onSave,
  styleOnly,
}: {
  visible: boolean;
  title: string;
  initial: CardPrefs;
  onClose: () => void;
  onSave: (next: CardPrefs) => void | Promise<void>;
  /** Carte d’identité : seul le style (verre / mat / jam) est pertinent */
  styleOnly?: boolean;
}) {
  const [skin, setSkin] = useState<CardSkin>(initial.skin);
  const [shape, setShape] = useState<CardShape>(initial.shape);
  const [size, setSize] = useState<CardSize>(initial.size);

  const translateY = useRef(new Animated.Value(9999)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const sheetHeight = 560;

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
        duration: 240,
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
        toValue: sheetHeight + 120,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => finished && cb?.());
  };

  useEffect(() => {
    if (!visible) return;

    setSkin(initial.skin);
    setShape(normalizeCardShape(initial.shape as string, "horizontal"));
    setSize(initial.size);

    translateY.setValue(sheetHeight + 120);
    backdropOpacity.setValue(0);
    show();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refs Animated + show stables ; sync sur initial.*
  }, [visible, initial.skin, initial.shape, initial.size]);

  function requestClose() {
    hide(() => onClose());
  }

  async function save() {
    const next: CardPrefs = { skin, shape, size };
    await Promise.resolve(onSave(next));
    requestClose();
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={requestClose}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={requestClose} />

        <Animated.View
          style={[
            styles.sheet,
            {
              height: sheetHeight,
              transform: [{ translateY }],
            },
          ]}
        >
          {/* header fixed */}
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Pressable onPress={requestClose} hitSlop={10} style={styles.closeBtn}>
              <Text style={{ color: COLORS.text, fontWeight: "900" }}>✕</Text>
            </Pressable>
          </View>

          {/* scroll content */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 14, paddingBottom: 120, gap: 16 }}
            showsVerticalScrollIndicator={false}
          >
            {!styleOnly ? (
              <View>
                <Text style={styles.section}>Taille</Text>
                <View style={styles.rowChips}>
                  <Chip label="S" active={size === "sm"} onPress={() => setSize("sm")} />
                  <Chip label="M" active={size === "md"} onPress={() => setSize("md")} />
                </View>
              </View>
            ) : null}

            {!styleOnly ? (
              <View>
                <Text style={styles.section}>Forme</Text>
                <View style={styles.rowChips}>
                  <Chip
                    label="Petit carré"
                    active={shape === "square"}
                    onPress={() => setShape("square")}
                  />
                  <Chip
                    label="Grand horizontal"
                    active={shape === "horizontal"}
                    onPress={() => setShape("horizontal")}
                  />
                </View>
              </View>
            ) : null}

            <View>
              <Text style={styles.section}>Style</Text>
              <View style={styles.rowChips}>
                <Chip label="Verre" active={skin === "glass_clear"} onPress={() => setSkin("glass_clear")} />
                <Chip
                  label="Noir mat"
                  active={skin === "matte_black"}
                  onPress={() => setSkin("matte_black")}
                />
                <Chip
                  label="Jam"
                  active={skin === "nuance_light"}
                  onPress={() => setSkin("nuance_light")}
                />
              </View>
            </View>

            <View style={styles.footerNote}>
              <Text style={styles.footerText}>
                {styleOnly
                  ? "Ce réglage s’applique à la grande carte Profil en haut."
                  : "Appui long sur une carte (hors mode édition) pour ouvrir cette fiche."}
              </Text>
            </View>
          </ScrollView>

          {/* save fixed */}
          <View style={styles.bottomBar}>
            <Pressable onPress={save} style={{ borderRadius: 999, overflow: "hidden", flex: 1 }}>
              <LinearGradient
                colors={[...PASTEL_GRADIENT]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.saveBtn}
              >
                <Text style={styles.saveText}>Enregistrer</Text>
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
  title: { color: COLORS.text, fontWeight: "900", fontSize: 16, maxWidth: 280 },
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

  section: { color: COLORS.text, fontWeight: "900", marginBottom: 10 },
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

  footerNote: {
    marginTop: 6,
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
  saveBtn: { paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  saveText: { color: PASTEL_TEXT_ON, fontWeight: "900", fontSize: 14 },
});
