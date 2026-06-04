import * as WebBrowser from "expo-web-browser";
import { Linking, Platform } from "react-native";

function spotifyTrackIdFromInput(trackIdOrUrl: string): string | null {
  const raw = trackIdOrUrl.trim();
  if (!raw) return null;
  const fromUrl = raw.match(/spotify\.com\/track\/([a-zA-Z0-9]+)/i)?.[1];
  if (fromUrl) return fromUrl;
  if (/^[a-zA-Z0-9]{10,30}$/.test(raw)) return raw;
  return null;
}

/** Ouvre un titre Spotify dans l’app native si possible, sinon navigateur in-app. */
export async function openSpotifyTrack(trackIdOrUrl: string): Promise<boolean> {
  const id = spotifyTrackIdFromInput(trackIdOrUrl);
  if (!id) {
    if (__DEV__) console.warn("[openSpotifyTrack] invalid id or url", trackIdOrUrl);
    return false;
  }

  const appUrl = `spotify:track:${id}`;
  const webUrl = `https://open.spotify.com/track/${id}`;

  if (Platform.OS !== "web") {
    try {
      await Linking.openURL(appUrl);
      return true;
    } catch {
      /* app non installée ou schéma refusé — fallback web */
    }
  }

  try {
    await WebBrowser.openBrowserAsync(webUrl, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.AUTOMATIC,
      showInRecents: true,
    });
    return true;
  } catch {
    /* dernier recours */
  }

  try {
    await Linking.openURL(webUrl);
    return true;
  } catch (e) {
    if (__DEV__) console.warn("[openSpotifyTrack] all methods failed", { id, e });
    return false;
  }
}

/** Lien App Store / Play pour installer Spotify (optionnel). */
export function spotifyStoreUrl(): string {
  return Platform.select({
    ios: "https://apps.apple.com/app/spotify/id324684580",
    android: "https://play.google.com/store/apps/details?id=com.spotify.music",
    default: "https://open.spotify.com",
  })!;
}
