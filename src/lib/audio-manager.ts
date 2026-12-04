"use client";

import {
  type AudioChannelId,
  type ChapterAudioConfig,
  type ChapterId,
  getChapterById,
  PROJECT_META,
} from "./chapters";
import { getActiveCue, loadWebVtt, type SubtitleCue } from "./subtitles";

export interface ChannelState {
  volume: number;
  muted: boolean;
  label: string;
}

export interface AudioSnapshot {
  unlocked: boolean;
  autoplayBlocked: boolean;
  soundEnabled: boolean;
  subtitlesEnabled: boolean;
  isPlaying: boolean;
  isDucking: boolean;
  activeChapterId: ChapterId;
  activeTrackLabel: string | null;
  currentTimeSec: number;
  durationSec: number;
  activeSubtitle: string | null;
  channels: Record<AudioChannelId, ChannelState>;
}

interface PersistedPreferences {
  soundEnabled: boolean;
  subtitlesEnabled: boolean;
  channels: Record<AudioChannelId, { volume: number; muted: boolean }>;
}

const STORAGE_KEY = "amf2126:audio-prefs:v1";
const DUCK_MULTIPLIER = 0.34;
const FADE_OUT_MS = 280;

const DEFAULT_CHANNELS: Record<AudioChannelId, ChannelState> = {
  narration: { volume: 0.92, muted: false, label: "NARRATION" },
  ambience: { volume: 0.45, muted: false, label: "AMBIENCE" },
  music: { volume: 0.65, muted: false, label: "MUSIC" },
  effects: { volume: 0.55, muted: false, label: "EFFECTS" },
  transmission: { volume: 0.88, muted: false, label: "TRANSMISSION" },
};

function cloneDefaultChannels(): Record<AudioChannelId, ChannelState> {
  return {
    narration: { ...DEFAULT_CHANNELS.narration },
    ambience: { ...DEFAULT_CHANNELS.ambience },
    music: { ...DEFAULT_CHANNELS.music },
    effects: { ...DEFAULT_CHANNELS.effects },
    transmission: { ...DEFAULT_CHANNELS.transmission },
  };
}

class CentralAudioManager {
  private listeners = new Set<() => void>();
  private state: AudioSnapshot = {
    unlocked: false,
    autoplayBlocked: false,
    soundEnabled: true,
    subtitlesEnabled: true,
    isPlaying: false,
    isDucking: false,
    activeChapterId: "opening",
    activeTrackLabel: null,
    currentTimeSec: 0,
    durationSec: 0,
    activeSubtitle: null,
    channels: cloneDefaultChannels(),
  };

  private ctx: AudioContext | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceOscA: OscillatorNode | null = null;
  private ambienceOscB: OscillatorNode | null = null;

  private narrationAudio: HTMLAudioElement | null = null;
  private musicAudio: HTMLAudioElement | null = null;
  private ambienceAudio: HTMLAudioElement | null = null;
  private transmissionAudio: HTMLAudioElement | null = null;

  private cues: SubtitleCue[] = [];
  private preloadedCues = new Map<string, SubtitleCue[]>();
  private glitchRawBytes: ArrayBuffer | null = null;
  private glitchAudioBuffer: AudioBuffer | null = null;
  private bootGlitchEl: HTMLAudioElement | null = null;
  private bootGestureArmed = false;
  private bootGestureOccurred = false;
  private currentBeatText: string | null = null;
  private currentBeatHasSrc = false;
  private gestureHookAttached = false;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private speechDelayTimerId: number | null = null;
  private beatSequenceId = 0;
  private timerId: number | null = null;
  private lastTickMs = 0;
  private prefsHydrated = false;

  constructor() {
    if (typeof window !== "undefined") {
      this.hydratePreferences();
    }
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): AudioSnapshot => {
    return this.state;
  };

