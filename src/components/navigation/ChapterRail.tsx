"use client";

import { usePathname, useRouter } from "next/navigation";
import React from "react";
import { CHAPTERS } from "@/lib/chapters";
import { useExperience } from "../interface/ExperienceProvider";

export function ChapterRail() {
  const pathname = usePathname();
  const router = useRouter();
  const { hasEntered, activeChapterId, mode, jumpToChapter } =
    useExperience();

  if (pathname === "/" || pathname === "/archive" || pathname === "/chapters/02") {
    return null;
  }

  if (!hasEntered && mode !== "explore") {
    return null;
  }

  return (
    <aside
      aria-label="Chapter progress"
      className="fixed left-5 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-3 md:flex"
    >
      {CHAPTERS.map((chapter) => {
        const isActive = chapter.id === activeChapterId;
        const canJump = mode === "explore" || hasEntered;

        return (
          <button
            key={chapter.id}
            type="button"
            disabled={!canJump}
            onClick={() => {
              void jumpToChapter(chapter.id, { autoPlayNarration: false });
              const el = document.getElementById(chapter.anchorId);
              if (el) {
                el.scrollIntoView({ behavior: "smooth" });
                return;
              }
              if (chapter.id === "ch-01") {
                router.push("/chapters/01");
              } else if (chapter.id === "ch-02") {
                router.push("/chapters/02");
              } else if (chapter.id === "opening") {
                router.push("/");
              }
            }}
            aria-current={isActive ? "step" : undefined}
            title={`${chapter.index} — ${chapter.title}`}
            className="group flex cursor-pointer items-center gap-2.5 text-left font-mono text-[10px] tracking-[0.16em]"
          >
            <span
              className={`block h-px transition-all duration-300 ${
                isActive
                  ? "w-6 bg-[var(--color-signal)]"
                  : "w-3 bg-[var(--color-border-strong)] group-hover:w-5 group-hover:bg-[var(--color-text-muted)]"
              }`}
            />
            <span
              className={`transition-colors ${
                isActive
                  ? "text-[var(--color-signal)]"
                  : "text-[var(--color-text-subtle)] group-hover:text-[var(--color-text)]"
              }`}
            >
              {chapter.index}
            </span>
          </button>
        );
      })}
    </aside>
  );
}
