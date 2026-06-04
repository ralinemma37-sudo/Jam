// JAM — palettes clair / sombre (alignées sur jamTokens)
import { JAM, JAM_LIGHT } from "./jamTokens";

export type AppColors = {
  background: string;
  card: string;
  input: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  secondary: string;
  accent: string;
  like: string;
  danger: string;
  gradient: readonly [string, string, string, string] | readonly string[];
};

export const COLORS_DARK: AppColors = {
  background: JAM.canvas.base,
  card: JAM.canvas.elevated,
  input: "rgba(255,255,255,0.08)",
  border: "rgba(255,255,255,0.12)",
  text: JAM.text.primary,
  textMuted: JAM.text.secondary,
  primary: "#0066FF",
  secondary: "#FF4FDB",
  accent: "#FFDB4D",
  like: "#FF4D6D",
  danger: "#FF5A5A",
  gradient: [...JAM.gradient],
};

/** Alias statique (sombre) pour les écrans pas encore branchés sur `useJamTheme`. */
export const COLORS: AppColors = COLORS_DARK;

export const COLORS_LIGHT: AppColors = {
  background: JAM_LIGHT.canvas.base,
  card: JAM_LIGHT.canvas.elevated,
  input: "rgba(0,0,0,0.07)",
  border: "rgba(0,0,0,0.16)",
  text: JAM_LIGHT.text.primary,
  textMuted: JAM_LIGHT.text.secondary,
  primary: "#0066FF",
  secondary: "#C026D3",
  accent: "#CA8A04",
  like: "#FF4D6D",
  danger: "#EF4444",
  gradient: [...JAM_LIGHT.gradient],
};

export const RADIUS = {
  xl: JAM.radius.xl,
  lg: JAM.radius.lg,
  md: JAM.radius.md,
  sm: JAM.radius.sm,
};

export { JAM, JAM_LIGHT } from "./jamTokens";
