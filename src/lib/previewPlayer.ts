import { Audio, type AVPlaybackStatus } from "expo-av";

import { activateJamAudioSession, playSoundSafe } from "@/src/lib/audioSession";
import { normalizeHttpPreviewUrl } from "@/src/lib/trackPreviewUrl";

export type PlaylistPreviewTrack = {
  id: string;
  previewUrl: string | null | undefined;
};

export type PreviewPlaybackSnapshot = {
  key: string | null;
  isPlaying: boolean;
  /** Chargé, pas en lecture, pas considéré comme terminé */
  isPaused: boolean;
  /** Piste terminée (lecture non bouclée) — tap pour relancer depuis le début */
  isFinished: boolean;
  positionMillis: number;
  durationMillis: number;
};

/**
 * Lecteur preview exclusif (fil Jam / cartes).
 * Fil : boucle l’extrait tant que la carte joue ; tap = pause / reprise.
 */
class PreviewPlayer {
  private sound: Audio.Sound | null = null;
  private currentKey: string | null = null;
  private playing = false;
  private finished = false;
  private positionMillis = 0;
  private durationMillis = 0;
  private listeners = new Set<() => void>();

  /** Clés pour lesquelles l’utilisateur a mis en pause : pas d’autoplay au retour dans le fil. */
  private autoplaySuppressKeys = new Set<string>();

  /** File lecture aléatoire playlist (sans boucle, enchaîne les extraits). */
  private playlistQueue: { key: string; url: string }[] = [];
  private playlistQueueIndex = -1;
  private advancingPlaylistQueue = false;

  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify() {
    for (const l of this.listeners) {
      try {
        l();
      } catch {
        /* ignore */
      }
    }
  }

  private applyStatus(status: AVPlaybackStatus, boundSound: Audio.Sound) {
    if (!status.isLoaded) return;
    if (this.sound !== boundSound) return;
    this.positionMillis = status.positionMillis ?? 0;
    this.durationMillis = status.durationMillis ?? 0;
    const wasPlaying = this.playing;
    if (status.didJustFinish) {
      this.finished = true;
      this.playing = false;
      if (this.playlistQueue.length > 0 && !this.advancingPlaylistQueue) {
        void this.advancePlaylistQueue();
      }
    } else {
      this.playing = !!status.isPlaying;
      if (this.playing) this.finished = false;
    }
    if (wasPlaying !== this.playing || status.didJustFinish) {
      this.notify();
    }
  }

  getPlayingKey() {
    return this.currentKey;
  }

  isActivelyPlaying(key: string) {
    return this.currentKey === key && this.playing;
  }

  getSnapshotForKey(key: string): PreviewPlaybackSnapshot {
    if (this.currentKey !== key || !this.sound) {
      return {
        key: null,
        isPlaying: false,
        isPaused: false,
        isFinished: false,
        positionMillis: 0,
        durationMillis: 0,
      };
    }
    const isPaused = !this.playing && !this.finished;
    return {
      key,
      isPlaying: this.playing,
      isPaused,
      isFinished: this.finished,
      positionMillis: this.positionMillis,
      durationMillis: this.durationMillis,
    };
  }

  private setAutoplaySuppress(key: string) {
    this.autoplaySuppressKeys.add(key);
  }

  private clearAutoplaySuppress(key: string) {
    this.autoplaySuppressKeys.delete(key);
  }

  shouldSuppressAutoplay(key: string) {
    return this.autoplaySuppressKeys.has(key);
  }

  clearPlaylistQueue() {
    this.playlistQueue = [];
    this.playlistQueueIndex = -1;
    this.advancingPlaylistQueue = false;
  }

  async stop() {
    this.clearPlaylistQueue();
    const s = this.sound;
    this.sound = null;
    this.currentKey = null;
    this.playing = false;
    this.finished = false;
    this.positionMillis = 0;
    this.durationMillis = 0;
    this.notify();
    if (!s) return;
    try {
      await s.stopAsync();
      await s.unloadAsync();
    } catch {}
  }

