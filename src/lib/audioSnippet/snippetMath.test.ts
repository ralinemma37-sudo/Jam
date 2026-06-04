import { describe, expect, it } from "vitest";

import {
  buildSnippetSelection,
  clampSnippetRange,
  clampSnippetStart,
  defaultSnippetRange,
  formatSnippetTime,
  rangeFromStartAndDuration,
  ratioToTime,
  resolveSnippetDurationLimits,
  snippetDuration,
  timeToRatio,
} from "@/src/lib/audioSnippet/snippetMath";

describe("formatSnippetTime", () => {
  it("formate mm:ss", () => {
    expect(formatSnippetTime(8)).toBe("00:08");
    expect(formatSnippetTime(68)).toBe("01:08");
  });
});

describe("clampSnippetStart / rangeFromStartAndDuration", () => {
  it("start=25 avec durée 10s sur preview 30s → end 30", () => {
    const r = rangeFromStartAndDuration(25, 10, 30);
    expect(r.startTime).toBe(20);
    expect(r.endTime).toBe(30);
  });

  it("clampSnippetStart ne dépasse pas preview - durée", () => {
    expect(clampSnippetStart(28, 10, 30)).toBe(20);
  });
});

describe("clampSnippetRange", () => {
  const preview = 30;
  const max = 10;

  it("sélection 10s valide", () => {
    const r = clampSnippetRange({ startTime: 5, endTime: 15, previewDurationSec: preview, maxSnippetSec: max });
    expect(r.endTime - r.startTime).toBeLessThanOrEqual(max);
    expect(r.endTime - r.startTime).toBeGreaterThanOrEqual(1);
  });

  it("start=25 limite end à 30 si max 10s", () => {
    const r = clampSnippetRange({
      startTime: 25,
      endTime: 35,
      previewDurationSec: preview,
      maxSnippetSec: max,
      anchor: "start",
    });
    expect(r.startTime).toBe(25);
    expect(r.endTime).toBeLessThanOrEqual(30);
    expect(r.endTime - r.startTime).toBeLessThanOrEqual(max);
  });

  it("empêche end > preview", () => {
    const r = clampSnippetRange({
      startTime: 0,
      endTime: 40,
      previewDurationSec: preview,
      maxSnippetSec: max,
      anchor: "end",
    });
    expect(r.endTime).toBeLessThanOrEqual(30);
  });
});

describe("defaultSnippetRange", () => {
  it("produit une plage centrale", () => {
    const r = defaultSnippetRange(30, 10);
    expect(r.endTime - r.startTime).toBeLessThanOrEqual(10);
    expect(r.startTime).toBeGreaterThanOrEqual(0);
    expect(r.endTime).toBeLessThanOrEqual(30);
  });
});

describe("resolveSnippetDurationLimits", () => {
  it("photo / sans vidéo : 5 à 30 s", () => {
    expect(resolveSnippetDurationLimits(30)).toEqual({ min: 5, max: 30 });
  });

  it("vidéo 13 s : max 13, min 5", () => {
    expect(resolveSnippetDurationLimits(30, 13)).toEqual({ min: 5, max: 13 });
  });

  it("vidéo 3 s : min et max à 3", () => {
    expect(resolveSnippetDurationLimits(30, 3)).toEqual({ min: 3, max: 3 });
  });
});

describe("buildSnippetSelection", () => {
  it("calcule duration", () => {
    const s = buildSnippetSelection({
      trackId: "id",
      title: "T",
      artist: "A",
      previewUrl: "https://x.m4a",
      source: "itunes",
      startTime: 8,
      endTime: 18,
    });
    expect(s.duration).toBe(10);
    expect(s.startTime).toBe(8);
    expect(s.endTime).toBe(18);
  });

  it("plafonne à la durée vidéo", () => {
    const s = buildSnippetSelection({
      trackId: "id",
      title: "T",
      artist: "A",
      previewUrl: "https://x.m4a",
      source: "itunes",
      startTime: 0,
      endTime: 20,
      maxSnippetSec: 13,
    });
    expect(s.duration).toBeLessThanOrEqual(13);
    expect(s.endTime - s.startTime).toBeLessThanOrEqual(13);
  });
});

describe("ratio helpers", () => {
  it("convertit ratio ↔ temps", () => {
    expect(ratioToTime(0.5, 30)).toBe(15);
    expect(timeToRatio(15, 30)).toBe(0.5);
  });
});

describe("snippetDuration", () => {
  it("diff start/end", () => {
    expect(snippetDuration(3, 8)).toBe(5);
  });
});
