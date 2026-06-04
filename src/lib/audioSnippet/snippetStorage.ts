import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AudioSnippetSelection } from "@/src/lib/audioSnippet/types";

const KEY_PREFIX = "jam:audio_snippet:";
const memory = new Map<string, AudioSnippetSelection>();

function storageKey(trackId: string): string {
  return `${KEY_PREFIX}${trackId.trim()}`;
}

export async function saveAudioSnippet(snippet: AudioSnippetSelection): Promise<void> {
  const id = snippet.trackId.trim();
  if (!id) return;
  memory.set(id, snippet);
  try {
    await AsyncStorage.setItem(storageKey(id), JSON.stringify(snippet));
  } catch {
    /* mémoire seulement */
  }
}

export async function loadAudioSnippet(trackId: string): Promise<AudioSnippetSelection | null> {
  const id = trackId.trim();
  if (!id) return null;
  const mem = memory.get(id);
  if (mem) return mem;
  try {
    const raw = await AsyncStorage.getItem(storageKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AudioSnippetSelection;
    if (!parsed?.trackId || !parsed.previewUrl) return null;
    memory.set(id, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function peekAudioSnippet(trackId: string): AudioSnippetSelection | null {
  const id = trackId.trim();
  return id ? memory.get(id) ?? null : null;
}

export async function clearAudioSnippet(trackId: string): Promise<void> {
  const id = trackId.trim();
  if (!id) return;
  memory.delete(id);
  try {
    await AsyncStorage.removeItem(storageKey(id));
  } catch {
    /* ignore */
  }
}
