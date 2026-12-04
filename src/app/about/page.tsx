import Link from "next/link";
import React from "react";
import { PROJECT_META } from "@/lib/chapters";

export default function AboutPage() {
  return (
    <section className="mx-auto min-h-[100dvh] max-w-3xl px-6 pb-28 pt-32">
      <p className="font-mono text-[11px] tracking-[0.22em] text-[var(--color-signal)]">
        {PROJECT_META.classification}
      </p>
      <h1 className="mt-4 font-display text-3xl font-normal tracking-[0.06em] text-[var(--color-text)] md:text-4xl">
        About the Project
      </h1>

      <div className="mt-8 space-y-6 border-t border-[var(--color-border)] pt-8 font-body text-sm leading-relaxed text-[var(--color-text-muted)] md:text-base">
        <p>
          <strong className="font-normal text-[var(--color-text)]">
            A MESSAGE FROM 2126
          </strong>{" "}
          is a fictional speculative narrative presented as a classified
          scientific archive. It is not a real transmission from the future.
        </p>
        <p>
          The project explores how decisions made in 2026 might look when
          examined across a century of memory, distortion, and omission—allowing
          visitors to inspect archival evidence, compare conflicting historical
          records, and leave a message addressed to 2126.
        </p>
      </div>

      <div className="mt-10">
        <Link
          href="/"
          className="inline-block border border-[var(--color-border)] px-4 py-2 font-mono text-[11px] tracking-[0.18em] text-[var(--color-text)] transition-colors hover:border-[var(--color-signal)]"
        >
          RETURN TO TRANSMISSION
        </Link>
      </div>
    </section>
  );
}
