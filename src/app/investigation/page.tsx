import Link from "next/link";
import React from "react";

export default function InvestigationPage() {
  return (
    <section className="mx-auto min-h-[100dvh] max-w-3xl px-6 pb-28 pt-32">
      <p className="font-mono text-[11px] tracking-[0.22em] text-[var(--color-signal)]">
        FORENSIC DOSSIER // CH 05–06
      </p>
      <h1 className="mt-4 font-display text-3xl font-normal tracking-[0.06em] text-[var(--color-text)] md:text-4xl">
        Archive Investigation
      </h1>
      <p className="mt-4 font-body text-sm leading-relaxed text-[var(--color-text-muted)]">
        Dedicated forensic workspace for comparing conflicting accounts and
        examining the Missing Century records. This view will connect directly to
        Chapters 05 and 06 as those modules are built.
      </p>
      <div className="mt-8">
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
