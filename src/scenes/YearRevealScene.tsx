"use client";

import React, { useEffect, useRef, useState } from "react";
import { getGsapScroll, prefersReducedMotion } from "@/animations/scroll";

const REVEAL_CHARS = ["Y", "E", "A", "R", " ", "2", "0", "2", "6"];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function YearRevealScene() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const yearWrapRef = useRef<HTMLDivElement | null>(null);
  const scrollCueRef = useRef<HTMLDivElement | null>(null);
  const storyWrapRef = useRef<HTMLDivElement | null>(null);

  const targetProgressRef = useRef(0);
  const smoothedProgressRef = useRef(0);

  const [revealedCount, setRevealedCount] = useState(0);
  const [revealDone, setRevealDone] = useState(false);

  // Letter-by-letter fade reveal of "YEAR 2026" on pitch black
  useEffect(() => {
    if (prefersReducedMotion()) {
      setRevealedCount(REVEAL_CHARS.length);
      setRevealDone(true);
      return;
    }

    let idx = 0;
    let doneTimer = 0;
    const interval = window.setInterval(() => {
      idx += 1;
      setRevealedCount(idx);
      if (idx >= REVEAL_CHARS.length) {
        window.clearInterval(interval);
        doneTimer = window.setTimeout(() => {
          setRevealDone(true);
        }, 380);
      }
    }, 145);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(doneTimer);
    };
  }, []);

  // Crisp, tighter scroll transition: YEAR 2026 -> pure floating text -> black dissolve into Observatory
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || prefersReducedMotion()) return;

    const { gsap, ScrollTrigger } = getGsapScroll();
    const trigger = ScrollTrigger.create({
      trigger: section,
      start: "top top",
      end: "+=1150",
      pin: true,
      anticipatePin: 1,
      onUpdate: (self) => {
        targetProgressRef.current = self.progress;
      },
    });

    let active = true;
    let rafId = 0;

    const tick = () => {
      if (!active) return;
      const target = targetProgressRef.current;
      const prev = smoothedProgressRef.current;
      const next =
        Math.abs(target - prev) < 0.0004 ? target : prev + (target - prev) * 0.14;
      smoothedProgressRef.current = next;

      // YEAR 2026 fades out smoothly 0.04 -> 0.30
      if (yearWrapRef.current) {
        const outT = clamp((next - 0.04) / 0.26, 0, 1);
        const op = 1 - outT;
        const scale = 1 + outT * 0.12;
        const blur = outT * 10;
        yearWrapRef.current.style.opacity = op.toFixed(3);
        yearWrapRef.current.style.transform = `scale(${scale.toFixed(4)})`;
        yearWrapRef.current.style.filter =
          blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : "none";
      }

      // Scroll down cue dissolves immediately on scroll
      if (scrollCueRef.current) {
        const cueOut = clamp(next / 0.08, 0, 1);
        scrollCueRef.current.style.opacity = (1 - cueOut).toFixed(3);
      }

      // Floating scientist message (no box): enters 0.28 -> 0.48, holds, dissolves cleanly to pitch black by 0.94
      if (storyWrapRef.current) {
        const inT = clamp((next - 0.26) / 0.22, 0, 1);
        const outT = clamp((next - 0.74) / 0.2, 0, 1);
        const op = inT * (1 - outT);
        const y = (1 - inT) * 18 - outT * 18;
        const blur = (1 - inT) * 8 + outT * 10;

        storyWrapRef.current.style.opacity = op.toFixed(3);
        storyWrapRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        storyWrapRef.current.style.filter =
          blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : "none";
        storyWrapRef.current.style.visibility =
          op <= 0.01 ? "hidden" : "visible";
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      trigger.kill();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Year 2026 prologue"
      className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-black px-6"
    >
      {/* Pure Letter-by-Letter Fade Reveal: YEAR 2026 */}
      <div
        ref={yearWrapRef}
        className="pointer-events-none relative z-10 flex items-center justify-center will-change-transform"
      >
        <h1
          aria-label="YEAR 2026"
          className="font-opening-serif select-none text-center text-4xl font-light tracking-[0.28em] text-[#F2F4F0] sm:text-6xl md:text-7xl"
        >
          {REVEAL_CHARS.map((ch, idx) => {
            const visible = idx < revealedCount;
            return (
              <span
                key={idx}
                className="inline-block transition-all duration-700 ease-out"
                style={{
                  opacity: visible ? 1 : 0,
                  filter: visible ? "blur(0px)" : "blur(10px)",
                  transform: visible ? "translateY(0)" : "translateY(6px)",
                  minWidth: ch === " " ? "0.45em" : undefined,
                }}
              >
                {ch === " " ? "\u00A0" : ch}
              </span>
            );
          })}
        </h1>
      </div>

      {/* Pure Floating Typography (same style as YEAR 2026, no box, concise) */}
      <div
        ref={storyWrapRef}
        style={{ opacity: 0, visibility: "hidden" }}
        className="pointer-events-none absolute inset-x-0 z-20 mx-auto max-w-2xl px-6 text-center will-change-transform"
      >
        <p className="font-mono text-[10px] tracking-[0.28em] text-[#829D88]">
          OCTOBER 14, 2026 · 03:17 UTC
        </p>
        <p className="mt-5 font-opening-serif text-2xl font-light leading-[1.45] tracking-[0.03em] text-[#F2F4F0] sm:text-4xl">
          Night shift at Station Nine. Outside, Array Four just locked onto
          something impossible.
        </p>
        <p className="mt-8 font-mono text-[9px] tracking-[0.32em] text-[#D9DEDA]/55">
          SCROLL ↓
        </p>
      </div>

      {/* Scroll Down Indicator — appears ONLY after YEAR 2026 finishes revealing */}
      <div
        ref={scrollCueRef}
        className={`pointer-events-none absolute bottom-10 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-3 transition-opacity duration-700 ${
          revealDone ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 44 68" className="h-14 w-9 overflow-visible">
          <defs>
            <filter id="year-liquid-goo">
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation="3.2"
                result="blur"
              />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
                result="goo"
              />
              <feComposite in="SourceGraphic" in2="goo" operator="atop" />
            </filter>
          </defs>
          <line
            x1="22"
            y1="6"
            x2="22"
            y2="58"
            stroke="rgba(217, 222, 218, 0.16)"
            strokeWidth="1"
          />
          <g filter="url(#year-liquid-goo)">
            <ellipse
              cx="22"
              cy="11"
              rx="5.5"
              ry="4"
              fill="#D9DEDA"
              fillOpacity="0.72"
              className="liquid-meniscus-anim"
            />
            <ellipse
              cx="22"
              cy="30"
              rx="4.2"
              ry="6"
              fill="#E6EAE4"
              className="liquid-drop-anim"
            />
            <ellipse
              cx="22"
              cy="55"
              rx="6"
              ry="3"
              fill="#829D88"
              fillOpacity="0.6"
            />
          </g>
        </svg>
        <span className="font-mono text-[9px] tracking-[0.32em] text-[var(--color-text-muted)]/75">
          SCROLL
        </span>
      </div>
    </section>
  );
}
