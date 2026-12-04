import Link from "next/link";
import React from "react";
import { CHAPTERS } from "@/lib/chapters";

export default function DiscoveriesPage() {
  return (
    <section className="mx-auto min-h-[100dvh] max-w-4xl px-6 pb-28 pt-32">
      <p className="font-mono text-[11px] tracking-[0.22em] text-[var(--color-signal)]">
        CHAPTER DIRECTORY // 00–07
      </p>
      <h1 className="mt-4 font-display text-3xl font-normal tracking-[0.06em] text-[var(--color-text)] md:text-4xl">
        Chapters & Discoveries
      </h1>
      <p className="mt-3 max-w-xl font-body text-sm text-[var(--color-text-muted)]">
        Every phase of the transmission sequence, from initial carrier detection
        to the final return channel.
      </p>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {CHAPTERS.map((chapter) => (
          <div
            key={chapter.id}
            className="border border-[var(--color-border)] bg-[var(--color-surface)]/40 p-5"
          >
            <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--color-signal)]">
              {chapter.index} // {chapter.subtitle}
            </p>
            <h2 className="mt-2 font-display text-xl text-[var(--color-text)]">
              {chapter.title}
            </h2>
            <p className="mt-2 font-body text-xs leading-relaxed text-[var(--color-text-muted)]">
              {chapter.summary}
            </p>
            <p className="mt-4 font-mono text-[10px] text-[var(--color-text-subtle)]">
              {chapter.scrollBehavior}
            </p>
            {(chapter.id === "ch-01" || chapter.id === "ch-02") && (
              <Link
                href={chapter.id === "ch-01" ? "/chapters/01" : "/chapters/02"}
                className="mt-4 inline-block border border-[var(--color-signal)]/50 px-3 py-1.5 font-mono text-[10px] tracking-[0.16em] text-[var(--color-text)] transition-colors hover:border-[var(--color-signal)]"
              >
                OPEN CHAPTER {chapter.index} →
              </Link>
            )}
          </div>
        ))}
      </div>

      <div className="mt-8">
        <Link
          href="/"
          className="inline-block border border-[var(--color-border)] px-4 py-2 font-mono text-[11px] tracking-[0.18em] text-[var(--color-text)] transition-colors hover:border-[var(--color-signal)]"
        >
          RETURN TO SEQUENCE
        </Link>
      </div>
    </section>
  );
}