  /** Pause sans décharger (carte sort du viewport / plus de post visible). */
  private async pauseCurrentSoundKeepKey() {
    if (!this.sound) return;
    try {
      const st = await this.sound.getStatusAsync();
      if (st.isLoaded && st.isPlaying) {
        await this.sound.pauseAsync();
      }
      this.playing = false;
      this.notify();
    } catch {
      this.playing = false;
      this.notify();
    }
  }

  private async loadFeedSound(key: string, url: string, shouldPlay: boolean) {
    try {
      await activateJamAudioSession();
      const { sound } = await Audio.Sound.createAsync(
        { uri: url },
        {
          shouldPlay,
          isLooping: true,
          progressUpdateIntervalMillis: 200,
        }
      );

      sound.setOnPlaybackStatusUpdate((status) => {
        this.applyStatus(status as AVPlaybackStatus, sound);
      });

      this.sound = sound;
      this.currentKey = key;
      this.finished = false;
      const st = await sound.getStatusAsync();
      if (st.isLoaded) {
        this.playing = !!st.isPlaying;
        this.positionMillis = st.positionMillis ?? 0;
        this.durationMillis = st.durationMillis ?? 0;
      } else {
        this.playing = shouldPlay;
      }
      this.notify();
    } catch {
      this.sound = null;
      this.currentKey = null;
      this.playing = false;
      this.finished = false;
      this.notify();
    }
  }

  /**
   * Synchronise le post « plein écran » du fil : une seule preview, autoplay sauf si pause manuelle mémorisée.
   * `key` / `url` null : met en pause la piste courante sans décharger (scroll hors vue).
   */
  async syncFeedVisible(key: string | null, url: string | null) {
    await activateJamAudioSession();

    if (!key || !url) {
      await this.pauseCurrentSoundKeepKey();
      return;
    }

    const suppressed = this.shouldSuppressAutoplay(key);
    const same = this.currentKey === key && this.sound;

    if (same) {
      if (suppressed) {
        if (this.playing) {
          try {
            await this.sound!.pauseAsync();
            this.playing = false;
            this.notify();
          } catch {}
        }
        return;
      }
      if (!this.playing && !this.finished) {
        try {
          await playSoundSafe(this.sound!);
          const st = await this.sound!.getStatusAsync();
          if (st.isLoaded) this.playing = !!st.isPlaying;
          this.notify();
        } catch {}
      }
      return;
    }

    await this.stop();
    await this.loadFeedSound(key, url, !suppressed);
  }

  /**
   * Tap sur la carte (fil) : play / pause / relance depuis le début si terminée.
   */
  async feedTapToggle(key: string, url: string) {
    if (!url) return;

    await activateJamAudioSession();

    if (this.currentKey === key && this.sound) {
      if (this.finished) {
        try {
          await this.sound.setPositionAsync(0);
          this.finished = false;
          await playSoundSafe(this.sound);
          const st = await this.sound.getStatusAsync();
          if (st.isLoaded) this.playing = !!st.isPlaying;
          this.clearAutoplaySuppress(key);
          this.notify();
        } catch {}
        return;
      }
      if (this.playing) {
        this.setAutoplaySuppress(key);
        try {
          await this.sound.pauseAsync();
          this.playing = false;
          this.notify();
        } catch {
          this.notify();
        }
        return;
      }
      try {
        await playSoundSafe(this.sound);
        const st = await this.sound.getStatusAsync();
        if (st.isLoaded) this.playing = !!st.isPlaying;
        this.clearAutoplaySuppress(key);
        this.notify();
      } catch {}
      return;
    }

    await this.stop();
    await this.loadFeedSound(key, url, true);
    this.clearAutoplaySuppress(key);
  }

  /** @deprecated Utiliser `syncFeedVisible` + `feedTapToggle` */
  async playExclusive(key: string, url: string) {
    await this.syncFeedVisible(key, url);
  }

