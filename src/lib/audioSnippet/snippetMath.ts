import {
  DEFAULT_MAX_SNIPPET_SEC,
  DEFAULT_PREVIEW_DURATION_SEC,
  MIN_SNIPPET_SEC,
  SNIPPET_DURATION_MAX_SEC,
  SNIPPET_DURATION_MIN_SEC,
  type AudioSnippetSelection,
} from "@/src/lib/audioSnippet/types";

export function snapTimeSec(t: number, step = 0.1): number {
  return Math.round(t / step) * step;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function formatSnippetTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function snippetDuration(startTime: number, endTime: number): number {
  return Math.max(0, snapTimeSec(endTime - startTime));
}

/** Plage par défaut : ~10s au milieu de la preview. */
export function defaultSnippetRange(
  previewDurationSec: number,
  maxSnippetSec?: number,
  mediaDurationSec?: number | null
): { startTime: number; endTime: number } {
  const preview = Math.max(MIN_SNIPPET_SEC, previewDurationSec);
  const { max: maxLen } = resolveSnippetDurationLimits(
    preview,
    mediaDurationSec ?? maxSnippetSec
  );
  const len = Math.min(maxLen, 10);
  const start = snapTimeSec(Math.max(0, (preview - len) / 2));
  const end = snapTimeSec(Math.min(preview, start + len));
  return { startTime: start, endTime: Math.max(start + MIN_SNIPPET_SEC, end) };
}

/** Position de début pour une durée fixe (style Instagram : on fait glisser la fenêtre). */
export function clampSnippetStart(
  startTime: number,
  snippetDurationSec: number,
  previewDurationSec = DEFAULT_PREVIEW_DURATION_SEC,
  maxSnippetSec?: number
): number {
  const preview = Math.max(MIN_SNIPPET_SEC, previewDurationSec);
  const cap = Math.min(maxSnippetSec ?? DEFAULT_MAX_SNIPPET_SEC, preview);
  const len = Math.min(Math.max(MIN_SNIPPET_SEC, snippetDurationSec), cap);
  const maxStart = Math.max(0, preview - len);
  return snapTimeSec(clamp(startTime, 0, maxStart));
}

export function rangeFromStartAndDuration(
  startTime: number,
  snippetDurationSec: number,
  previewDurationSec = DEFAULT_PREVIEW_DURATION_SEC,
  maxSnippetSec?: number
): { startTime: number; endTime: number } {
  const preview = Math.max(MIN_SNIPPET_SEC, previewDurationSec);
  const cap = Math.min(maxSnippetSec ?? DEFAULT_MAX_SNIPPET_SEC, preview);
  const len = Math.min(Math.max(MIN_SNIPPET_SEC, snippetDurationSec), cap);
  const start = clampSnippetStart(startTime, len, preview, cap);
  const end = snapTimeSec(Math.min(preview, start + len));
  return { startTime: start, endTime: end };
}

export function clampSnippetRange(params: {
  startTime: number;
  endTime: number;
  previewDurationSec?: number;
  maxSnippetSec?: number;
  /** Quand on déplace le handle de début vs fin. */
  anchor?: "start" | "end";
}): { startTime: number; endTime: number } {
  const preview = Math.max(MIN_SNIPPET_SEC, params.previewDurationSec ?? DEFAULT_PREVIEW_DURATION_SEC);
  const maxLen = Math.min(params.maxSnippetSec ?? DEFAULT_MAX_SNIPPET_SEC, preview);
  let start = snapTimeSec(clamp(params.startTime, 0, preview - MIN_SNIPPET_SEC));
  let end = snapTimeSec(clamp(params.endTime, MIN_SNIPPET_SEC, preview));

  if (end - start > maxLen) {
    if (params.anchor === "start") {
      end = snapTimeSec(Math.min(preview, start + maxLen));
    } else {
      start = snapTimeSec(Math.max(0, end - maxLen));
    }
  }

  if (end - start < MIN_SNIPPET_SEC) {
    if (params.anchor === "start") {
      end = snapTimeSec(Math.min(preview, start + MIN_SNIPPET_SEC));
    } else {
      start = snapTimeSec(Math.max(0, end - MIN_SNIPPET_SEC));
    }
  }

  return { startTime: start, endTime: end };
}

export function ratioToTime(ratio: number, previewDurationSec: number): number {
  return snapTimeSec(clamp(ratio, 0, 1) * previewDurationSec);
}

export function timeToRatio(time: number, previewDurationSec: number): number {
  if (previewDurationSec <= 0) return 0;
  return clamp(time / previewDurationSec, 0, 1);
}

/** Bornes de durée d’extrait (preview 30s max, plafonné par la vidéo si fournie). */
export function resolveSnippetDurationLimits(
  previewDurationSec: number,
  mediaDurationSec?: number | null
): { min: number; max: number } {
  const preview = Math.max(MIN_SNIPPET_SEC, previewDurationSec);
  const previewCap = Math.min(SNIPPET_DURATION_MAX_SEC, preview);

  let max = previewCap;
  if (mediaDurationSec != null && Number.isFinite(mediaDurationSec) && mediaDurationSec > 0) {
    const mediaCap = Math.min(SNIPPET_DURATION_MAX_SEC, mediaDurationSec);
    max = Math.min(max, mediaCap);
  }

  max = Math.max(MIN_SNIPPET_SEC, max);
  const min = Math.min(SNIPPET_DURATION_MIN_SEC, max);
  return { min: Math.max(1, min), max };
}

export function buildSnippetSelection(input: {
  trackId: string;
  title: string;
  artist: string;
  previewUrl: string;
  source: AudioSnippetSelection["source"];
  startTime: number;
  endTime: number;
  previewDurationSec?: number;
  maxSnippetSec?: number;
}): AudioSnippetSelection {
  const previewDurationSec = input.previewDurationSec ?? DEFAULT_PREVIEW_DURATION_SEC;
  const limits = resolveSnippetDurationLimits(previewDurationSec, input.maxSnippetSec);
  const { startTime, endTime } = clampSnippetRange({
    startTime: input.startTime,
    endTime: input.endTime,
    previewDurationSec,
    maxSnippetSec: limits.max,
  });
  return {
    trackId: input.trackId,
    title: input.title,
    artist: input.artist,
    previewUrl: input.previewUrl,
    source: input.source,
    startTime,
    endTime,
    duration: snippetDuration(startTime, endTime),
    previewDurationSec,
    updatedAt: Date.now(),
  };
}

/** Seed déterministe pour waveform décorative. */
export function waveformHeights(seed: string, bars = 48): number[] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    h = (h * 1664525 + 1013904223 + i) >>> 0;
    out.push(0.25 + (h % 1000) / 1000 * 0.75);
  }
  return out;
}
