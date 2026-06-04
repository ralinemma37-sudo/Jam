import React, { useEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  SNIPPET_DURATION_MAX_SEC,
  SNIPPET_DURATION_MIN_SEC,
} from "@/src/lib/audioSnippet/types";

const ITEM_W = 44;
const ALL_SECONDS = Array.from({ length: SNIPPET_DURATION_MAX_SEC }, (_, i) => i + 1);

type Props = {
  valueSec: number;
  /** Durée max réelle (longueur de la preview). Les choix au-delà sont grisés. */
  maxSec?: number;
  minSec?: number;
  onChange: (sec: number) => void;
};

export function SnippetDurationPicker({
  valueSec,
  maxSec = SNIPPET_DURATION_MAX_SEC,
  minSec = SNIPPET_DURATION_MIN_SEC,
  onChange,
}: Props) {
  const scrollRef = useRef<ScrollView>(null);

  const lo = Math.max(1, Math.min(minSec, maxSec));
  const hi = Math.max(lo, maxSec);
  const options = ALL_SECONDS.filter((s) => s >= lo && s <= hi);

  useEffect(() => {
    const idx = Math.max(0, options.indexOf(valueSec));
    if (idx >= 0) scrollRef.current?.scrollTo({ x: idx * ITEM_W, animated: true });
  }, [options, valueSec]);

  const label =
    minSec >= maxSec
      ? `Durée · ${maxSec} s`
      : minSec > SNIPPET_DURATION_MIN_SEC || maxSec < SNIPPET_DURATION_MAX_SEC
        ? `Durée · ${minSec} à ${maxSec} s`
        : "Durée · 5 à 30 secondes";

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={ITEM_W}
        decelerationRate="fast"
        contentContainerStyle={styles.scrollContent}
      >
        {options.map((sec) => {
          const active = valueSec === sec;
          const disabled = sec < minSec || sec > maxSec;
          return (
            <Pressable
              key={sec}
              disabled={disabled}
              onPress={() => onChange(sec)}
              style={[styles.item, active && styles.itemActive, disabled && styles.itemDisabled]}
            >
              <Text
                style={[
                  styles.itemText,
                  active && styles.itemTextActive,
                  disabled && styles.itemTextDisabled,
                ]}
              >
                {sec}s
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: {
    color: "rgba(255,255,255,0.45)",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  scrollContent: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  item: {
    width: ITEM_W,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  itemActive: {
    backgroundColor: "rgba(140,100,255,0.38)",
  },
  itemDisabled: {
    opacity: 0.28,
  },
  itemText: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 14,
    fontWeight: "700",
  },
  itemTextActive: {
    color: "#fff",
    fontWeight: "900",
  },
  itemTextDisabled: {
    color: "rgba(255,255,255,0.35)",
  },
});
