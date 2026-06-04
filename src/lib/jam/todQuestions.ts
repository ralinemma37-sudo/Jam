/**
 * Banque TOD — formulations courtes et directes (une entrée par jour via hash date locale).
 */

export const TOD_QUESTIONS: readonly string[] = [
  "Là, tout de suite, t’écoutes quoi ?",
  "Ta vibe musicale du moment ?",
  "Le son qui tourne en boucle chez toi ?",
  "Ta musique maintenant, sans réfléchir.",
  "Le son que t’assumes pas trop ?",
  "Le morceau qui te suit partout aujourd’hui ?",
  "Ce qui sort de tes écouteurs là, maintenant ?",
  "Un son qui colle à ton humeur du jour ?",
  "La zik de ton trajet / de ta pièce en ce moment ?",
  "Ce que tu mets à fond si personne t’entend ?",
  "Ton dernier « play » en boucle ?",
  "Un titre qui résume ta journée jusqu’ici ?",
  "Le son qui te met bien tout de suite ?",
  "Ta pépite du jour, sans filtre ?",
  "Ce que tu passes en secret (on ne juge pas) ?",
  "La track qui t’a sauvé la mise aujourd’hui ?",
  "Ton ambiance sonore là, tout de suite ?",
  "Un morceau pour décrire ton mood ?",
  "Ce qui tourne en fond pendant que tu fais autre chose ?",
  "Le son que tu partagerais à ton meilleur pote ?",
  "Ta BO perso de l’instant ?",
  "Un titre que t’as pas lâché depuis ce matin ?",
  "La musique de ta pause (ou de ton rush) ?",
  "Ce que tu écoutes pour te remonter un cran ?",
  "Un son que tu écoutes en boucle ?",
  "Ta dernière obsession musicale ?",
  "Le morceau qui te colle à la peau en ce moment ?",
  "Un titre pour ton « main character moment » ?",
  "Ce que tu mets quand tu veux changer d’air ?",
  "Le son qui résume ta semaine (version honnête) ?",
] as const;

function hash32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Clé locale YYYY-MM-DD (fuseau appareil). */
export function getLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getTodQuestionIndexForDateKey(dateKey: string): number {
  const n = TOD_QUESTIONS.length;
  if (n === 0) return 0;
  return hash32(`jam-tod-v2:${dateKey}`) % n;
}

export function getTodQuestionForDateKey(dateKey: string): { index: number; text: string } {
  const index = getTodQuestionIndexForDateKey(dateKey);
  return { index, text: TOD_QUESTIONS[index] ?? TOD_QUESTIONS[0] };
}

/** Compat anciens imports `dailyQuestion`. */
export const getDailyQuestionIndexForDateKey = getTodQuestionIndexForDateKey;
export const getDailyQuestionForDateKey = getTodQuestionForDateKey;
