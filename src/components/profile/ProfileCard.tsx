import { PASTEL_GRADIENT, PASTEL_TEXT_ON } from "@/src/components/pastel";
import { COLORS, JAM } from "@/src/theme/colors";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Platform, StyleSheet, Text, View, ViewStyle } from "react-native";

import {
  normalizeCardSkin,
  type CardShape,
  type CardSkin as PrefsCardSkin,
} from "./profileCardsPrefs";

export type { CardShape, CardSkin } from "./profileCardsPrefs";

export type CardSize = "sm" | "md";

export type ProfileWidgetSize = "small" | "medium" | "large";

export type ProfileCardVariant = "glass" | "matte" | "gradient_jam";

const GLASS_BG = "rgba(255,255,255,0.16)";
const GLASS_BORDER = "rgba(255,255,255,0.25)";
const GLASS_RADIUS = 26;
const MATTE_BG = "#0B0B0F";
const MATTE_BORDER = "rgba(255,255,255,0.06)";
const JAM_BORDER = "rgba(255,255,255,0.28)";

function resolveSkin(
  skinRaw: string | undefined,
  variant?: ProfileCardVariant
): PrefsCardSkin {
  if (variant === "glass") return "glass_clear";
  if (variant === "matte") return "matte_black";
  if (variant === "gradient_jam") return "nuance_light";
  return normalizeCardSkin(skinRaw, "glass_clear");
}

function radiusForShape(shape: CardShape): number {
  return shape === "square" ? 14 : GLASS_RADIUS;
}

function shadowFor(skin: PrefsCardSkin): object {
  if (Platform.OS !== "ios") {
    if (skin === "glass_clear") return { elevation: 4 };
    if (skin === "nuance_light") return { elevation: 10 };
    return { elevation: 10 };
  }
  if (skin === "glass_clear") {
    return {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
    };
  }
  if (skin === "nuance_light") {
    return {
      shadowColor: "rgba(60, 50, 100, 0.3)",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.3,
      shadowRadius: 16,
    };
  }
  return {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
  };
}

export function ProfileCard({
  title,
  right,
  children,
  skin: skinRaw = "glass_clear",
  variant,
  shape = "horizontal",
  size = "md",
  widgetSize,
  style,
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  skin?: PrefsCardSkin | string;
  variant?: ProfileCardVariant;
  shape?: CardShape;
  size?: CardSize;
  widgetSize?: ProfileWidgetSize;
  style?: ViewStyle;
}) {
  const skin = resolveSkin(skinRaw, variant);
  const r = radiusForShape(shape);
  const pad = size === "sm" ? 14 : 18;
  const padBottom = pad + 10;

  const isGlass = skin === "glass_clear";
  const isMatte = skin === "matte_black";
  const isJam = skin === "nuance_light";

  const borderColor = isGlass ? GLASS_BORDER : isMatte ? MATTE_BORDER : JAM_BORDER;
  const backgroundColor = isGlass ? GLASS_BG : isMatte ? MATTE_BG : "transparent";
  const titleColor = isJam || isGlass ? PASTEL_TEXT_ON : COLORS.text;

  const a11yLabel = widgetSize ? `${title}, ${widgetSize}` : title;

  return (
    <View
      accessibilityLabel={a11yLabel}
      style={[
        styles.wrap,
        {
          borderRadius: r,
          borderWidth: 1,
          borderColor,
          backgroundColor: isJam ? "transparent" : backgroundColor,
          overflow: "hidden",
          ...shadowFor(skin),
        },
        style,
      ]}
    >
      {isGlass ? (
        <LinearGradient
          colors={["rgba(255,255,255,0.08)", "transparent"]}
          locations={[0, 0.18]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      {isJam ? (
        <LinearGradient
          colors={[...PASTEL_GRADIENT]}
          start={JAM.gradientStart}
          end={JAM.gradientEnd}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      <View
        style={[
          styles.content,
          {
            paddingTop: pad,
            paddingHorizontal: pad,
            paddingBottom: padBottom,
          },
        ]}
      >
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.title,
              { color: titleColor },
              isJam ? styles.titleOnJam : null,
            ]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {right ? <View style={styles.rightSlot}>{right}</View> : null}
        </View>
        <View style={styles.body}>{children}</View>
      </View>
    </View>
  );
}

export function CardLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Text onPress={onPress} style={styles.link}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: "hidden",
  },
  content: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 0,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  rightSlot: {
    flexShrink: 0,
    paddingTop: 1,
  },
  body: {
    marginTop: 12,
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 0,
  },
  title: {
    flex: 1,
    flexShrink: 1,
    fontWeight: "800",
    fontSize: 14,
    letterSpacing: 0.35,
    textTransform: "uppercase",
  },
  titleOnJam: {
    textShadowColor: "rgba(255,255,255,0.25)",
    textShadowOffset: { width: 0, height: 0.5 },
    textShadowRadius: 2,
  },
  link: {
    color: "rgba(252,252,252,0.92)",
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 0.2,
  },
});
