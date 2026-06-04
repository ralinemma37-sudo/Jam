import type { JamCardLocation } from "@/src/features/jam-cards/types";

/** Lieux français courants pour la recherche (publication / carte). */
export const FRENCH_PLACE_SUGGESTIONS: JamCardLocation[] = [
  { city: "Paris", regionLine: "Île-de-France • Paris" },
  { city: "Lyon", regionLine: "Auvergne-Rhône-Alpes • Rhône" },
  { city: "Marseille", regionLine: "Provence-Alpes-Côte d’Azur • Bouches-du-Rhône" },
  { city: "Toulouse", regionLine: "Occitanie • Haute-Garonne" },
  { city: "Nice", regionLine: "Provence-Alpes-Côte d’Azur • Alpes-Maritimes" },
  { city: "Nantes", regionLine: "Pays de la Loire • Loire-Atlantique" },
  { city: "Strasbourg", regionLine: "Grand Est • Bas-Rhin" },
  { city: "Montpellier", regionLine: "Occitanie • Hérault" },
  { city: "Bordeaux", regionLine: "Nouvelle-Aquitaine • Gironde" },
  { city: "Lille", regionLine: "Hauts-de-France • Nord" },
  { city: "Rennes", regionLine: "Bretagne • Ille-et-Vilaine" },
  { city: "Reims", regionLine: "Grand Est • Marne" },
  { city: "Saint-Étienne", regionLine: "Auvergne-Rhône-Alpes • Loire" },
  { city: "Toulon", regionLine: "Provence-Alpes-Côte d’Azur • Var" },
  { city: "Grenoble", regionLine: "Auvergne-Rhône-Alpes • Isère" },
  { city: "Dijon", regionLine: "Bourgogne-Franche-Comté • Côte-d’Or" },
  { city: "Angers", regionLine: "Pays de la Loire • Maine-et-Loire" },
  { city: "Clermont-Ferrand", regionLine: "Auvergne-Rhône-Alpes • Puy-de-Dôme" },
  { city: "Le Havre", regionLine: "Normandie • Seine-Maritime" },
  { city: "Aix-en-Provence", regionLine: "Provence-Alpes-Côte d’Azur • Bouches-du-Rhône" },
  { city: "Brest", regionLine: "Bretagne • Finistère" },
  { city: "Tours", regionLine: "Centre-Val de Loire • Indre-et-Loire" },
  { city: "Amiens", regionLine: "Hauts-de-France • Somme" },
  { city: "Perpignan", regionLine: "Occitanie • Pyrénées-Orientales" },
  { city: "Metz", regionLine: "Grand Est • Moselle" },
  { city: "Besançon", regionLine: "Bourgogne-Franche-Comté • Doubs" },
  { city: "Orléans", regionLine: "Centre-Val de Loire • Loiret" },
  { city: "Rouen", regionLine: "Normandie • Seine-Maritime" },
  { city: "Nancy", regionLine: "Grand Est • Meurthe-et-Moselle" },
  { city: "Caen", regionLine: "Normandie • Calvados" },
  { city: "Mulhouse", regionLine: "Grand Est • Haut-Rhin" },
  { city: "Romans-sur-Isère", regionLine: "Auvergne-Rhône-Alpes • Drôme" },
  { city: "Annecy", regionLine: "Auvergne-Rhône-Alpes • Haute-Savoie" },
  { city: "Limoges", regionLine: "Nouvelle-Aquitaine • Haute-Vienne" },
  { city: "Poitiers", regionLine: "Nouvelle-Aquitaine • Vienne" },
];

export function searchFrenchPlaces(query: string, limit = 8): JamCardLocation[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return FRENCH_PLACE_SUGGESTIONS.filter(
    (p) =>
      p.city.toLowerCase().includes(q) ||
      p.regionLine.toLowerCase().includes(q)
  ).slice(0, limit);
}
