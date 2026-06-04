import { Audio, type AVPlaybackStatus } from "expo-av";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  activateJamAudioSession,
  isAudioSessionNotActivatedError,
  resetJamAudioSessionActivation,
} from "@/src/lib/audioSession";
import { normalizeHttpPreviewUrl } from "@/src/lib/trackPreviewUrl";

export type SnippetPlaybackSegment = {
  startTime: number;
  endTime: number;
};

async function playSoundAt(sound: Audio.Sound, positionSec: number): Promise<void> {
  await activateJamAudioSession();
  await sound.setPositionAsync(Math.max(0, positionSec) * 1000);
  try {
    await sound.playAsync();
  } catch (err) {
    if (!isAudioSessionNotActivatedError(err)) throw err;
    resetJamAudioSessionActivation();
    await activateJamAudioSession();
    await sound.playAsync();
  }
}

export function useSnippetPlayback(previewUrl: string | null) {
  const soundRef = useRef<Audio.Sound | null>(null);
  const segmentRef = useRef<SnippetPlaybackSegment>({ startTime: 0, endTime: 10 });
  const seekLockRef = useRef(false);
  const uiTickRef = useRef(0);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loadedDurationSec, setLoadedDurationSec] = useState<number | null>(null);
  const [positionSec, setPositionSec] = useState(0);

  const resolvedUrl = normalizeHttpPreviewUrl(previewUrl);

  const unload = useCallback(async () => {
    const s = soundRef.current;
    soundRef.current = null;
    setPlaying(false);
    setPositionSec(0);
    if (!s) return;
    try {
      await s.stopAsync();
      await s.unloadAsync();
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!resolvedUrl) return;
    void activateJamAudioSession();
  }, [resolvedUrl]);

  useEffect(() => {
    return () => {
      void unload();
    };
  }, [unload, resolvedUrl]);

  const ensureSound = useCallback(async (): Promise<Audio.Sound | null> => {
    if (!resolvedUrl) return null;
    if (soundRef.current) return soundRef.current;
    setLoading(true);
    try {
      await activateJamAudioSession();
      const { sound } = await Audio.Sound.createAsync(
        { uri: resolvedUrl },
        { shouldPlay: false, isLooping: false, progressUpdateIntervalMillis: 50 }
      );
      sound.setOnPlaybackStatusUpdate((status: AVPlaybackStatus) => {
        if (!status.isLoaded) return;
        const pos = (status.positionMillis ?? 0) / 1000;
        const now = Date.now();
        if (now - uiTickRef.current > 200) {
          uiTickRef.current = now;
          setPositionSec(pos);
        }
        if (status.durationMillis != null) {
          setLoadedDurationSec(status.durationMillis / 1000);
        }
        const seg = segmentRef.current;
        if (status.isPlaying && pos >= seg.endTime - 0.05) {
          void (async () => {
            try {
              await sound.pauseAsync();
              await sound.setPositionAsync(seg.startTime * 1000);
            } catch {
              /* ignore */
            }
          })();
          setPlaying(false);
          setPositionSec(seg.startTime);
        } else {
          setPlaying(!!status.isPlaying);
        }
        if (status.didJustFinish) {
          setPlaying(false);
        }
      });
      soundRef.current = sound;
      const st = await sound.getStatusAsync();
      if (st.isLoaded && st.durationMillis != null) {
        setLoadedDurationSec(st.durationMillis / 1000);
      }
      return sound;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, [resolvedUrl]);

  /** Seek pendant le drag — pas de re-render agressif, relance si besoin. */
  const scrubSegment = useCallback(
    async (segment: SnippetPlaybackSegment): Promise<boolean> => {
      if (seekLockRef.current) return false;
      segmentRef.current = segment;
      const sound = await ensureSound();
      if (!sound) return false;
      seekLockRef.current = true;
      try {
        const st = await sound.getStatusAsync();
        if (!st.isLoaded) return false;
        const pos = (st.positionMillis ?? 0) / 1000;
        const target = Math.max(0, segment.startTime);
        if (Math.abs(pos - target) > 0.08 || !st.isPlaying) {
          await playSoundAt(sound, target);
        }
        setPlaying(true);
        setPositionSec(target);
        return true;
      } catch {
        return false;
      } finally {
        seekLockRef.current = false;
      }
    },
    [ensureSound]
  );

  /** Lecture / reprise au début du segment (relâchement). */
  const playSegmentFromStart = useCallback(
    async (segment: SnippetPlaybackSegment): Promise<boolean> => {
      if (seekLockRef.current) return false;
      segmentRef.current = segment;
      const sound = await ensureSound();
      if (!sound) return false;
      seekLockRef.current = true;
      try {
        await playSoundAt(sound, segment.startTime);
        setPlaying(true);
        setPositionSec(segment.startTime);
        return true;
      } catch {
        setPlaying(false);
        return false;
      } finally {
        seekLockRef.current = false;
      }
    },
    [ensureSound]
  );

  const playSegment = useCallback(
    async (segment: SnippetPlaybackSegment) => playSegmentFromStart(segment),
    [playSegmentFromStart]
  );

  const pause = useCallback(async () => {
    const s = soundRef.current;
    if (!s) return;
    try {
      await s.pauseAsync();
      setPlaying(false);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleSegment = useCallback(
    async (segment: SnippetPlaybackSegment) => {
      if (playing) {
        await pause();
        return;
      }
      await playSegmentFromStart(segment);
    },
    [pause, playSegmentFromStart, playing]
  );

  const preload = useCallback(async () => {
    await ensureSound();
  }, [ensureSound]);

  return {
    loading,
    playing,
    positionSec,
    loadedDurationSec,
    playSegment,
    playSegmentFromStart,
    scrubSegment,
    pause,
    toggleSegment,
    preload,
    unload,
  };
}
