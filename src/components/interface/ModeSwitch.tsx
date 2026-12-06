"use client";

import { usePathname } from "next/navigation";
import React from "react";
import { useExperience } from "./ExperienceProvider";

export function ModeSwitch() {
  const pathname = usePathname();
  const { mode, setMode } = useExperience();

  if (
    pathname === "/" ||
    pathname === "/archive" ||
    pathname === "/discoveries" ||
    pathname === "/about"
  ) {
    return null;
  }

  return (
    <div
      className="fixed bottom-5 right-5 z-40 flex items-center border border-[var(--color-border)] bg-[var(--color-void)]/90 font-mono text-[11px] tracking-[0.14em]"
      role="group"
      aria-label="Navigation mode"
    >
      <button
        type="button"
        onClick={() => setMode("experience")}
        aria-pressed={mode === "experience"}
        title="Guided scroll-driven narrative"
        className={`cursor-pointer px-3 py-1.5 transition-colors ${
          mode === "experience"
            ? "bg-[var(--color-surface)] text-[var(--color-text)]"
            : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        }`}
      >
        <span className="mr-1.5 inline-block h-1.5 w-1.5 align-middle bg-[var(--color-signal)] opacity-90"
          style={{ opacity: mode === "experience" ? 1 : 0.2 }}
        />
        EXPERIENCE
      </button>
      <span className="h-4 w-px bg-[var(--color-border)]" aria-hidden="true" />
      <button
        type="button"
        onClick={() => setMode("explore")}
        aria-pressed={mode === "explore"}
        title="Free chapter and archive navigation"
        className={`cursor-pointer px-3 py-1.5 transition-colors ${
          mode === "explore"
            ? "bg-[var(--color-surface)] text-[var(--color-text)]"
            : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        }`}
      >
        <span
          className="mr-1.5 inline-block h-1.5 w-1.5 align-middle bg-[var(--color-signal)]"
          style={{ opacity: mode === "explore" ? 1 : 0.2 }}
        />
        EXPLORE
      </button>
    </div>
  );
}
