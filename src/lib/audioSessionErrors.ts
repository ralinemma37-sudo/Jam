export function isAudioSessionNotActivatedError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "";
  return /audio session not activated/i.test(msg);
}
