"use client";

import React, { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/animations/scroll";
import { getAudioManager } from "@/lib/audio-manager";

const REVEAL_CHARS = [
  "L",
  "E",
  "T",
  "'",
  "S",
  " ",
  "D",
  "I",
  "S",
  "C",
  "O",
  "V",
  "E",
  "R",
];

type PreludeStage = "black-reveal" | "glitch" | "light-flood";

interface DiscoveryPreludeSceneProps {
  onContinue: () => void;
}

export function DiscoveryPreludeScene({
  onContinue,
}: DiscoveryPreludeSceneProps) {
  const [revealedCount, setRevealedCount] = useState(0);
  const [stage, setStage] = useState<PreludeStage>("black-reveal");
  const [floodProgress, setFloodProgress] = useState(0);
  const continuedRef = useRef(false);

  const finishTransition = () => {
    if (continuedRef.current) return;
    continuedRef.current = true;
    onContinue();
  };

  useEffect(() => {
    if (prefersReducedMotion()) {
      setRevealedCount(REVEAL_CHARS.length);
      setStage("light-flood");
      setFloodProgress(1);
      const t = window.setTimeout(finishTransition, 300);
      return () => window.clearTimeout(t);
    }

    let idx = 0;
    const timeouts: number[] = [];
    const interval = window.setInterval(() => {
      idx += 1;
      setRevealedCount(idx);
      if (idx >= REVEAL_CHARS.length) {
        window.clearInterval(interval);
        const t1 = window.setTimeout(() => {
          setStage("glitch");
          void getAudioManager().playBootGlitchSfx();
          const t2 = window.setTimeout(() => {
            setStage("light-flood");
          }, 260);
          timeouts.push(t2);
        }, 700);
        timeouts.push(t1);
      }
    }, 85);

    return () => {
      window.clearInterval(interval);
      for (const id of timeouts) window.clearTimeout(id);
    };
  }, []);

  // Smooth dark -> silver-white daylight light flood
  useEffect(() => {
    if (stage !== "light-flood" || prefersReducedMotion()) return;

    let rafId = 0;
    const start = performance.now();
    const duration = 1450;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Cubic ease-in-out
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setFloodProgress(eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        window.setTimeout(finishTransition, 120);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [stage]);

  if (stage === "black-reveal") {
    return (
      <section
        aria-label="Entering space discovery"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black px-6 text-center"
      >
        <h1
          aria-label="LET'S DISCOVER"
          className="font-opening-serif select-none text-3xl font-light tracking-[0.26em] text-[#eeeff2] sm:text-5xl md:text-6xl"
        >
          {REVEAL_CHARS.map((ch, idx) => {
            const visible = idx < revealedCount;
            return (
              <span
                key={idx}
                className="inline-block transition-all duration-500 ease-out"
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
      </section>
    );
  }

  if (stage === "glitch") {
    return (
      <section
        aria-hidden="true"
        className="fixed inset-0 z-50 overflow-hidden bg-black"
      >
        <div className="screen-glitch-burst pointer-events-none absolute inset-0">
          <div className="crt-scanlines absolute inset-0 opacity-85" />
          <div className="absolute inset-x-0 top-[24%] h-3 -translate-x-4 bg-white/30 mix-blend-screen" />
          <div className="absolute inset-x-0 top-[56%] h-6 translate-x-5 bg-[#eeeff2]/35 mix-blend-screen" />
          <div className="absolute inset-x-0 top-[78%] h-2 -translate-x-2 bg-white/25" />
        </div>
      </section>
    );
  }

  // True dark (#000000) -> silver winter daylight (#eeeff2) flood
  const radiusPct = floodProgress * 155;
  const edgeSoftness = 18 + floodProgress * 32;

  return (
    <section
      aria-label="Illuminating silver winter sky"
      onClick={() => {
        getAudioManager().playEffect("signal-lock");
      }}
      className="fixed inset-0 z-50 overflow-hidden bg-black"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 50%, #eeeff2 0%, #d8d7d3 ${Math.max(
            0,
            radiusPct - edgeSoftness
          ).toFixed(1)}%, #3a393c ${Math.max(
            0,
            radiusPct - 4
          ).toFixed(1)}%, #000000 ${(radiusPct + 8).toFixed(1)}%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[#eeeff2] transition-opacity duration-300"
        style={{
          opacity: Math.max(0, (floodProgress - 0.72) / 0.28),
        }}
      />
    </section>
  );
}
