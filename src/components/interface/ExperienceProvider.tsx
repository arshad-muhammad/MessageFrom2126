"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { type AudioSnapshot, getAudioManager } from "@/lib/audio-manager";
import { type ChapterId, type ExperienceMode } from "@/lib/chapters";

const MODE_STORAGE_KEY = "amf2126:experience-mode:v1";

interface ExperienceContextValue {
  mode: ExperienceMode;
  setMode: (mode: ExperienceMode) => void;
  isBootComplete: boolean;
  completeBoot: () => void;
  hasEntered: boolean;
  activeChapterId: ChapterId;
  setActiveChapterId: (id: ChapterId) => void;
  beginTransmission: (options: { withSound: boolean }) => Promise<void>;
  jumpToChapter: (
    id: ChapterId,
    options?: { autoPlayNarration?: boolean }
  ) => Promise<void>;
}

const ExperienceContext = createContext<ExperienceContextValue | null>(null);

const SERVER_AUDIO_SNAPSHOT: AudioSnapshot = {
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
  channels: {
    narration: { volume: 0.92, muted: false, label: "NARRATION" },
    ambience: { volume: 0.45, muted: false, label: "AMBIENCE" },
    music: { volume: 0.65, muted: false, label: "MUSIC" },
    effects: { volume: 0.55, muted: false, label: "EFFECTS" },
    transmission: { volume: 0.88, muted: false, label: "TRANSMISSION" },
  },
};

export function useAudioState(): AudioSnapshot {
  const manager = useMemo(() => getAudioManager(), []);
  return useSyncExternalStore(
    manager.subscribe,
    manager.getSnapshot,
    () => SERVER_AUDIO_SNAPSHOT
  );
}

export function ExperienceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mode, setModeState] = useState<ExperienceMode>("experience");
  const [isBootComplete, setIsBootComplete] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const [activeChapterId, setActiveChapterId] = useState<ChapterId>("opening");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MODE_STORAGE_KEY);
      if (saved === "experience" || saved === "explore") {
        setModeState(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setMode = useCallback((nextMode: ExperienceMode) => {
    setModeState(nextMode);
    getAudioManager().playEffect("click");
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const completeBoot = useCallback(() => {
    setIsBootComplete(true);
    setHasEntered(true);
    setActiveChapterId("opening");
    void getAudioManager().unlockAndStart({
      withSound: true,
      chapterId: "opening",
      skipInitialNarration: true,
    });
  }, []);

  const beginTransmission = useCallback(
    async ({ withSound }: { withSound: boolean }) => {
      setHasEntered(true);
      setActiveChapterId("opening");
      await getAudioManager().unlockAndStart({
        withSound,
        chapterId: "opening",
      });
    },
    []
  );

  const jumpToChapter = useCallback(
    async (id: ChapterId, options?: { autoPlayNarration?: boolean }) => {
      const autoPlay = options?.autoPlayNarration ?? true;
      setActiveChapterId(id);
      setHasEntered(true);
      const manager = getAudioManager();
      if (!manager.getSnapshot().unlocked) {
        await manager.unlockAndStart({
          withSound: true,
          chapterId: id,
          skipInitialNarration: !autoPlay,
        });
      } else {
        await manager.enterChapter(id, { autoPlayNarration: autoPlay });
      }
    },
    []
  );

  const value = useMemo<ExperienceContextValue>(
    () => ({
      mode,
      setMode,
      isBootComplete,
      completeBoot,
      hasEntered,
      activeChapterId,
      setActiveChapterId,
      beginTransmission,
      jumpToChapter,
    }),
    [
      mode,
      setMode,
      isBootComplete,
      completeBoot,
      hasEntered,
      activeChapterId,
      beginTransmission,
      jumpToChapter,
    ]
  );

  return (
    <ExperienceContext.Provider value={value}>
      {children}
    </ExperienceContext.Provider>
  );
}

export function useExperience(): ExperienceContextValue {
  const ctx = useContext(ExperienceContext);
  if (!ctx) {
    throw new Error("useExperience must be used inside ExperienceProvider");
  }
  return ctx;
}
