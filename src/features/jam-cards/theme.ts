/** Tokens UI dédiés au prototype cartes (indépendant du thème Jam tabs). */
export const JAM_CARDS = {
  canvas: "#0a0a0c",
  card: "#121218",
  /** Fond des blocs sur le dos de carte */
  block: "rgba(255,255,255,0.045)",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.12)",
  text: "#f4f4f8",
  muted: "rgba(244,244,248,0.55)",
  muted2: "rgba(244,244,248,0.42)",
  accent: "#c4a7ff",
  accentHot: "#f97316",
  accentDeep: "#7c3aed",
  pill: "rgba(255,255,255,0.08)",
  shadow: "rgba(0,0,0,0.55)",
  /** Gradient discret (vibe, bordures) — aligné néon Jam */
  gradStart: "rgba(0, 102, 255, 0.55)",
  gradEnd: "rgba(255, 79, 219, 0.45)",
} as const;

export const CARD_CORNER = 22;
/** Carte type feed immersif (presque plein écran). */
export const CARD_CORNER_FEED = 34;
