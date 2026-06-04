/**
 * Jam — design system (source de vérité visuelle)
 * Surfaces : glass | matte | jam (dégradé néon officiel)
 */
import {
  JAM_BRAND_GRADIENT,
  JAM_GRADIENT_END,
  JAM_GRADIENT_HORIZONTAL_END,
  JAM_GRADIENT_HORIZONTAL_START,
  JAM_GRADIENT_START,
  PASTEL_GRADIENT,
  PASTEL_TEXT_ON,
} from "@/src/components/pastel";
import { Platform } from "react-native";

export const JAM = {
  canvas: {
    /** Fond global app — noir premium profond */
    base: "#060607",
    /** Légère élévation / bandes */
    elevated: "#0B0B0D",
    /** Zone sous cards */
    sunken: "#030304",
  },

  text: {
    primary: "#F4F4F5",
    secondary: "rgba(244,244,245,0.62)",
    tertiary: "rgba(244,244,245,0.38)",
    onJam: PASTEL_TEXT_ON,
    onGlassLight: "#0B0B10",
  },

  border: {
    hairline: "rgba(255,255,255,0.08)",
    subtle: "rgba(255,255,255,0.12)",
    glass: "rgba(255,255,255,0.25)",
    jam: "rgba(255,255,255,0.42)",
  },

  spacing: {
    xs: 6,
    sm: 10,
    md: 14,
    lg: 18,
    xl: 24,
    xxl: 32,
  },

  radius: {
    sm: 12,
    md: 16,
    lg: 22,
    xl: 28,
    pill: 999,
  },

  /** Gradient produit — même stops que l’écran connexion (`JAM_BRAND_GRADIENT` / `PASTEL_GRADIENT`). */
  gradient: [...PASTEL_GRADIENT],
  gradientStart: JAM_GRADIENT_START,
  gradientEnd: JAM_GRADIENT_END,

  /**
   * Même palette néon que le gradient principal ; sens horizontal pour onglet Créer / anneaux caméra.
   */
  uiWarmGradient: [...JAM_BRAND_GRADIENT],
  uiWarmGradientStart: JAM_GRADIENT_HORIZONTAL_START,
  uiWarmGradientEnd: JAM_GRADIENT_HORIZONTAL_END,

  matte: {
    fill: "#0B0B0F",
  },

  shadow: {
    cardLift: Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.35,
        shadowRadius: 28,
      },
      default: { elevation: 16 },
    }),
    soft: Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
      },
      default: { elevation: 10 },
    }),
    jam: Platform.select({
      ios: {
        shadowColor: "rgba(125, 0, 255, 0.38)",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.4,
        shadowRadius: 24,
      },
      default: { elevation: 12 },
    }),
  },

  /** Champs texte (sur glass ou matte) */
  input: {
    matteBg: "rgba(255,255,255,0.06)",
    matteBorder: "rgba(255,255,255,0.12)",
    glassBg: "rgba(255,255,255,0.14)",
    glassBorder: "rgba(255,255,255,0.22)",
  },

  /** Overlays type feed (sans BlurView pour perf) */
  feedOverlay: {
    gradient: ["rgba(12,12,14,0.2)", "rgba(6,6,8,0.88)"] as const,
    pillBg: "rgba(22,22,26,0.72)",
    pillBorder: "rgba(255,255,255,0.14)",
  },
} as const;

/** Mode clair — mêmes clés que `JAM` pour les écrans qui suivent le thème. */
export const JAM_LIGHT = {
  ...JAM,
  canvas: {
    base: "#E8E9ED",
    elevated: "#FFFFFF",
    sunken: "#DFE0E6",
  },
  text: {
    primary: "#0B0B10",
    secondary: "rgba(11,11,16,0.62)",
    tertiary: "rgba(11,11,16,0.42)",
    onJam: PASTEL_TEXT_ON,
    onGlassLight: "#0B0B10",
  },
  border: {
    hairline: "rgba(0,0,0,0.1)",
    subtle: "rgba(0,0,0,0.15)",
    glass: "rgba(0,0,0,0.16)",
    jam: "rgba(0,0,0,0.22)",
  },
  matte: {
    fill: "#EFEFF2",
  },
  input: {
    matteBg: "rgba(0,0,0,0.06)",
    matteBorder: "rgba(0,0,0,0.14)",
    glassBg: "rgba(255,255,255,0.92)",
    glassBorder: "rgba(0,0,0,0.14)",
  },
  feedOverlay: {
    gradient: ["rgba(255,255,255,0.2)", "rgba(236,236,240,0.92)"] as const,
    pillBg: "rgba(255,255,255,0.9)",
    pillBorder: "rgba(0,0,0,0.08)",
  },
} as const;

export type JamThemeTokens = typeof JAM;

export type JamSurfaceVariant = "glass" | "matte" | "jam";
