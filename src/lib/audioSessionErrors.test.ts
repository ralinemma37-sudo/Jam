import { describe, expect, it } from "vitest";

import { isAudioSessionNotActivatedError } from "@/src/lib/audioSessionErrors";

describe("isAudioSessionNotActivatedError", () => {
  it("détecte le message expo-av iOS", () => {
    expect(
      isAudioSessionNotActivatedError(
        new Error("Play encountered an error: audio session not activated.")
      )
    ).toBe(true);
  });

  it("ignore les autres erreurs", () => {
    expect(isAudioSessionNotActivatedError(new Error("network"))).toBe(false);
  });
});