  /** @deprecated Utiliser `feedTapToggle` */
  async togglePlayPause(key: string) {
    if (this.currentKey !== key || !this.sound) return;
    if (this.playing) {
      this.setAutoplaySuppress(key);
      try {
        await this.sound.pauseAsync();
        this.playing = false;
      } catch {}
    } else {
      await this.sound.playAsync();
      const st = await this.sound.getStatusAsync();
      if (st.isLoaded) this.playing = !!st.isPlaying;
      this.clearAutoplaySuppress(key);
    }
    this.notify();
  }

  private shuffleArray<T>(arr: T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  private async loadPlaylistQueueItem(index: number) {
    const item = this.playlistQueue[index];
    if (!item) {
      await this.stop();
      return;
    }

    await activateJamAudioSession();

    const prev = this.sound;
    this.sound = null;
    this.currentKey = null;
    this.playing = false;
    this.finished = false;
    this.notify();
    if (prev) {
      try {
        await prev.stopAsync();
        await prev.unloadAsync();
      } catch {}
    }

    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri: item.url },
        { shouldPlay: true, isLooping: false, progressUpdateIntervalMillis: 200 }
      );

      sound.setOnPlaybackStatusUpdate((status) => {
        this.applyStatus(status as AVPlaybackStatus, sound);
      });

      this.sound = sound;
      this.currentKey = item.key;
      this.playlistQueueIndex = index;
      this.finished = false;
      const st = await sound.getStatusAsync();
      if (st.isLoaded) {
        this.playing = !!st.isPlaying;
        this.positionMillis = st.positionMillis ?? 0;
        this.durationMillis = st.durationMillis ?? 0;
      } else {
        this.playing = true;
      }
      this.notify();
    } catch {
      await this.advancePlaylistQueue();
    }
  }

  private async advancePlaylistQueue() {
    if (this.advancingPlaylistQueue) return;
    this.advancingPlaylistQueue = true;
    try {
      const next = this.playlistQueueIndex + 1;
      if (next >= this.playlistQueue.length) {
        await this.stop();
        return;
      }
      await this.loadPlaylistQueueItem(next);
    } finally {
      this.advancingPlaylistQueue = false;
    }
  }

  /** Lecture aléatoire des extraits d’une playlist (ordre mélangé, sans boucle par titre). */
  async playShuffledPlaylist(tracks: PlaylistPreviewTrack[]): Promise<boolean> {
    const playable = tracks
      .map((t) => ({
        key: `playlist:${t.id}`,
        url: normalizeHttpPreviewUrl(t.previewUrl),
      }))
      .filter((x): x is { key: string; url: string } => !!x.url);

    if (playable.length === 0) return false;

    this.playlistQueue = this.shuffleArray(playable);
    this.playlistQueueIndex = 0;
    await this.loadPlaylistQueueItem(0);
    return true;
  }

  async stopPlaylistQueue() {
    await this.stop();
  }

  /** Aperçu compose : tap = start ou stop complet (non fil). */
  async toggle(key: string, url: string) {
    if (!url) return;

    if (this.currentKey === key) {
      await this.stop();
      return;
    }

    const prev = this.sound;
    this.sound = null;
    this.currentKey = null;
    this.playing = false;
    this.finished = false;
    this.notify();
    if (prev) {
      try {
        await prev.stopAsync();
      } catch {}
    }

    await activateJamAudioSession();

    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri: url },
        { shouldPlay: true, isLooping: true, progressUpdateIntervalMillis: 200 }
      );

      sound.setOnPlaybackStatusUpdate((status) => {
        this.applyStatus(status as AVPlaybackStatus, sound);
      });

      this.sound = sound;
      this.currentKey = key;
      this.playing = true;
      this.notify();
      if (prev) void prev.unloadAsync().catch(() => {});
    } catch {
      if (prev) void prev.unloadAsync().catch(() => {});
      this.notify();
    }
  }
}

export const previewPlayer = new PreviewPlayer();
