"use client";

import { usePathname } from "next/navigation";
import React, { useState } from "react";
import { getAudioManager } from "@/lib/audio-manager";
import { type AudioChannelId } from "@/lib/chapters";
import { useAudioState, useExperience } from "../interface/ExperienceProvider";

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const CHANNEL_ORDER: AudioChannelId[] = [
  "narration",
  "ambience",
  "music",
  "effects",
  "transmission",
];

export function AudioController() {
  const pathname = usePathname();
  const { hasEntered } = useExperience();
  const audio = useAudioState();
  const [mixerOpen, setMixerOpen] = useState(false);

  if (
    !hasEntered ||
    pathname === "/" ||
    pathname === "/archive" ||
    pathname === "/discoveries" ||
    pathname === "/about"
  ) {
    return null;
  }

  const manager = getAudioManager();

  return (
    <div className="fixed bottom-5 left-5 z-40 flex flex-col items-start gap-2 md:left-1/2 md:-translate-x-1/2 md:items-center">
      {mixerOpen && (
        <div
          className="w-72 border border-[var(--color-border-strong)] bg-[var(--color-void)]/95 p-3 font-mono text-[10px] tracking-[0.14em]"
          role="dialog"
          aria-label="Audio channel mixer"
        >
          <div className="mb-2.5 flex items-center justify-between border-b border-[var(--color-border)] pb-1.5 text-[var(--color-text-muted)]">
            <span>CHANNEL MATRIX</span>
            <span>{audio.isDucking ? "DUCKING ACTIVE" : "NOMINAL"}</span>
          </div>

          <div className="space-y-2.5">
            {CHANNEL_ORDER.map((id) => {
              const ch = audio.channels[id];
              return (
                <div key={id} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => manager.setChannelMuted(id, !ch.muted)}
                    className={`w-24 cursor-pointer text-left transition-colors ${
                      ch.muted
                        ? "text-[var(--color-text-subtle)] line-through"
                        : "text-[var(--color-text)]"
                    }`}
                  >
                    {ch.label}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(ch.volume * 100)}
                    onChange={(e) =>
                      manager.setChannelVolume(
                        id,
                        Number(e.target.value) / 100
                      )
                    }
                    aria-label={`${ch.label} volume`}
                    className="h-1 flex-1 cursor-pointer accent-[var(--color-signal)]"
                  />
                  <span className="w-7 text-right text-[var(--color-text-muted)]">
                    {ch.muted ? "M" : Math.round(ch.volume * 100)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border border-[var(--color-border)] bg-[var(--color-void)]/90 px-3 py-1.5 font-mono text-[11px] tracking-[0.14em]">
        <button
          type="button"
          onClick={() => manager.togglePlayPause()}
          disabled={audio.durationSec <= 0}
          className="cursor-pointer text-[var(--color-text)] transition-colors hover:text-[var(--color-signal)] disabled:cursor-default disabled:opacity-40"
        >
          {audio.isPlaying ? "PAUSE" : "PLAY"}
        </button>

        <span className="h-3 w-px bg-[var(--color-border)]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => manager.replay()}
          disabled={audio.durationSec <= 0}
          className="cursor-pointer text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)] disabled:cursor-default disabled:opacity-40"
        >
          REPLAY
        </button>

        <button
          type="button"
          onClick={() => manager.skip()}
          disabled={audio.durationSec <= 0}
          className="cursor-pointer text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)] disabled:cursor-default disabled:opacity-40"
        >
          SKIP
        </button>

        {audio.durationSec > 0 && (
          <span className="hidden text-[10px] text-[var(--color-text-subtle)] sm:inline">
            {formatTime(audio.currentTimeSec)}/{formatTime(audio.durationSec)}
          </span>
        )}

        <span className="h-3 w-px bg-[var(--color-border)]" aria-hidden="true" />

        <button
          type="button"
          onClick={() =>
            audio.autoplayBlocked
              ? manager.setSoundEnabled(true)
              : manager.setSoundEnabled(!audio.soundEnabled)
          }
          aria-pressed={audio.soundEnabled}
          className={`cursor-pointer transition-colors ${
            audio.autoplayBlocked
              ? "text-[var(--color-signal)] animate-pulse"
              : audio.soundEnabled
                ? "text-[var(--color-signal)]"
                : "text-[var(--color-text-subtle)]"
          }`}
        >
          {audio.autoplayBlocked
            ? "TAP FOR AUDIO"
            : audio.soundEnabled
              ? "AUDIO ON"
              : "MUTED"}
        </button>

        <button
          type="button"
          onClick={() => manager.setSubtitlesEnabled(!audio.subtitlesEnabled)}
          aria-pressed={audio.subtitlesEnabled}
          className={`cursor-pointer transition-colors ${
            audio.subtitlesEnabled
              ? "text-[var(--color-text)]"
              : "text-[var(--color-text-subtle)]"
          }`}
        >
          CC
        </button>

        <button
          type="button"
          onClick={() => setMixerOpen((open) => !open)}
          aria-expanded={mixerOpen}
          className="cursor-pointer text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)]"
        >
          {mixerOpen ? "CHANNELS −" : "CHANNELS +"}
        </button>
      </div>
    </div>
  );
}
