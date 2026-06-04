import { describe, expect, it } from "vitest";

import { buildJamMusicCardData, shouldShowCreatorBadge } from "@/src/lib/jamCardData";

describe("shouldShowCreatorBadge", () => {
  it("affiche le badge si création + compte créateur", () => {
    expect(shouldShowCreatorBadge("uuid-1", true)).toBe(true);
  });

  it("masque le badge sans création ou sans compte créateur", () => {
    expect(shouldShowCreatorBadge(null, true)).toBe(false);
    expect(shouldShowCreatorBadge("uuid-1", false)).toBe(false);
  });
});

describe("buildJamMusicCardData", () => {
  it("marque origin creator_original quand création liée", () => {
    const card = buildJamMusicCardData(
      {
        id: "p1",
        image_url: "https://x/img.jpg",
        track_title: "Titre",
        creation_id: "c1",
      },
      {
        displayName: "Niko",
        handle: "niko",
        avatarUrl: "https://x/av.png",
        isCreator: true,
      }
    );
    expect(card.origin).toBe("creator_original");
    expect(card.showCreatorBadge).toBe(true);
    expect(card.creationId).toBe("c1");
  });

  it("reste fan_share sans création", () => {
    const card = buildJamMusicCardData(
      { id: "p2", image_url: "https://x/img.jpg" },
      { displayName: "Léa", handle: "lea", avatarUrl: "https://x/av.png", isCreator: true }
    );
    expect(card.origin).toBe("fan_share");
    expect(card.showCreatorBadge).toBe(false);
  });
});
