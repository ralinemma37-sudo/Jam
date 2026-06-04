import { Redirect } from "expo-router";
import React from "react";

/**
 * Ancienne entrée plein écran : redirige vers l’onglet Créer (tabs visibles).
 * Les liens profonds / bookmarks vers /jam-du-jour restent valides.
 */
export default function JamDuJourRedirectScreen() {
  return <Redirect href="/(tabs)/create" />;
}