  private emit(): void {
    this.state = {
      ...this.state,
      channels: {
        narration: { ...this.state.channels.narration },
        ambience: { ...this.state.channels.ambience },
        music: { ...this.state.channels.music },
        effects: { ...this.state.channels.effects },
        transmission: { ...this.state.channels.transmission },
      },
    };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private hydratePreferences(): void {
    if (this.prefsHydrated || typeof window === "undefined") return;
    this.prefsHydrated = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedPreferences>;
      if (typeof parsed.soundEnabled === "boolean") {
        this.state.soundEnabled = parsed.soundEnabled;
      }
      if (typeof parsed.subtitlesEnabled === "boolean") {
        this.state.subtitlesEnabled = parsed.subtitlesEnabled;
      }
      if (parsed.channels) {
        (Object.keys(DEFAULT_CHANNELS) as AudioChannelId[]).forEach((ch) => {
          const saved = parsed.channels?.[ch];
          if (saved) {
            this.state.channels[ch] = {
              ...this.state.channels[ch],
              volume:
                typeof saved.volume === "number"
                  ? Math.max(0, Math.min(1, saved.volume))
                  : this.state.channels[ch].volume,
              muted:
                typeof saved.muted === "boolean"
                  ? saved.muted
                  : this.state.channels[ch].muted,
            };
          }
        });
      }
    } catch {
      // Ignore corrupted local storage preferences
    }
  }

