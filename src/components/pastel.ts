/**
 * Jam — dégradé d’accent officiel (néon fluide : bleu → violet → rose → jaune).
 * Source unique alignée sur l’écran connexion ; utilisé partout (CTA, onglets, cartes, etc.).
 */

/** Sens principal (bordures, surfaces « jam », même diagonale que la carte connexion). */
export const JAM_GRADIENT_START = { x: 0.08 as number, y: 0 as number };
export const JAM_GRADIENT_END = { x: 0.92 as number, y: 1 as number };

/** Variante horizontale (onglet Créer, pastilles type outline). */
export const JAM_GRADIENT_HORIZONTAL_START = { x: 0 as number, y: 0.5 as number };
export const JAM_GRADIENT_HORIZONTAL_END = { x: 1 as number, y: 0.5 as number };

export const JAM_BRAND_GRADIENT = ["#0066FF", "#7D00FF", "#FF4FDB", "#FFDB4D"] as const;

export const PASTEL_GRADIENT = [...JAM_BRAND_GRADIENT] as [
  string,
  string,
  string,
  string,
];

/** Accent uni « bleu Jam » (liens, pastilles) — aligné sur le bleu du dégradé. */
export const JAM_LOGO_PRIMARY = "#0066FF";

/** CTA très doux (secondaire), dérivé du néon. */
export const JAM_SOFT_CTA_GRADIENT = ["#8EB8FF", "#C4B0FF", "#FFB8E8", "#FFF0A8"] as [
  string,
  string,
  string,
  string,
];

export const PASTEL_TEXT_ON = "#0b0b10";
