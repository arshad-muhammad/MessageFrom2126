"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { getGsapScroll, prefersReducedMotion } from "@/animations/scroll";
import { FacilityCorridorBackdrop } from "@/components/chapters/FacilityCorridorBackdrop";
import { SignalWaveform } from "@/components/chapters/SignalWaveform";
import { useAudioState, useExperience } from "@/components/interface/ExperienceProvider";
import { getAudioManager } from "@/lib/audio-manager";
import {
  CH01_EVIDENCE_RECORDS,
  CH01_FACILITY_TIMELINE,
  CH01_META,
  CH01_NARRATION_BEATS,
} from "@/lib/chapter-01";
import { getPreloadedFrames, setPreloadedFrames } from "@/lib/media-cache";
import { extractVideoFrames } from "@/lib/video-frames";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawBitmapCover(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  w: number,
  h: number
) {
  const ir = bitmap.width / bitmap.height;
  const cr = w / h;
  let dw = w;
  let dh = h;
  let ox = 0;
  let oy = 0;
  if (cr > ir) {
    dw = w;
    dh = w / ir;
    oy = (h - dh) * 0.5;
  } else {
    dh = h;
    dw = h * ir;
    ox = (w - dw) * 0.5;
  }
  ctx.drawImage(bitmap, ox, oy, dw, dh);
}

type StagePhase =
  | "corridor"
  | "fpv-console"
  | "glitch-popup"
  | "signal-crack"
  | "blackout"
  | "new-message";

type InspectorDrawer = "none" | "signal" | "evidence" | "timeline";

function getPhaseFromProgress(p: number): StagePhase {
  if (p < 0.27) return "corridor";
  if (p < 0.48) return "fpv-console";
  if (p < 0.62) return "glitch-popup";
  if (p < 0.76) return "signal-crack";
  if (p < 0.85) return "blackout";
  return "new-message";
}

