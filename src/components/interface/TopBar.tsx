"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { NAV_LINKS } from "@/lib/chapters";
import { useExperience } from "./ExperienceProvider";

export function TopBar() {
  const pathname = usePathname();
  const { isBootComplete } = useExperience();

  const [visible, setVisible] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  const isHoveringNavRef = useRef(false);
  const lastWindowYRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [pillStyle, setPillStyle] = useState<{
    left: number;
    width: number;
    opacity: number;
  }>({ left: 0, width: 0, opacity: 0 });

  const activeIdx = NAV_LINKS.findIndex((item) => item.href === pathname);

  const syncPillToIndex = useCallback((idx: number | null) => {
    if (idx === null || idx < 0) {
      setPillStyle((prev) => ({ ...prev, opacity: 0 }));
      return;
    }
    const el = linkRefs.current[idx];
    if (!el) return;
    setPillStyle({
      left: el.offsetLeft,
      width: el.offsetWidth,
      opacity: 1,
    });
  }, []);

  useEffect(() => {
    const targetIdx = hoveredIdx !== null ? hoveredIdx : activeIdx >= 0 ? activeIdx : null;
    syncPillToIndex(targetIdx);
  }, [hoveredIdx, activeIdx, syncPillToIndex, visible]);

  useEffect(() => {
    setVisible(false);
    lastWindowYRef.current = typeof window !== "undefined" ? window.scrollY || 0 : 0;
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const showNav = () => setVisible(true);
    const hideNav = () => {
      if (!isHoveringNavRef.current) {
        setVisible(false);
      }
    };

    const onScroll = (ev: Event) => {
      const target = ev.target;
      if (
        target instanceof HTMLElement &&
        target.scrollHeight > target.clientHeight + 8
      ) {
        const y = target.scrollTop;
        const max = target.scrollHeight - target.clientHeight;
        const prev = Number(target.dataset.navLastScroll ?? y);
        const delta = y - prev;
        target.dataset.navLastScroll = String(y);
        setScrollProgress(max > 8 ? Math.min(1, Math.max(0, y / max)) : 0);

        if (delta < -4) showNav();
        else if (delta > 4) hideNav();
        return;
      }

      const y = window.scrollY || 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const delta = y - lastWindowYRef.current;
      lastWindowYRef.current = y;
      setScrollProgress(max > 8 ? Math.min(1, Math.max(0, y / max)) : 0);

      if (delta < -4) showNav();
      else if (delta > 4) hideNav();
    };

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < -4) {
        showNav();
      } else if (e.deltaY > 4) {
        hideNav();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        touchStartYRef.current = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartYRef.current === null || e.touches.length === 0) return;
      const currentY = e.touches[0].clientY;
      const diff = touchStartYRef.current - currentY; // >0 = scrolling down, <0 = scrolling up
      if (diff < -10) {
        showNav();
        touchStartYRef.current = currentY;
      } else if (diff > 10) {
        hideNav();
        touchStartYRef.current = currentY;
      }
    };

    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("wheel", onWheel, { capture: true, passive: true });
    window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    window.addEventListener("touchmove", onTouchMove, { capture: true, passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("touchstart", onTouchStart, { capture: true });
      window.removeEventListener("touchmove", onTouchMove, { capture: true });
    };
  }, []);

  if (pathname === "/" && !isBootComplete) {
    return null;
  }

  return (
    <header className="pointer-events-none fixed inset-x-0 top-6 z-[42] flex justify-center px-3">
      <nav
        aria-label="Primary archive navigation"
        data-visible={visible ? "true" : "false"}
        onMouseEnter={() => {
          isHoveringNavRef.current = true;
        }}
        onMouseLeave={() => {
          isHoveringNavRef.current = false;
          setHoveredIdx(null);
        }}
        className="liquid-glass-nav relative flex items-center gap-2 rounded-full px-2.5 py-1.5 sm:gap-3 sm:px-3"
      >
        <Link
          href="/"
          aria-label="A Message From 2126 — Home"
          onMouseEnter={() => setHoveredIdx(null)}
          className="group flex items-center gap-2 rounded-full pr-1 transition-opacity hover:opacity-95"
        >
          <span className="liquid-glass-orb relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
            <img
              src="/icon.ico"
              alt=""
              width={15}
              height={15}
              className="relative z-10 h-[15px] w-[15px] rounded-[3px] object-contain transition-transform duration-300 group-hover:scale-110"
            />
          </span>
          <span className="hidden font-display text-[11px] font-medium tracking-[0.16em] text-[#D9DEDA] sm:inline">
            2126
          </span>
        </Link>

        <span
          className="h-3.5 w-px shrink-0 bg-[#D9DEDA]/15"
          aria-hidden="true"
        />

        <div
          className="relative flex items-center gap-0.5 sm:gap-1"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Smooth sliding liquid highlight between nav items */}
          <span
            aria-hidden="true"
            className="liquid-nav-pill"
            style={{
              width: `${pillStyle.width}px`,
              opacity: pillStyle.opacity,
              transform: `translate3d(${pillStyle.left}px, -50%, 0) scale(${
                hoveredIdx !== null ? 1.03 : 1
              })`,
            }}
          />

          {NAV_LINKS.map((item, idx) => {
            const active = pathname === item.href;
            const highlighted = hoveredIdx === idx || (hoveredIdx === null && active);
            return (
              <Link
                key={item.href}
                ref={(el) => {
                  linkRefs.current[idx] = el;
                }}
                href={item.href}
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className={`relative z-10 rounded-full px-2.5 py-1 font-mono text-[10px] tracking-[0.15em] transition-colors duration-300 sm:px-3 ${
                  highlighted
                    ? active && hoveredIdx === null
                      ? "text-[#829D88]"
                      : "text-[#F4F3EE]"
                    : "text-[#D9DEDA]/72"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        {/* Hairline scroll progress filament */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-5 right-5 h-[1px] overflow-hidden rounded-full transition-opacity duration-300"
          style={{ opacity: scrollProgress > 0.01 ? 0.85 : 0 }}
        >
          <span
            className="block h-full bg-[#829D88] transition-[width] duration-150 ease-out"
            style={{ width: `${(scrollProgress * 100).toFixed(1)}%` }}
          />
        </span>
      </nav>
    </header>
  );
}
