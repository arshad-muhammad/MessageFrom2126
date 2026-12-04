"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";
import { NAV_LINKS, PROJECT_META } from "@/lib/chapters";

export function TopBar() {
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/archive" || pathname === "/chapters/02") {
    return null;
  }

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between px-5 py-5 md:px-8 md:py-6">
      <Link
        href="/"
        className="pointer-events-auto inline-flex items-center gap-2.5 font-mono text-[11px] tracking-[0.2em] text-[var(--color-text)] transition-opacity hover:opacity-80"
      >
        <span
          className="inline-block h-2 w-2 border border-[var(--color-signal)] bg-[var(--color-signal)]/40"
          aria-hidden="true"
        />
        <span>{PROJECT_META.mark}</span>
      </Link>

      <nav
        aria-label="Primary archive navigation"
        className="pointer-events-auto flex items-center gap-5 font-mono text-[11px] tracking-[0.18em] transition-opacity duration-500 md:gap-7"
      >
        {NAV_LINKS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`transition-colors ${
                active
                  ? "text-[var(--color-signal)]"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
