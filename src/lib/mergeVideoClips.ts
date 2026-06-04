import * as FileSystem from "expo-file-system/legacy";

/** Tente le merge natif si disponible (build custom), sinon clip le plus long. Compatible Expo Go. */
async function tryNativeMerge(uris: string[]): Promise<string | null> {
  try {
    const { mergeVideosNative } = await import("../../modules/jam-video-merge");
    return await mergeVideosNative(uris);
  } catch {
    return null;
  }
}

async function pickLongestClip(uris: string[]): Promise<string> {
  let best = uris[uris.length - 1]!;
  let bestSize = 0;
  for (const u of uris) {
    const info = await FileSystem.getInfoAsync(u);
    const size = info.exists && "size" in info ? (info.size ?? 0) : 0;
    if (size > bestSize) {
      bestSize = size;
      best = u;
    }
  }
  return best;
}

/** Assemble les clips (ex. retournement caméra). Expo Go : garde le clip le plus long, sans alerte. */
export async function mergeVideoClips(uris: string[]): Promise<string> {
  const clean = uris.map((u) => u?.trim()).filter(Boolean) as string[];
  if (clean.length === 0) throw new Error("Aucun clip vidéo.");
  if (clean.length === 1) return clean[0]!;

  const merged = await tryNativeMerge(clean);
  if (merged) return merged;

  return pickLongestClip(clean);
}
