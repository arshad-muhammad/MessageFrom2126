import Link from "next/link";
import React from "react";

export default function MessagePage() {
  return (
    <section className="mx-auto min-h-[100dvh] max-w-3xl px-6 pb-28 pt-32">
      <p className="font-mono text-[11px] tracking-[0.22em] text-[var(--color-signal)]">
        RETURN CARRIER // 2026 → 2126
      </p>
      <h1 className="mt-4 font-display text-3xl font-normal tracking-[0.06em] text-[var(--color-text)] md:text-4xl">
        Transmit to 2126
      </h1>
      <p className="mt-4 font-body text-sm leading-relaxed text-[var(--color-text-muted)]">
        The visitor message submission interface backed by PostgreSQL and Prisma
        will be wired here during Chapter 07 implementation.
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