export function DiscoveryScene({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const router = useRouter();
  const { jumpToChapter } = useExperience();
  const audio = useAudioState();
  const [exitingToCh02, setExitingToCh02] = useState(false);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const crtOverlayRef = useRef<HTMLDivElement | null>(null);

  const corridorFramesRef = useRef<ImageBitmap[]>([]);
  const fpvFramesRef = useRef<ImageBitmap[]>([]);
  const lastRenderKeyRef = useRef<string>("");
  const preloadStartedRef = useRef(false);

  const targetProgressRef = useRef(0);
  const smoothedProgressRef = useRef(0);
  const activeBeatRef = useRef(-1);
  const lastPhaseRef = useRef<StagePhase>("corridor");
  const isActiveInViewRef = useRef(!embedded);

  const [phase, setPhase] = useState<StagePhase>("corridor");
  const [framesReady, setFramesReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [inspector, setInspector] = useState<InspectorDrawer>("none");
  const [selectedEvidenceIdx, setSelectedEvidenceIdx] = useState(0);
  const [selectedLogCode, setSelectedLogCode] = useState(
    CH01_FACILITY_TIMELINE[1].code
  );

  const speakBeatIdx = useCallback((idx: number) => {
    const beat = CH01_NARRATION_BEATS[idx];
    if (!beat) return;
    void getAudioManager().playStoryBeat({
      label: beat.label,
      text: beat.narrationText,
      durationSec: beat.durationSec,
    });
  }, []);

  const drawScrubbedFrame = useCallback((p: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const cFrames = corridorFramesRef.current;
    const fFrames = fpvFramesRef.current;
    if (cFrames.length === 0 && fFrames.length === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      lastRenderKeyRef.current = "";
    }

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const cProg = clamp(p / 0.28, 0, 1);
    const fProg = clamp((p - 0.26) / 0.7, 0, 1);
    const cIdx =
      cFrames.length > 0 ? Math.round(cProg * (cFrames.length - 1)) : -1;
    const fIdx =
      fFrames.length > 0 ? Math.round(fProg * (fFrames.length - 1)) : -1;
    const blend = clamp((p - 0.24) / 0.05, 0, 1);
    const blendKey = Math.round(blend * 20);

    const key = `${cIdx}:${fIdx}:${blendKey}`;
    if (lastRenderKeyRef.current === key) return;
    lastRenderKeyRef.current = key;

    ctx.fillStyle = "#080A0B";
    ctx.fillRect(0, 0, w, h);

    if (blend < 1 && cIdx >= 0 && cFrames[cIdx]) {
      ctx.globalAlpha = 1;
      drawBitmapCover(ctx, cFrames[cIdx], w, h);
    }

    if (blend > 0 && fIdx >= 0 && fFrames[fIdx]) {
      ctx.globalAlpha = blend;
      drawBitmapCover(ctx, fFrames[fIdx], w, h);
    }
    ctx.globalAlpha = 1;
  }, []);

  // Synchronize ALL overlay text physically with the CRT video (flicker, glitch jitter, blackout power-cut)
  const syncCrtOverlayPhysics = useCallback((p: number, timeMs: number) => {
    const el = crtOverlayRef.current;
    if (!el) return;

    // Fade in once inside the FPV monitor (0.26 -> 0.30)
    const enterAlpha = clamp((p - 0.25) / 0.05, 0, 1);

    // During blackout (0.75 -> 0.85), cut ALL overlay text to zero as the screen goes dead
    if (p >= 0.75 && p < 0.85) {
      el.style.opacity = "0";
      el.style.transform = "scaleY(0.02)";
      el.style.filter = "brightness(2)";
      el.style.pointerEvents = "none";
      return;
    }

    el.style.pointerEvents = p >= 0.27 ? "auto" : "none";

    // Intensity ramps up during glitch-popup (0.48..0.62) and peaks during signal-crack (0.62..0.75)
    const crackIntensity =
      p >= 0.62 && p < 0.75
        ? 1
        : p >= 0.48 && p < 0.62
          ? 0.45
          : 0.04;

    // Pseudo-random deterministic CRT horizontal sync slip & flicker when lagging/glitching
    const n1 = Math.sin(timeMs * 0.047 + p * 190);
    const n2 = Math.cos(timeMs * 0.083 + p * 310);
    const burst = Math.abs(n1 * n2) > 0.72 ? 1 : 0;

    const jitterX =
      crackIntensity > 0.2 && burst ? n1 * 9 * crackIntensity : 0;
    const skewX =
      crackIntensity > 0.2 && burst ? n2 * 1.8 * crackIntensity : 0;
    const flicker =
      crackIntensity > 0.2 && burst
        ? 0.45 + 0.55 * Math.abs(n2)
        : 0.94 + 0.06 * Math.sin(timeMs * 0.015);
    const blurPx =
      crackIntensity > 0.5 && burst ? Math.abs(n1) * 1.8 : 0;

    el.style.opacity = (enterAlpha * flicker).toFixed(3);
    el.style.transform = `translate3d(${jitterX.toFixed(1)}px, 0, 0) skewX(${skewX.toFixed(2)}deg)`;
    el.style.filter = blurPx > 0.2 ? `blur(${blurPx.toFixed(1)}px)` : "none";
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadBothSequences = async () => {
      if (preloadStartedRef.current) return;
      preloadStartedRef.current = true;

      const loadOne = async (
        src: string,
        count: number
      ): Promise<ImageBitmap[]> => {
        const cached = getPreloadedFrames(src);
        if (cached && cached.length > 0) return cached;
        const frames = await extractVideoFrames(src, count, () => {});
        if (frames.length > 0) {
          setPreloadedFrames(src, frames);
        }
        return frames;
      };

      const [cFrames, fFrames] = await Promise.all([
        loadOne(CH01_META.videos.corridorZoom, 56),
        loadOne(CH01_META.videos.crtFpv, 64),
      ]);

      if (cancelled) return;
      corridorFramesRef.current = cFrames;
      fpvFramesRef.current = fFrames;
      if (cFrames.length > 0 || fFrames.length > 0) {
        setFramesReady(true);
        lastRenderKeyRef.current = "";
        drawScrubbedFrame(smoothedProgressRef.current);
      }
    };

    if (!embedded) {
      void loadBothSequences();
      return () => {
        cancelled = true;
      };
    }

    const checkProximity = () => {
      const el = wrapperRef.current;
      if (!el || preloadStartedRef.current) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 4) {
        window.removeEventListener("scroll", checkProximity);
        void loadBothSequences();
      }
    };

    window.addEventListener("scroll", checkProximity, { passive: true });
    checkProximity();

    return () => {
      cancelled = true;
      window.removeEventListener("scroll", checkProximity);
    };
  }, [drawScrubbedFrame, embedded]);

  useEffect(() => {
    const manager = getAudioManager();
    const isReduced = prefersReducedMotion();
    setReducedMotion(isReduced);

    if (!embedded) {
      isActiveInViewRef.current = true;
      void jumpToChapter("ch-01", { autoPlayNarration: false });
      activeBeatRef.current = 0;
      speakBeatIdx(0);
    }

    if (isReduced || !sectionRef.current) {
      return () => {
        if (isActiveInViewRef.current) {
          manager.pause();
        }
      };
    }

    const { gsap, ScrollTrigger } = getGsapScroll();
    const mm = gsap.matchMedia();

    const activateScene = () => {
      if (isActiveInViewRef.current) return;
      isActiveInViewRef.current = true;
      void jumpToChapter("ch-01", { autoPlayNarration: false });
      const idx = Math.max(0, activeBeatRef.current);
      activeBeatRef.current = idx;
      speakBeatIdx(idx);
    };

    const deactivateSceneToArchive = () => {
      if (!isActiveInViewRef.current) return;
      isActiveInViewRef.current = false;
      manager.pause();
      void jumpToChapter("opening", { autoPlayNarration: false });
    };

    mm.add(
      {
        isDesktop: "(min-width: 768px)",
        isMobile: "(max-width: 767px)",
      },
      (context) => {
        const { isMobile } = context.conditions as { isMobile: boolean };
        const totalScroll = isMobile ? 3400 : 5600;

        ScrollTrigger.create({
          trigger: sectionRef.current,
          start: "top top",
          end: `+=${totalScroll}`,
          pin: true,
          anticipatePin: 1,
          onEnter: () => activateScene(),
          onEnterBack: () => activateScene(),
          onLeaveBack: () => {
            if (embedded) deactivateSceneToArchive();
          },
          onUpdate: (self) => {
            targetProgressRef.current = self.progress;
          },
        });
      }
    );

    const refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 80);

    const handleResize = () => {
      lastRenderKeyRef.current = "";
      drawScrubbedFrame(smoothedProgressRef.current);
    };
    window.addEventListener("resize", handleResize);

    let rafId = 0;
    let active = true;

    const tick = (now: number) => {
      if (!active) return;

      const target = targetProgressRef.current;
      const prev = smoothedProgressRef.current;
      const diff = target - prev;
      const p = Math.abs(diff) < 0.0004 ? target : prev + diff * 0.14;
      smoothedProgressRef.current = p;

      drawScrubbedFrame(p);
      syncCrtOverlayPhysics(p, now);

      const nextPhase = getPhaseFromProgress(p);
      if (nextPhase !== lastPhaseRef.current) {
        lastPhaseRef.current = nextPhase;
        setPhase(nextPhase);
        if (nextPhase === "signal-crack" || nextPhase === "blackout") {
          setInspector("none");
        }

        if (isActiveInViewRef.current) {
          if (nextPhase === "corridor") {
            activeBeatRef.current = 0;
            speakBeatIdx(0);
          } else if (nextPhase === "fpv-console") {
            activeBeatRef.current = 1;
            speakBeatIdx(1);
          } else if (nextPhase === "glitch-popup") {
            manager.playEffect("fragment");
            activeBeatRef.current = 2;
            speakBeatIdx(2);
          } else if (nextPhase === "signal-crack") {
            void manager.playBootGlitchSfx();
            activeBeatRef.current = 3;
            speakBeatIdx(3);
          } else if (nextPhase === "blackout") {
            manager.pause();
          } else if (nextPhase === "new-message") {
            manager.playEffect("signal-lock");
            activeBeatRef.current = 4;
            speakBeatIdx(4);
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      window.clearTimeout(refreshTimer);
      window.removeEventListener("resize", handleResize);
      window.cancelAnimationFrame(rafId);
      if (isActiveInViewRef.current) {
        manager.pause();
      }
      mm.revert();
    };
  }, [
    drawScrubbedFrame,
    embedded,
    jumpToChapter,
    speakBeatIdx,
    syncCrtOverlayPhysics,
  ]);

  const manager = getAudioManager();
  const activeEvidence = CH01_EVIDENCE_RECORDS[selectedEvidenceIdx];

  const toggleInspector = (next: InspectorDrawer) => {
    manager.playEffect("click");
    setInspector((curr) => (curr === next ? "none" : next));
  };

  const handleEnterChapter02 = () => {
    if (exitingToCh02) return;
    manager.playEffect("fragment");
    manager.pause();
    setExitingToCh02(true);
    window.setTimeout(() => {
      router.push(CH01_META.newMessage.nextHref);
    }, 340);
  };

  if (reducedMotion) {
    return (
      <section className="mx-auto min-h-[100dvh] max-w-4xl px-6 pb-28 pt-28 font-mono">
        <p className="text-[11px] tracking-[0.22em] text-[var(--color-signal)]">
          {CH01_META.code} · {CH01_META.year}
        </p>
        <h1 className="mt-3 font-display text-3xl text-[var(--color-text)]">
          The Discovery
        </h1>
        <p className="mt-3 max-w-2xl font-body text-sm text-[var(--color-text-muted)]">
          {CH01_NARRATION_BEATS[1].narrationText}
        </p>
        <div className="mt-6">
          <SignalWaveform
            inspected={inspector === "signal"}
            onClickSignal={() => toggleInspector("signal")}
          />
        </div>
        <div className="mt-6 border border-[var(--color-signal)]/40 bg-[#080B0A] p-5">
          <p className="text-[11px] tracking-[0.2em] text-[var(--color-signal)]">
            &gt; {CH01_META.newMessage.badge}
          </p>
          <p className="mt-2 font-body text-sm text-[var(--color-text-muted)]">
            {CH01_META.newMessage.body}
          </p>
          <Link
            href={CH01_META.newMessage.nextHref}
            className="mt-4 inline-block border border-[var(--color-border)] px-4 py-2 text-[11px] tracking-[0.18em] text-[var(--color-text)]"
          >
            {CH01_META.newMessage.nextLabel}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div id="scene-ch-01" ref={wrapperRef} className="relative w-full">
      <section
        ref={sectionRef}
        aria-label="Chapter 01: The Discovery"
        className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-black"
      >
        {/* Background: Frame-scrubbed Corridor Zoom MP4 -> Macro CRT FPV Video */}
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-black">
          {!framesReady && <FacilityCorridorBackdrop />}
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${
              framesReady ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>

        {/* Phase 1 Corridor Title */}
        {phase === "corridor" && (
          <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex flex-col items-center px-6 text-center">
            <p className="font-mono text-[10px] tracking-[0.26em] text-[var(--color-signal)] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
              {CH01_META.code} · {CH01_META.year}
            </p>
            <h1 className="mt-2 font-display text-2xl tracking-[0.06em] text-[var(--color-text)] drop-shadow-[0_2px_18px_rgba(0,0,0,0.95)] sm:text-4xl">
              {CH01_META.facilityName}
            </h1>
            <p className="mt-3 font-mono text-[10px] tracking-[0.24em] text-[var(--color-text-muted)]">
              SCROLL ↓
            </p>
          </div>
        )}

        {/* CRT-Synchronized Interactive Layer (reacts to CRT flicker, glitch jitter, and power-cut blackout) */}
        <div
          ref={crtOverlayRef}
          style={{ opacity: 0 }}
          className="absolute inset-0 z-20 will-change-transform"
        >
          {/* Direct In-Video Phosphor Hotspots over the macro CRT waveform (no boxy dashboard!) */}
          {(phase === "fpv-console" || phase === "glitch-popup") && (
            <>
              {/* Center interactive reticle directly over the CRT video's waveform */}
              <button
                type="button"
                onClick={() => {
                  manager.playEffect("signal-lock");
                  toggleInspector("signal");
                }}
                aria-label="Inspect detected 1420.405 MHz signal on screen"
                className="group absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center gap-2 focus:outline-none"
              >
                <span className="relative flex h-14 w-14 items-center justify-center rounded-full border border-[#829D88]/55 bg-[#829D88]/5 transition-all group-hover:scale-110 group-hover:border-[#829D88]">
                  <span className="h-2 w-2 rounded-full bg-[#829D88] shadow-[0_0_12px_#829D88]" />
                </span>
                <span
                  className="font-mono text-[10px] tracking-[0.22em] text-[#D9DEDA]/85 transition-colors group-hover:text-[#829D88]"
                  style={{
                    textShadow:
                      "-1px 0 rgba(255,70,70,0.4), 1px 0 rgba(70,220,255,0.4), 0 2px 12px #000",
                  }}
                >
                  [ 1420.405 MHz · INSPECT SIGNAL ]
                </span>
              </button>

              {/* Minimal top-left CRT terminal line & inline inspector links */}
              <div
                className="absolute left-6 top-6 z-20 flex flex-wrap items-center gap-4 font-mono text-[10px] tracking-[0.18em] sm:left-10 sm:top-8"
                style={{
                  textShadow:
                    "-1px 0 rgba(255,70,70,0.4), 1px 0 rgba(70,220,255,0.4), 0 2px 10px #000",
                }}
              >
                <span className="text-[#829D88]">RX-04 // LIVE</span>
                <button
                  type="button"
                  onClick={() => toggleInspector("evidence")}
                  className={`cursor-pointer transition-colors ${
                    inspector === "evidence"
                      ? "text-[#829D88] underline underline-offset-4"
                      : "text-[#D9DEDA]/70 hover:text-[#D9DEDA]"
                  }`}
                >
                  [ EVIDENCE 01–04 ]
                </button>
                <button
                  type="button"
                  onClick={() => toggleInspector("timeline")}
                  className={`cursor-pointer transition-colors ${
                    inspector === "timeline"
                      ? "text-[#829D88] underline underline-offset-4"
                      : "text-[#D9DEDA]/70 hover:text-[#D9DEDA]"
                  }`}
                >
                  [ FACILITY LOG ]
                </button>
              </div>
            </>
          )}

          {/* On-Demand Raw CRT Phosphor Readout (prints directly on the CRT glass, zero card/modal box) */}
          {inspector !== "none" &&
            (phase === "fpv-console" || phase === "glitch-popup") && (
              <div
                className="absolute left-6 top-14 z-30 w-[calc(100%-3rem)] max-w-md border-l border-[#829D88]/65 bg-black/45 py-2 pl-4 pr-3 font-mono text-[11px] leading-relaxed text-[#D9DEDA] sm:left-10 sm:top-16"
                style={{
                  textShadow:
                    "-1px 0 rgba(255,70,70,0.42), 1px 0 rgba(70,220,255,0.4), 0 0 8px rgba(130,157,136,0.32)",
                }}
              >
                <div className="mb-2 flex items-center justify-between text-[10px] tracking-[0.18em] text-[#829D88]">
                  <span>
                    {inspector === "signal"
                      ? "> DUMP // 1420.405 MHz"
                      : inspector === "evidence"
                        ? `> ${activeEvidence.code} // ${activeEvidence.classification}`
                        : "> WATCH_LOG // STATION NINE"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspector("none")}
                    className="cursor-pointer text-[#D9DEDA]/65 hover:text-[#D9DEDA]"
                  >
                    [ESC]
                  </button>
                </div>

                {inspector === "signal" && (
                  <pre className="whitespace-pre-wrap font-mono text-[10.5px] leading-[1.65] tracking-[0.06em] text-[#D9DEDA]/90">
{`FREQ     : 1420.405 MHz (BAND-IV)
OPERATOR : DR. A. THORNE // WATCH 04
SNR      : +24.8 dB  [LOCKED]
PARALLAX : 0.000 mas (TERRESTRIAL)
EPOCH    : 2026-10-14  [-100 YRS]
FLAG     : IMPOSSIBLE // QUARANTINED`}
                  </pre>
                )}

                {inspector === "evidence" && (
                  <div className="space-y-2">
                    <div className="relative aspect-video w-full overflow-hidden border border-[#829D88]/30 bg-black/80">
                      <Image
                        src={activeEvidence.image}
                        alt={activeEvidence.title}
                        fill
                        className="object-contain"
                      />
                    </div>
                    <p className="text-[10.5px] tracking-[0.06em] text-[#D9DEDA]">
                      &gt; {activeEvidence.title.toUpperCase()}
                    </p>
                    <p className="text-[10px] tracking-[0.04em] text-[#D9DEDA]/75">
                      {activeEvidence.telemetry}
                    </p>
                    <div className="flex gap-2 pt-1 text-[10px] tracking-[0.14em]">
                      {CH01_EVIDENCE_RECORDS.map((rec, idx) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => {
                            manager.playEffect("click");
                            setSelectedEvidenceIdx(idx);
                          }}
                          className={`cursor-pointer ${
                            idx === selectedEvidenceIdx
                              ? "text-[#829D88] underline underline-offset-4"
                              : "text-[#D9DEDA]/55 hover:text-[#D9DEDA]"
                          }`}
                        >
                          [{String(idx + 1).padStart(2, "0")}]
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {inspector === "timeline" && (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1 text-[10px] tracking-[0.05em]">
                    {CH01_FACILITY_TIMELINE.map((entry) => {
                      const active = entry.code === selectedLogCode;
                      return (
                        <button
                          key={entry.code}
                          type="button"
                          onClick={() => {
                            manager.playEffect("click");
                            setSelectedLogCode(entry.code);
                          }}
                          className="block w-full cursor-pointer text-left hover:text-[#829D88]"
                        >
                          <span
                            className={
                              entry.anomalous
                                ? "text-[#829D88]"
                                : "text-[#D9DEDA]/60"
                            }
                          >
                            &gt; {entry.time}
                          </span>{" "}
                          <span className="text-[#D9DEDA]/90">
                            {entry.title.toUpperCase()}
                          </span>
                          {active && (
                            <span className="mt-0.5 block pl-3 text-[#D9DEDA]/65">
                              -- {entry.operator}: {entry.detail}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          {/* Phase 3: Bottom-Left Retro Pixel/Terminal Chat Bubble ("Why Archive Thought It Impossible") */}
          {phase === "glitch-popup" && (
            <div
              className="pointer-events-none absolute bottom-12 left-6 z-20 max-w-xs sm:bottom-16 sm:left-10"
              style={{
                textShadow:
                  "-1.2px 0 rgba(255,70,70,0.5), 1.2px 0 rgba(70,220,255,0.45)",
              }}
            >
              <div className="relative border border-[#829D88]/75 bg-[#050807]/85 px-3.5 py-2.5 font-mono text-[10.5px] leading-snug tracking-[0.06em] text-[#D9DEDA] shadow-[3px_3px_0_rgba(130,157,136,0.28)]">
                <p className="text-[#829D88]">
                  &gt; SYS_ALERT // ERR-2026
                </p>
                <p className="mt-1 text-[#D9DEDA]">
                  ORIGIN: EARTH // EPOCH: 2026-10-14
                </p>
                <p className="mt-0.5 text-[#D9DEDA]/75">
                  FLAGGED IMPOSSIBLE [-100 YRS]
                </p>
                {/* Pixel-stepped retro speech tail */}
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[6px] left-4 block h-[6px] w-[10px] border-b border-l border-r border-[#829D88]/75 bg-[#050807]"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[11px] left-4 block h-[5px] w-[5px] border-b border-l border-r border-[#829D88]/75 bg-[#050807]"
                />
              </div>
            </div>
          )}

          {/* Phase 4: Minimal Cracked Telemetry Stamp synced to Video 2 fracture */}
          {phase === "signal-crack" && (
            <div
              className="pointer-events-none absolute bottom-12 left-6 z-20 font-mono text-[11px] tracking-[0.2em] text-[#D9DEDA] sm:left-10"
              style={{
                textShadow:
                  "-2px 0 rgba(255,60,60,0.65), 2px 0 rgba(60,220,255,0.6)",
              }}
            >
              <p className="text-red-400">&gt; ERR // CARRIER FILTER BYPASSED</p>
              <p className="mt-1 text-[10px] text-[#D9DEDA]/70">
                RX-04 BUFFER OVERFLOW...
              </p>
            </div>
          )}

          {/* Phase 6: Bottom-Left Retro Pixel/Terminal Chat Bubble ("NEW MESSAGE RECEIVED") */}
          {phase === "new-message" && (
            <div
              className="absolute bottom-12 left-6 z-30 max-w-sm sm:bottom-16 sm:left-10"
              style={{
                textShadow:
                  "-1px 0 rgba(255,70,70,0.4), 1px 0 rgba(70,220,255,0.38)",
              }}
            >
              <div className="relative border border-[#829D88]/80 bg-[#050807]/90 px-4 py-3 font-mono text-[11px] leading-relaxed tracking-[0.05em] text-[#D9DEDA] shadow-[3px_3px_0_rgba(130,157,136,0.3)]">
                <div className="flex items-center gap-2 text-[10px] tracking-[0.2em] text-[#829D88]">
                  <span className="inline-block h-1.5 w-1.5 animate-pulse bg-[#829D88]" />
                  <span>&gt; {CH01_META.newMessage.badge}</span>
                </div>

                <p className="mt-1.5 text-[10px] text-[#D9DEDA]/60">
                  FROM: UNKNOWN // 2126-&gt;2026
                </p>

                <p className="mt-1.5 text-[11px] text-[#D9DEDA]/90">
                  PACKET BYPASSED QUARANTINE BUFFER. ARCHIVE COULD NOT ERASE IT.
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px] tracking-[0.16em]">
                  <button
                    type="button"
                    onClick={handleEnterChapter02}
                    className="cursor-pointer text-[#829D88] underline underline-offset-4 hover:text-[#D9DEDA]"
                  >
                    [ {CH01_META.newMessage.nextLabel} ]
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const spacerTop =
                        document
                          .getElementById("scene-ch-01")
                          ?.getBoundingClientRect().top ?? 0;
                      window.scrollTo({
                        top: window.scrollY + spacerTop + 1850,
                        behavior: "smooth",
                      });
                    }}
                    className="cursor-pointer text-[#D9DEDA]/60 hover:text-[#D9DEDA]"
                  >
                    [ RE-INSPECT ]
                  </button>
                </div>

                {/* Pixel-stepped retro speech tail */}
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[6px] left-5 block h-[6px] w-[10px] border-b border-l border-r border-[#829D88]/80 bg-[#050807]"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[11px] left-5 block h-[5px] w-[5px] border-b border-l border-r border-[#829D88]/80 bg-[#050807]"
                />
              </div>
            </div>
          )}
        </div>

        {embedded && (
          <div className="absolute bottom-5 right-6 z-40 flex items-center font-mono text-[10px] tracking-[0.2em] text-[var(--color-text-subtle)] opacity-45 transition-opacity hover:opacity-100">
            <button
              type="button"
              onClick={() => {
                if (audio.autoplayBlocked) {
                  manager.setSoundEnabled(true);
                } else {
                  manager.setSoundEnabled(!audio.soundEnabled);
                }
              }}
              className="cursor-pointer hover:text-[var(--color-text)]"
            >
              {audio.autoplayBlocked
                ? "ENABLE AUDIO"
                : audio.soundEnabled
                  ? "SOUND ON"
                  : "MUTED"}
            </button>
          </div>
        )}

        {/* Sudden blur + pitch black transition overlay when entering Chapter 02 */}
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-50 bg-black transition-all duration-300 ease-in ${
            exitingToCh02
              ? "opacity-100 backdrop-blur-[18px]"
              : "opacity-0 backdrop-blur-none"
          }`}
        />
      </section>
    </div>
  );
}
