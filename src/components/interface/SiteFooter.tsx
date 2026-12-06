"use client";

import { usePathname } from "next/navigation";
import React from "react";
import { PROJECT_META } from "@/lib/chapters";

const DOCUMENT_ROUTES = new Set([
  "/about",
  "/discoveries",
  "/investigation",
  "/message",
]);

export function SiteFooter() {
  const pathname = usePathname();

  if (!DOCUMENT_ROUTES.has(pathname)) {
    return null;
  }

  return (
    <footer className="mx-auto max-w-4xl px-6 pb-20 pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-t border-[var(--color-border)] pt-6">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--color-text-subtle)]">
          {PROJECT_META.title} · {PROJECT_META.mark}
        </span>
        <span className="text-sm text-[var(--color-text)]">
          <span className="mr-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--color-text-subtle)]">
            Verified Team
          </span>
          <span className="font-display font-medium tracking-[0.01em]">
            {PROJECT_META.team.name}
          </span>{" "}
          <span className="font-mono text-xs tracking-[0.08em] text-[var(--color-signal)]">
            ({PROJECT_META.team.id})
          </span>
        </span>
      </div>
    </footer>
  );
}
