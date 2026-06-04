import { Audio } from "expo-av";

import { isAudioSessionNotActivatedError } from "@/src/lib/audioSessionErrors";

export { isAudioSessionNotActivatedError } from "@/src/lib/audioSessionErrors";

let activationPromise: Promise<void> | null = null;

/** Active la session audio iOS/Android avant toute lecture (expo-av). */
export async function activateJamAudioSession(): Promise<void> {
  if (!activationPromise) {
    activationPromise = Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    }).then(() => undefined);
  }
  try {
    await activationPromise;
  } catch (e) {
    activationPromise = null;
    throw e;
  }
}

/** Réinitialise le cache d’activation (retry après erreur « audio session not activated »). */
export function resetJamAudioSessionActivation(): void {
  activationPromise = null;
}

/** Lance la lecture après activation (retry si la session iOS n’était pas prête). */
export async function playSoundSafe(sound: Audio.Sound): Promise<void> {
  await activateJamAudioSession();
  try {
    await sound.playAsync();
  } catch (err) {
    if (!isAudioSessionNotActivatedError(err)) throw err;
    resetJamAudioSessionActivation();
    await activateJamAudioSession();
    await sound.playAsync();
  }
}