  private persistPreferences(): void {
    if (typeof window === "undefined") return;
    try {
      const payload: PersistedPreferences = {
        soundEnabled: this.state.soundEnabled,
        subtitlesEnabled: this.state.subtitlesEnabled,
        channels: {
          narration: {
            volume: this.state.channels.narration.volume,
            muted: this.state.channels.narration.muted,
          },
          ambience: {
            volume: this.state.channels.ambience.volume,
            muted: this.state.channels.ambience.muted,
          },
          music: {
            volume: this.state.channels.music.volume,
            muted: this.state.channels.music.muted,
          },
          effects: {
            volume: this.state.channels.effects.volume,
            muted: this.state.channels.effects.muted,
          },
          transmission: {
            volume: this.state.channels.transmission.volume,
            muted: this.state.channels.transmission.muted,
          },
        },
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private effectiveVolume(channel: AudioChannelId): number {
    if (!this.state.unlocked || !this.state.soundEnabled) return 0;
    const ch = this.state.channels[channel];
    if (ch.muted) return 0;
    const ducked =
      this.state.isDucking && (channel === "ambience" || channel === "music")
        ? DUCK_MULTIPLIER
        : 1;
    return ch.volume * ducked;
  }

  private applyAllVolumes(): void {
    if (this.narrationAudio) {
      this.narrationAudio.volume = this.effectiveVolume("narration");
    }
    if (this.musicAudio) {
      this.musicAudio.volume = this.effectiveVolume("music");
    }
    if (this.ambienceAudio) {
      this.ambienceAudio.volume = this.effectiveVolume("ambience");
    }
    if (this.transmissionAudio) {
      this.transmissionAudio.volume = this.effectiveVolume("transmission");
    }
    if (this.ambienceGain && this.ctx) {
      const target = this.effectiveVolume("ambience") * 0.055;
      this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  public async unlockAndStart(options: {
    withSound: boolean;
    chapterId?: ChapterId;
    skipInitialNarration?: boolean;
  }): Promise<void> {
    this.state.unlocked = true;
    this.state.soundEnabled = options.withSound;
    this.persistPreferences();

    if (options.withSound) {
      const ctx = this.ensureAudioContext();
      if (ctx && ctx.state === "suspended") {
        this.state.autoplayBlocked = true;
        this.attachAutoplayUnlockHook();
      } else {
        this.state.autoplayBlocked = false;
        this.playEffect("signal-lock");
      }
    }

    const chapterId = options.chapterId ?? "opening";
    await this.enterChapter(chapterId, {
      autoPlayNarration: !options.skipInitialNarration,
    });
    this.emit();
  }

  private attachAutoplayUnlockHook(): void {
    if (this.gestureHookAttached || typeof window === "undefined") return;
    this.gestureHookAttached = true;

    const handleGesture = async () => {
      if (!this.state.soundEnabled) return;

      const ctx = this.ensureAudioContext();
      if (ctx && ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }

      if (!ctx || ctx.state === "running") {
        this.gestureHookAttached = false;
        this.bootGestureOccurred = true;
        window.removeEventListener("pointerdown", handleGesture);
        window.removeEventListener("keydown", handleGesture);
        window.removeEventListener("touchend", handleGesture);
        this.state.autoplayBlocked = false;

        if (!this.ambienceOscA && !this.ambienceAudio) {
          const chapter = getChapterById(this.state.activeChapterId);
          this.startChapterAmbience(chapter.audio);
        }
        this.applyAllVolumes();

        if (
          this.state.isPlaying &&
          this.currentBeatText &&
          !this.currentBeatHasSrc
        ) {
          this.speakPlaceholder(this.currentBeatText);
        }
        this.emit();
      }
    };

    window.addEventListener("pointerdown", handleGesture, { passive: true });
    window.addEventListener("keydown", handleGesture, { passive: true });
    window.addEventListener("touchend", handleGesture, { passive: true });
  }

  public async playStoryBeat(beat: {
    label: string;
    text: string;
    durationSec: number;
    src?: string;
  }): Promise<void> {
    const seqId = ++this.beatSequenceId;
    if (!this.state.unlocked) {
      this.state.unlocked = true;
    }

    await this.fadeOutAndStopNarration();
    if (seqId !== this.beatSequenceId) return;

    this.currentBeatText = beat.text;
    this.currentBeatHasSrc = Boolean(beat.src);
    this.cues = [{ startSec: 0, endSec: beat.durationSec, text: beat.text }];
    this.state.currentTimeSec = 0;
    this.state.durationSec = beat.durationSec;
    this.state.activeTrackLabel = beat.label;
    this.state.activeSubtitle = beat.text;

    if (beat.src && typeof Audio !== "undefined") {
      this.narrationAudio = new Audio(beat.src);
      this.narrationAudio.preload = "auto";
      this.narrationAudio.volume = this.effectiveVolume("narration");
      this.narrationAudio.onended = () => this.handleTrackEnded();
    } else {
      this.narrationAudio = null;
    }

    this.play();
  }

  private cancelSpeech(): void {
    if (this.speechDelayTimerId !== null && typeof window !== "undefined") {
      window.clearTimeout(this.speechDelayTimerId);
      this.speechDelayTimerId = null;
    }
    this.activeUtterance = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis errors
      }
    }
  }

  private speakPlaceholder(text: string): void {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const vol = this.effectiveVolume("narration");
    if (vol <= 0) return;

    try {
      this.cancelSpeech();
      // Small delay after cancel() avoids Chromium silently dropping the new utterance
      this.speechDelayTimerId = window.setTimeout(() => {
        this.speechDelayTimerId = null;
        if (!this.state.soundEnabled || !this.state.isPlaying) return;

        const utterance = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find(
            (v) =>
              v.lang.startsWith("en") &&
              /daniel|david|george|arthur|alex|google uk english male|natural/i.test(
                v.name
              )
          ) ?? voices.find((v) => v.lang.startsWith("en"));
        if (preferred) {
          utterance.voice = preferred;
        }
        utterance.rate = 0.92;
        utterance.pitch = 0.82;
        utterance.volume = Math.min(1, vol * 0.9);
        utterance.onend = () => {
          if (this.activeUtterance === utterance) {
            this.activeUtterance = null;
          }
        };
        utterance.onerror = () => {
          if (this.activeUtterance === utterance) {
            this.activeUtterance = null;
          }
        };
        this.activeUtterance = utterance;
        window.speechSynthesis.speak(utterance);
      }, 65);
    } catch {
      // Ignore blocked or unavailable speech synthesis
    }
  }

  public primeSubtitles(cuesByUrl: Record<string, SubtitleCue[]>): void {
    for (const [url, cues] of Object.entries(cuesByUrl)) {
      this.preloadedCues.set(url, cues);
    }
  }

  public primeGlitchAudio(bytes?: ArrayBuffer): void {
    if (!bytes) return;
    this.glitchRawBytes = bytes;
    if (this.ctx) {
      void this.decodeGlitchBuffer();
    }
  }

  private async decodeGlitchBuffer(): Promise<void> {
    if (!this.ctx || !this.glitchRawBytes || this.glitchAudioBuffer) return;
    try {
      const copy = this.glitchRawBytes.slice(0);
      this.glitchAudioBuffer = await this.ctx.decodeAudioData(copy);
    } catch {
      // Fallback to HTMLAudioElement if decodeAudioData fails
    }
  }

  public isAudioGestureUnlocked(): boolean {
    return this.bootGestureOccurred || this.ctx?.state === "running";
  }

  public async unlockFromUserGesture(): Promise<void> {
    this.bootGestureOccurred = true;
    const ctx = this.ensureAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      await this.decodeGlitchBuffer();
    }
  }

  public armBootAudio(): void {
    if (typeof window === "undefined") return;

    if (!this.bootGlitchEl && typeof Audio !== "undefined") {
      this.bootGlitchEl = new Audio(PROJECT_META.boot.glitchSfx);
      this.bootGlitchEl.preload = "auto";
      this.bootGlitchEl.load();
    }

    // Attempt eager resume in case browser Sound permission is allowed for this origin
    const eagerCtx = this.ensureAudioContext();
    if (eagerCtx) {
      void eagerCtx
        .resume()
        .then(() => {
          if (eagerCtx.state === "running") {
            this.bootGestureOccurred = true;
            void this.decodeGlitchBuffer();
          }
        })
        .catch(() => {});
    }

    if (this.bootGestureArmed) return;
    this.bootGestureArmed = true;

    const unlockOnBoot = () => {
      window.removeEventListener("pointerdown", unlockOnBoot);
      window.removeEventListener("keydown", unlockOnBoot);
      window.removeEventListener("touchend", unlockOnBoot);
      if (this.bootGlitchEl) {
        const el = this.bootGlitchEl;
        el.muted = true;
        void el
          .play()
          .then(() => {
            el.pause();
            el.currentTime = 0;
            el.muted = false;
          })
          .catch(() => {
            el.muted = false;
          });
      }
      void this.unlockFromUserGesture();
    };

    window.addEventListener("pointerdown", unlockOnBoot, { passive: true });
    window.addEventListener("keydown", unlockOnBoot, { passive: true });
    window.addEventListener("touchend", unlockOnBoot, { passive: true });
  }

  public async playBootGlitchSfx(): Promise<void> {
    if (!this.state.soundEnabled || this.state.channels.effects.muted) return;
    const volume = Math.min(1, this.state.channels.effects.volume * 1.15);
    if (volume <= 0) return;

    const ctx = this.ensureAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      if (ctx.state === "running") {
        if (!this.glitchAudioBuffer && this.glitchRawBytes) {
          await this.decodeGlitchBuffer();
        }
        if (this.glitchAudioBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.glitchAudioBuffer;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(volume, ctx.currentTime);
          src.connect(gain);
          gain.connect(ctx.destination);
          src.start();
          return;
        }
      }
    }

    if (typeof Audio !== "undefined") {
      try {
        const audio =
          this.bootGlitchEl ?? new Audio(PROJECT_META.boot.glitchSfx);
        this.bootGlitchEl = audio;
        audio.currentTime = 0;
        audio.volume = volume;
        await audio.play();
      } catch {
        // Browser autoplay policy blocked un-gestured audio
      }
    }
  }

  public setSoundEnabled(enabled: boolean): void {
    this.state.soundEnabled = enabled;
    this.state.autoplayBlocked = false;
    if (enabled && this.state.unlocked) {
      this.ensureAudioContext();
      if (!this.ambienceOscA && !this.ambienceAudio) {
        const chapter = getChapterById(this.state.activeChapterId);
        this.startChapterAmbience(chapter.audio);
      }
      if (
        this.state.isPlaying &&
        this.currentBeatText &&
        !this.currentBeatHasSrc
      ) {
        this.speakPlaceholder(this.currentBeatText);
      }
    } else if (!enabled) {
      this.cancelSpeech();
    }
    this.applyAllVolumes();
    this.persistPreferences();
    this.emit();
  }

  public setSubtitlesEnabled(enabled: boolean): void {
    this.state.subtitlesEnabled = enabled;
    this.persistPreferences();
    this.emit();
  }

  public setChannelMuted(channel: AudioChannelId, muted: boolean): void {
    this.state.channels[channel].muted = muted;
    if (channel === "narration" && muted) {
      this.cancelSpeech();
    }
    this.applyAllVolumes();
    this.persistPreferences();
    this.emit();
  }

  public setChannelVolume(channel: AudioChannelId, volume: number): void {
    this.state.channels[channel].volume = Math.max(0, Math.min(1, volume));
    this.applyAllVolumes();
    this.persistPreferences();
    this.emit();
  }

  public async enterChapter(
    chapterId: ChapterId,
    options?: { autoPlayNarration?: boolean }
  ): Promise<void> {
    if (!this.state.unlocked) {
      this.state.activeChapterId = chapterId;
      this.emit();
      return;
    }

    const isSameChapter = this.state.activeChapterId === chapterId;
    this.state.activeChapterId = chapterId;
    const chapter = getChapterById(chapterId);

    // Stop previous chapter narration cleanly before loading the next
    if (!isSameChapter) {
      await this.fadeOutAndStopNarration();
      this.stopAmbience();
    }

    this.startChapterAmbience(chapter.audio);

    if (chapter.audio.narration) {
      await this.prepareNarration(chapter.audio);
      if (options?.autoPlayNarration) {
        this.play();
      }
    } else {
      this.cues = [];
      this.state.activeTrackLabel = null;
      this.state.durationSec = 0;
      this.state.currentTimeSec = 0;
      this.state.activeSubtitle = null;
      this.state.isPlaying = false;
      this.state.isDucking = false;
      this.applyAllVolumes();
    }

    this.emit();
  }

  private async prepareNarration(audioCfg: ChapterAudioConfig): Promise<void> {
    const narration = audioCfg.narration;
    if (!narration) return;

    this.stopClock();
    this.state.currentTimeSec = 0;
    this.state.durationSec = narration.durationSec;
    this.state.activeTrackLabel = narration.label;
    this.state.activeSubtitle = null;

    if (narration.subtitlesVtt) {
      const cached = this.preloadedCues.get(narration.subtitlesVtt);
      this.cues = cached ?? (await loadWebVtt(narration.subtitlesVtt));
    } else {
      this.cues = [];
    }

    if (narration.src && typeof Audio !== "undefined") {
      this.narrationAudio = new Audio(narration.src);
      this.narrationAudio.preload = "auto";
      this.narrationAudio.volume = this.effectiveVolume("narration");
      this.narrationAudio.onended = () => this.handleTrackEnded();
    } else {
      this.narrationAudio = null;
    }
  }

  private async fadeOutAndStopNarration(): Promise<void> {
    this.stopClock();
    this.cancelSpeech();
    this.state.isPlaying = false;
    this.state.isDucking = false;

    if (this.narrationAudio) {
      const audioEl = this.narrationAudio;
      const startVol = audioEl.volume;
      if (!audioEl.paused && startVol > 0) {
        const steps = 6;
        const stepMs = FADE_OUT_MS / steps;
        for (let i = steps - 1; i >= 0; i -= 1) {
          audioEl.volume = (startVol * i) / steps;
          await new Promise((r) => window.setTimeout(r, stepMs));
        }
      }
      audioEl.pause();
      audioEl.currentTime = 0;
      this.narrationAudio = null;
    }

    if (this.transmissionAudio) {
      this.transmissionAudio.pause();
      this.transmissionAudio.currentTime = 0;
      this.transmissionAudio = null;
    }

    this.state.activeSubtitle = null;
    this.applyAllVolumes();
  }

  private startChapterAmbience(audioCfg: ChapterAudioConfig): void {
    const ambience = audioCfg.ambience;
    if (!ambience) return;

    if (ambience.src && typeof Audio !== "undefined") {
      this.ambienceAudio = new Audio(ambience.src);
      this.ambienceAudio.loop = true;
      this.ambienceAudio.volume = this.effectiveVolume("ambience");
      if (this.state.soundEnabled) {
        void this.ambienceAudio.play().catch(() => {});
      }
      return;
    }

    // Subtle synthesized atmospheric floor when placeholder media is active
    const ctx = this.state.soundEnabled ? this.ensureAudioContext() : null;
    if (!ctx) return;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.setTargetAtTime(
      this.effectiveVolume("ambience") * 0.055,
      ctx.currentTime,
      0.8
    );

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const baseHz =
      ambience.synthProfile === "facility"
        ? 58
        : ambience.synthProfile === "static-floor"
          ? 72
          : ambience.synthProfile === "orbital"
            ? 46
            : 52;

    oscA.type = "sine";
    oscA.frequency.setValueAtTime(baseHz, ctx.currentTime);
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(baseHz * 1.5, ctx.currentTime);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(160, ctx.currentTime);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    oscA.start();
    oscB.start();

    this.ambienceGain = gain;
    this.ambienceOscA = oscA;
    this.ambienceOscB = oscB;
  }

  private stopAmbience(): void {
    if (this.ambienceAudio) {
      this.ambienceAudio.pause();
      this.ambienceAudio = null;
    }
    if (this.ambienceGain && this.ctx) {
      try {
        this.ambienceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      } catch {
        // Ignore teardown timing issues
      }
    }
    const oscA = this.ambienceOscA;
    const oscB = this.ambienceOscB;
    this.ambienceOscA = null;
    this.ambienceOscB = null;
    this.ambienceGain = null;

    if (oscA || oscB) {
      window.setTimeout(() => {
        try {
          oscA?.stop();
          oscB?.stop();
          oscA?.disconnect();
          oscB?.disconnect();
        } catch {
          // Ignore already stopped oscillators
        }
      }, 220);
    }
  }

  public play(): void {
    if (!this.state.unlocked || this.state.durationSec <= 0) return;
    if (this.state.currentTimeSec >= this.state.durationSec) {
      this.state.currentTimeSec = 0;
    }

    this.state.isPlaying = true;
    this.state.isDucking = true;
    this.applyAllVolumes();

    if (this.narrationAudio && this.state.soundEnabled) {
      void this.narrationAudio.play().catch(() => {});
    } else if (
      this.currentBeatText &&
      !this.currentBeatHasSrc &&
      this.state.soundEnabled
    ) {
      this.speakPlaceholder(this.currentBeatText);
    }

    this.startClock();
    this.emit();
  }

  public pause(): void {
    this.state.isPlaying = false;
    this.state.isDucking = false;
    this.stopClock();
    this.cancelSpeech();
    if (this.narrationAudio && !this.narrationAudio.paused) {
      this.narrationAudio.pause();
    }
    this.applyAllVolumes();
    this.emit();
  }

  public togglePlayPause(): void {
    if (this.state.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public replay(): void {
    if (!this.state.unlocked) return;
    this.state.currentTimeSec = 0;
    if (this.narrationAudio) {
      this.narrationAudio.currentTime = 0;
    }
    this.updateSubtitleForCurrentTime();
    this.play();
  }

  public skip(): void {
    this.stopClock();
    this.cancelSpeech();
    this.state.isPlaying = false;
    this.state.isDucking = false;
    this.state.currentTimeSec = this.state.durationSec;
    this.state.activeSubtitle = null;
    if (this.narrationAudio) {
      this.narrationAudio.pause();
      this.narrationAudio.currentTime = 0;
    }
    this.applyAllVolumes();
    this.emit();
  }

  public playEffect(kind: "signal-lock" | "click" | "fragment"): void {
    const vol = this.effectiveVolume("effects");
    if (vol <= 0) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === "signal-lock") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(528, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      gain.gain.setValueAtTime(vol * 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
      return;
    }

    osc.type = "triangle";
    osc.frequency.setValueAtTime(kind === "fragment" ? 740 : 420, now);
    gain.gain.setValueAtTime(vol * 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private startClock(): void {
    this.stopClock();
    this.lastTickMs = performance.now();
    this.timerId = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = (now - this.lastTickMs) / 1000;
      this.lastTickMs = now;

      if (this.narrationAudio && !this.narrationAudio.paused) {
        this.state.currentTimeSec = this.narrationAudio.currentTime;
      } else {
        this.state.currentTimeSec = Math.min(
          this.state.durationSec,
          this.state.currentTimeSec + deltaSec
        );
      }

      this.updateSubtitleForCurrentTime();

      if (this.state.currentTimeSec >= this.state.durationSec) {
        this.handleTrackEnded();
      } else {
        this.emit();
      }
    }, 120);
  }

  private stopClock(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private updateSubtitleForCurrentTime(): void {
    const cue = getActiveCue(this.cues, this.state.currentTimeSec);
    this.state.activeSubtitle = cue ? cue.text : null;
  }

  private handleTrackEnded(): void {
    this.stopClock();
    this.state.isPlaying = false;
    this.state.isDucking = false;
    this.state.activeSubtitle = null;
    this.applyAllVolumes();
    this.emit();
  }
}

let singleton: CentralAudioManager | null = null;

export function getAudioManager(): CentralAudioManager {
  if (!singleton) {
    singleton = new CentralAudioManager();
  }
  return singleton;
}
