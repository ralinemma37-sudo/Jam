/** Retour caméra / capture après sélection musique — toujours l’onglet Créer (tabs visibles). */
export const TOD_CAPTURE_PATH_CREATE_TAB = "/(tabs)/create" as const;
/** Alias : flux « Jam du jour » passe par l’onglet Créer. */
export const TOD_CAPTURE_PATH_JAM_DU_JOUR = TOD_CAPTURE_PATH_CREATE_TAB;

export function sanitizeAfterTrackPath(
  _raw: string | undefined
): typeof TOD_CAPTURE_PATH_CREATE_TAB {
  return TOD_CAPTURE_PATH_CREATE_TAB;
}

export function sanitizeReturnCameraPath(_raw: string | undefined): typeof TOD_CAPTURE_PATH_CREATE_TAB {
  return TOD_CAPTURE_PATH_CREATE_TAB;
}
