"use client";

import { usePathname } from "next/navigation";
import React from "react";
import { useAudioState, useExperience } from "../interface/ExperienceProvider";

export function SubtitleBar() {
  const pathname = usePathname();
  const { hasEntered, activeChapterId } = useExperience();
  const audio = useAudioState();

  if (
    pathname === "/archive" ||
    !hasEntered ||
    !audio.subtitlesEnabled ||
    !audio.activeSubtitle
  ) {
    return null;
  }

  const isCleanScene =
    (pathname === "/" && activeChapterId === "opening") ||
    pathname === "/chapters/02";
  // Keep subtitles hidden on pure minimalist scenes when audio is active; show cleanly when muted
  if (isCleanScene && audio.soundEnabled && !audio.autoplayBlocked) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-14 z-30 flex justify-center px-6 md:bottom-16"
    >
      <p
        className={`max-w-xl text-center font-body text-xs leading-relaxed md:text-sm ${
          isCleanScene
            ? "text-[var(--color-text-muted)]"
            : "border border-[var(--color-border)] bg-[var(--color-void)]/90 px-4 py-2 text-[var(--color-text)]"
        }`}
      >
        {audio.activeSubtitle}
      </p>
    </div>
  );
}
