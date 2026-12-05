"use client";

import React, { useEffect, useState } from "react";
import { prefersReducedMotion } from "@/animations/scroll";

interface InterferenceSlice {
  topPct: number;
  heightPx: number;
  shiftPx: number;
  tint: string;
  opacity: number;
}

const SLICE_TINTS = [
  "rgba(155, 183, 173, 0.22)",
  "rgba(236, 235, 228, 0.16)",
  "rgba(255, 80, 80, 0.14)",
  "rgba(120, 225, 240, 0.14)",
];

function buildInterferenceSlices(): InterferenceSlice[] {
  const count = 4 + Math.floor(Math.random() * 4);
  return Array.from({ length: count }, () => ({
    topPct: Math.random() * 94,
    heightPx: 1 + Math.floor(Math.random() * 5),
    shiftPx: (Math.random() - 0.5) * 38,
    tint: SLICE_TINTS[Math.floor(Math.random() * SLICE_TINTS.length)],
    opacity: 0.45 + Math.random() * 0.45,
  }));
}

/**
 * Occasional realistic analog transmission interference sweep across the entire viewport.
 * Non-blocking (pointer-events: none) and automatically silenced under reduced motion.
 */
export function GlobalSignalGlitch() {
  const [active, setActive] = useState(false);
  const [slices, setSlices] = useState<InterferenceSlice[]>([]);
  const [bandTopPct, setBandTopPct] = useState(32);

  useEffect(() => {
    if (prefersReducedMotion()) return;

    let stopped = false;
    const timers: number[] = [];

    const scheduleNext = () => {
      if (stopped) return;
      const waitMs = 11000 + Math.random() * 11000;
      const t = window.setTimeout(() => {
        if (stopped) return;
        if (document.hidden) {
          scheduleNext();
          return;
        }

        // 3 rapid analog tear sub-frames over ~210ms
        setActive(true);
        setSlices(buildInterferenceSlices());
        setBandTopPct(12 + Math.random() * 72);

        const f1 = window.setTimeout(() => {
          if (stopped) return;
          setSlices(buildInterferenceSlices());
          setBandTopPct(12 + Math.random() * 72);
        }, 70);

        const f2 = window.setTimeout(() => {
          if (stopped) return;
          setSlices(buildInterferenceSlices());
        }, 140);

        const end = window.setTimeout(() => {
          if (stopped) return;
          setActive(false);
          setSlices([]);
          scheduleNext();
        }, 220);

        timers.push(f1, f2, end);
      }, waitMs);

      timers.push(t);
    };

    scheduleNext();

    return () => {
      stopped = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="global-glitch-overlay pointer-events-none fixed inset-0 z-[9998] overflow-hidden"
    >
      <div className="crt-scanlines absolute inset-0 opacity-75" />

      {/* Subtle rolling vertical sync tracking bar */}
      <div
        className="absolute inset-x-0 h-[14vh] bg-gradient-to-b from-transparent via-white/[0.045] to-transparent"
        style={{ top: `${bandTopPct}%` }}
      />

      {/* Thin chromatic / static tear lines */}
      {slices.map((s, idx) => (
        <div
          key={idx}
          className="absolute inset-x-0"
          style={{
            top: `${s.topPct}%`,
            height: `${s.heightPx}px`,
            transform: `translate3d(${s.shiftPx}px, 0, 0)`,
            background: s.tint,
            opacity: s.opacity,
            boxShadow:
              "-2px 0 0 rgba(255, 70, 70, 0.28), 2px 0 0 rgba(90, 225, 245, 0.28)",
          }}
        />
      ))}
    </div>
  );
}
