"use client";

import React, { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/animations/scroll";
import { getAudioManager } from "@/lib/audio-manager";
import { PROJECT_META } from "@/lib/chapters";
import { runRealPreload } from "@/lib/preloader";

const TOTAL_SEGMENTS = 24;

type ExitPhase = "idle" | "sync" | "collapse";

interface BootLoaderProps {
  onComplete: () => void;
}

function getStageForRatio(ratio: number, preloadDone: boolean): string {
  const { stages } = PROJECT_META.boot;
  if (preloadDone && ratio >= 0.999) return stages.ready;
  if (ratio < 0.14) return stages.init;
  if (ratio < 0.36) return stages.fonts;
  if (ratio < 0.54) return stages.poster;
  if (ratio < 0.9) return stages.frames;
  if (ratio < 0.95) return stages.subtitles;
  return stages.audio;
}

const CRT_TUBE_PATH =
  "M 74,34 Q 500,0 926,34 Q 968,38 974,78 Q 998,500 974,922 Q 968,962 926,966 Q 500,1000 74,966 Q 32,962 26,922 Q 2,500 26,78 Q 32,38 74,34 Z";

export function BootLoader({ onComplete }: BootLoaderProps) {
  const [displayRatio, setDisplayRatio] = useState(0);
  const [loadedBytes, setLoadedBytes] = useState(0);
  const [preloadDone, setPreloadDone] = useState(false);
  const [exitPhase, setExitPhase] = useState<ExitPhase>("idle");

  const targetRatioRef = useRef(0);
  const preloadDoneRef = useRef(false);
  const glitchSfxFiredRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    let active = true;
    let rafId = 0;
    const timeouts: number[] = [];
    const reduced = prefersReducedMotion();
    const maxStepPerSec = reduced ? 10 : 0.22;
    let lastTs = performance.now();
    let currentDisplay = 0;

    const manager = getAudioManager();
    manager.armBootAudio();

    const startExitSequence = () => {
      if (!active || completedRef.current) return;
      completedRef.current = true;

      if (reduced) {
        timeouts.push(
          window.setTimeout(() => {
            if (active) onComplete();
          }, 80)
        );
        return;
      }

      setExitPhase("sync");
      if (!glitchSfxFiredRef.current) {
        glitchSfxFiredRef.current = true;
        void manager.playBootGlitchSfx();
      }
      timeouts.push(
        window.setTimeout(() => {
          if (!active) return;
          setExitPhase("collapse");
          timeouts.push(
            window.setTimeout(() => {
              if (active) onComplete();
            }, 430)
          );
        }, 360)
      );
    };

    void runRealPreload((progress) => {
      if (!active) return;
      targetRatioRef.current = progress.ratio;
      setLoadedBytes(progress.loadedBytes);
      if (progress.done) {
        preloadDoneRef.current = true;
        setPreloadDone(true);
      }
    }).then((result) => {
      if (!active) return;
      manager.primeSubtitles(result.cuesByUrl);
      manager.primeGlitchAudio(result.glitchAudioBytes);
      preloadDoneRef.current = true;
      setPreloadDone(true);
      targetRatioRef.current = 1;
    });

    const tick = (now: number) => {
      if (!active) return;
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const ceiling = targetRatioRef.current;
      if (currentDisplay < ceiling) {
        currentDisplay = Math.min(ceiling, currentDisplay + maxStepPerSec * dt);
        setDisplayRatio(currentDisplay);
      }

      if (!reduced && !glitchSfxFiredRef.current && currentDisplay >= 0.85) {
        glitchSfxFiredRef.current = true;
        void manager.playBootGlitchSfx();
      }

      if (preloadDoneRef.current && currentDisplay >= 0.999) {
        setDisplayRatio(1);
        timeouts.push(
          window.setTimeout(() => {
            startExitSequence();
          }, reduced ? 20 : 280)
        );
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      for (const id of timeouts) {
        window.clearTimeout(id);
      }
    };
  }, [onComplete]);

  const filledCount = Math.round(displayRatio * TOTAL_SEGMENTS);
  const percent = Math.round(displayRatio * 100);
  const stageLabel =
    exitPhase === "sync"
      ? "SIGNAL HANDOFF // SYNCING"
      : getStageForRatio(displayRatio, preloadDone);

  const tubeExitClass =
    exitPhase === "sync"
      ? "crt-exit-sync"
      : exitPhase === "collapse"
        ? "crt-exit-collapse"
        : "";

  return (
    <section
      aria-label="Archive terminal loading"
      aria-busy={percent < 100}
      className="fixed inset-0 z-50 overflow-hidden bg-[#040406] p-4 sm:p-6 md:p-8"
    >
      {/* CRT Phosphor Tube Container with balanced outer bezel gap */}
      <div className="relative h-full w-full overflow-hidden">
        <div
          className={`crt-viewport relative flex h-full w-full flex-col justify-between overflow-hidden px-8 py-12 sm:px-16 sm:py-14 md:px-24 md:py-16 ${tubeExitClass}`}
        >
          {/* Analog Noise, Scanlines, and Glitch Tear Band */}
          <div
            className="crt-noise pointer-events-none absolute inset-0 z-20"
            aria-hidden="true"
          />
          <div
            className="crt-scanlines pointer-events-none absolute inset-0 z-20 opacity-80"
            aria-hidden="true"
          />
          <div
            className="crt-tear-band pointer-events-none absolute inset-x-0 top-0 z-20 h-3 bg-gradient-to-r from-red-400/15 via-[#EBE6DA]/20 to-cyan-300/15 blur-[1px]"
            aria-hidden="true"
          />

          {/* Extra RGB horizontal glitch slice bursts during exit sync-loss */}
          {exitPhase === "sync" && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-[24%] z-30 h-5 -translate-x-2 bg-gradient-to-r from-red-500/35 via-[#EBE6DA]/45 to-cyan-400/35 mix-blend-screen"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-[58%] z-30 h-2 translate-x-3 bg-gradient-to-r from-cyan-400/35 via-white/50 to-red-500/35 mix-blend-screen"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-[76%] z-30 h-4 -translate-x-1 bg-white/25"
              />
            </>
          )}

          {/* Top Row: Striped Earth / Signal Globe + Bold Italic Wordmark */}
          <div className="crt-glitch-flicker relative z-10 mx-auto flex w-full max-w-4xl items-center justify-center gap-6 pt-2 sm:gap-12">
            <svg
              viewBox="0 0 120 76"
              className="h-16 w-28 shrink-0 text-[#EDE7DA] drop-shadow-[-1.5px_0_0_rgba(255,72,72,0.5)] drop-shadow-[1.5px_0_0_rgba(70,225,255,0.45)] sm:h-24 sm:w-40 md:h-28 md:w-44"
              aria-hidden="true"
            >
              {[
                { y: 6, x1: 30, x2: 88, h: 4.5 },
                { y: 14, x1: 18, x2: 96, h: 4.5 },
                { y: 22, x1: 10, x2: 102, h: 4.5 },
                { y: 30, x1: 4, x2: 105, h: 4.5 },
                { y: 38, x1: 2, x2: 106, h: 4.5 },
                { y: 46, x1: 6, x2: 104, h: 4.5 },
                { y: 54, x1: 14, x2: 100, h: 4.5 },
                { y: 62, x1: 24, x2: 92, h: 4.5 },
                { y: 70, x1: 38, x2: 80, h: 3.5 },
              ].map((bar, idx) => (
                <rect
                  key={idx}
                  x={bar.x1}
                  y={bar.y}
                  width={bar.x2 - bar.x1}
                  height={bar.h}
                  fill="currentColor"
                />
              ))}
            </svg>

            <h1 className="font-crt-serif crt-phosphor select-none text-6xl font-bold italic leading-none tracking-[0.08em] sm:text-8xl md:text-[7.5rem]">
              {PROJECT_META.boot.wordmark}
            </h1>
          </div>

          {/* Middle Section: Website Identity + Working 24-Block Segmented Bar */}
          <div className="crt-glitch-flicker relative z-10 my-auto flex flex-col items-center text-center">
            <div className="crt-phosphor space-y-1 font-mono text-xs tracking-[0.08em] sm:text-sm md:text-base">
              <p>{PROJECT_META.boot.headline}</p>
              <p>{PROJECT_META.boot.subline}</p>
            </div>

            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label="Loading archive assets"
              className="crt-phosphor-box mt-10 w-full max-w-[490px] border-[2px] border-[#EDE7DA] p-[4px] sm:mt-12"
            >
              <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px] sm:gap-[4px]">
                {Array.from({ length: TOTAL_SEGMENTS }).map((_, index) => {
                  const isFilled = index < filledCount;
                  return (
                    <span
                      key={index}
                      className={`block h-6 transition-opacity duration-100 sm:h-8 ${
                        isFilled
                          ? "bg-[#EDE7DA] opacity-100 shadow-[0_0_8px_rgba(237,231,218,0.42)]"
                          : "bg-transparent opacity-15"
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="crt-phosphor mt-3 flex w-full max-w-[490px] items-center justify-between font-mono text-[10px] tracking-[0.14em] opacity-80 sm:text-[11px]">
              <span>{stageLabel}</span>
              <span>
                {loadedBytes > 0 ? `${(loadedBytes / 1024).toFixed(1)} KB · ` : ""}
                {String(percent).padStart(3, "0")}%
              </span>
            </div>
          </div>

          {/* Bottom Line: Website Attribution / Fiction Notice */}
          <p className="crt-phosphor relative z-10 text-center font-mono text-[10px] tracking-[0.06em] !text-[#D8C98A]/95 sm:text-xs">
            {PROJECT_META.boot.footer}
          </p>

          {/* Subtle warm-dark edge vignette */}
          <div
            className="pointer-events-none absolute inset-0 z-20"
            style={{
              background:
                "radial-gradient(ellipse at 50% 50%, transparent 58%, rgba(12, 6, 4, 0.48) 86%, rgba(4, 4, 6, 0.88) 100%)",
            }}
            aria-hidden="true"
          />
        </div>

        {/* Pronounced Curved CRT Barrel Bezel Mask */}
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-30 h-full w-full"
          aria-hidden="true"
        >
          <path
            fill="#040406"
            fillRule="evenodd"
            d={`M0 0 H1000 V1000 H0 Z ${CRT_TUBE_PATH}`}
          />
          <path
            fill="none"
            stroke="rgba(165, 92, 54, 0.32)"
            strokeWidth="2.5"
            d={CRT_TUBE_PATH}
          />
        </svg>
      </div>
    </section>
  );
}
