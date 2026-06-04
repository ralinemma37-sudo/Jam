import { Audio } from "expo-av";

import { activateJamAudioSession } from "@/src/lib/audioSession";

/** Durée du média local (vidéo ou audio) en secondes. */
export async function getMediaDurationSec(uri: string): Promise<number | null> {
  const trimmed = uri?.trim();
  if (!trimmed) return null;

  let sound: Audio.Sound | null = null;
  try {
    await activateJamAudioSession();
    const loaded = await Audio.Sound.createAsync({ uri: trimmed }, { shouldPlay: false });
    sound = loaded.sound;
    const st = await sound.getStatusAsync();
    if (!st.isLoaded || st.durationMillis == null || st.durationMillis <= 0) return null;
    return st.durationMillis / 1000;
  } catch {
    return null;
  } finally {
    if (sound) {
      try {
        await sound.unloadAsync();
      } catch {
        /* ignore */
      }
    }
  }
}
