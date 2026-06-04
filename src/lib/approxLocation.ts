import * as Location from "expo-location";

/** Ville / région floue pour affichage carte (pas d’adresse précise). */
export async function tryLoadVagueRegionLabel(): Promise<string | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const geo = await Location.reverseGeocodeAsync({
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    });
    const g = geo[0];
    if (!g) return null;
    const parts = [g.city ?? g.district, g.region, g.subregion, g.country]
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .map((x) => x.trim());
    const uniq = [...new Set(parts)];
    const s = uniq.slice(0, 3).join(" · ");
    return s.length > 0 ? s : null;
  } catch {
    return null;
  }
}
