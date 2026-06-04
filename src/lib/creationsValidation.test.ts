import { describe, expect, it } from "vitest";

import {
  CREATION_AUDIO_SIZE_ERROR_MESSAGE,
  CREATION_MAX_AUDIO_BYTES,
  MAX_CREATION_AUDIO_SIZE_MB,
  extensionForCreationAudioUri,
  mimeForCreationAudioUri,
  validateCreationAudioSize,
  validateCreationAudioUri,
  validateCreationTitle,
} from "@/src/lib/creationsValidation";

describe("validateCreationTitle", () => {
  it("rejette un titre vide", () => {
    expect(validateCreationTitle("   ")).toBeTruthy();
  });

  it("accepte un titre valide", () => {
    expect(validateCreationTitle("Mon morceau")).toBeNull();
  });
});

describe("validateCreationAudioUri", () => {
  it("accepte mp3 et m4a", () => {
    expect(validateCreationAudioUri("file:///a.mp3")).toBeNull();
    expect(validateCreationAudioUri("file:///b.m4a")).toBeNull();
  });

  it("rejette les formats non listés", () => {
    expect(validateCreationAudioUri("file:///track.ogg")).toBeTruthy();
  });
});

describe("validateCreationAudioSize", () => {
  it("expose la limite à 100 Mo", () => {
    expect(MAX_CREATION_AUDIO_SIZE_MB).toBe(100);
    expect(CREATION_MAX_AUDIO_BYTES).toBe(100 * 1024 * 1024);
  });

  it("rejette au-delà de la limite avec le message attendu", () => {
    expect(validateCreationAudioSize(CREATION_MAX_AUDIO_BYTES + 1)).toBe(
      CREATION_AUDIO_SIZE_ERROR_MESSAGE
    );
    expect(CREATION_AUDIO_SIZE_ERROR_MESSAGE).toBe(
      "Votre fichier dépasse la limite de 100 Mo."
    );
  });

  it("accepte sous la limite", () => {
    expect(validateCreationAudioSize(1024)).toBeNull();
  });
});

describe("mime and extension helpers", () => {
  it("déduit mp3", () => {
    expect(mimeForCreationAudioUri("x.mp3")).toBe("audio/mpeg");
    expect(extensionForCreationAudioUri("x.mp3")).toBe("mp3");
  });
});
