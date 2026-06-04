import { requireNativeModule } from "expo-modules-core";

type JamVideoMergeNative = {
  mergeVideos(uris: string[]): Promise<string>;
};

function getNativeModule(): JamVideoMergeNative | null {
  try {
    return requireNativeModule<JamVideoMergeNative>("JamVideoMerge");
  } catch {
    return null;
  }
}

/** Optionnel — absent dans Expo Go. */
export async function mergeVideosNative(uris: string[]): Promise<string | null> {
  const native = getNativeModule();
  if (!native?.mergeVideos || uris.length === 0) return null;
  if (uris.length === 1) return uris[0]!;

  try {
    return await native.mergeVideos(uris);
  } catch {
    return null;
  }
}
