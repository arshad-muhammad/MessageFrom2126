"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getGsapScroll, prefersReducedMotion } from "@/animations/scroll";
import {
  useAudioState,
  useExperience,
} from "@/components/interface/ExperienceProvider";
import { getAudioManager } from "@/lib/audio-manager";
import { CHAPTERS } from "@/lib/chapters";
import { getPreloadedFrames, getPreloadedMediaUrl } from "@/lib/media-cache";
import { OPENING_BEATS } from "@/lib/opening-story";
import { extractVideoFrames } from "@/lib/video-frames";

// Progress 0 = empty light box + liquid cue; Beats 01-06 peak at 0.14..0.84; 0.88..1.00 = portal breach into Archive
const BEAT_CENTERS = [0.14, 0.28, 0.42, 0.56, 0.7, 0.84];
const BEAT_SPAN = 0.14;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function drawBitmapCover(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  canvasWidth: number,
  canvasHeight: number
) {
  const imgRatio = bitmap.width / bitmap.height;
  const canvasRatio = canvasWidth / canvasHeight;

  let drawW = canvasWidth;
  let drawH = canvasHeight;
  let offsetX = 0;
  let offsetY = 0;

  if (canvasRatio > imgRatio) {
    drawW = canvasWidth;
    drawH = canvasWidth / imgRatio;
    offsetY = (canvasHeight - drawH) * 0.5;
  } else {
    drawH = canvasHeight;
    drawW = canvasHeight * imgRatio;
    offsetX = (canvasWidth - drawW) * 0.5;
  }

  ctx.drawImage(bitmap, offsetX, offsetY, drawW, drawH);
}

export function OpeningScene() {
  const { setActiveChapterId } = useExperience();
  const audio = useAudioState();

  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const portalVeilRef = useRef<HTMLDivElement | null>(null);
  const liquidCueRef = useRef<HTMLDivElement | null>(null);
  const soundBtnRef = useRef<HTMLDivElement | null>(null);
  const beatElRefs = useRef<(HTMLDivElement | null)[]>([]);

  const framesRef = useRef<ImageBitmap[]>([]);
  const lastDrawnFrameRef = useRef(-1);
  const targetProgressRef = useRef(0);
  const smoothedProgressRef = useRef(0);
  const activeBeatRef = useRef(-1);

  const [activeBeat, setActiveBeat] = useState(-1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const openingChapter = CHAPTERS[0];
  const rawVideoSrc = openingChapter.media.videoDesktop ?? "";

  const speakBeat = useCallback((idx: number) => {
    const beat = OPENING_BEATS[idx];
    if (!beat) return;
    const manager = getAudioManager();
    manager.playEffect("click");
    void manager.playStoryBeat({
      label: beat.narrationLabel,
      text: beat.narrationText,
      durationSec: beat.durationSec,
      src: beat.audioSrc,
    });
  }, []);

  const drawFrameIndex = useCallback((frameIdx: number) => {
    const canvas = canvasRef.current;
    const frames = framesRef.current;
    if (!canvas || frames.length === 0) return;

    const clampedIdx = clamp(frameIdx, 0, frames.length - 1);
    const bitmap = frames[clampedIdx];
    if (!bitmap) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const targetW = Math.max(2, Math.round(rect.width * dpr));
    const targetH = Math.max(2, Math.round(rect.height * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      lastDrawnFrameRef.current = -1;
    }

    if (lastDrawnFrameRef.current === clampedIdx) return;
    lastDrawnFrameRef.current = clampedIdx;

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    drawBitmapCover(ctx, bitmap, canvas.width, canvas.height);
  }, []);

  const applyStageTransforms = useCallback((progress: number) => {
    // Liquid scroll cue dissolves cleanly on initial scroll
    if (liquidCueRef.current) {
      const cueOpacity = clamp(1 - progress / 0.05, 0, 1);
      const cueLift = clamp(progress / 0.05, 0, 1) * 14;
      liquidCueRef.current.style.opacity = cueOpacity.toFixed(3);
      liquidCueRef.current.style.transform = `translate3d(-50%, ${cueLift.toFixed(1)}px, 0)`;
      liquidCueRef.current.style.visibility =
        cueOpacity <= 0.01 ? "hidden" : "visible";
    }

    // Portal breach zoom into the Archive Ribbon at tail of Opening (0.86 -> 1.00)
    const portalT = clamp((progress - 0.86) / 0.08, 0, 1);
    const portalEase = easeInOutQuad(portalT);
    const dissolveT = clamp((progress - 0.93) / 0.07, 0, 1);

    if (canvasWrapRef.current) {
      const portalScale = 1 + portalEase * 0.65;
      canvasWrapRef.current.style.transform = `scale(${portalScale.toFixed(4)})`;
    }

    if (portalVeilRef.current) {
      portalVeilRef.current.style.opacity = portalEase.toFixed(3);
    }

    if (sectionRef.current) {
      const sectionOpacity = 1 - easeInOutQuad(dissolveT);
      sectionRef.current.style.opacity = sectionOpacity.toFixed(3);
      sectionRef.current.style.pointerEvents =
        sectionOpacity <= 0.05 ? "none" : "auto";
    }

    if (soundBtnRef.current) {
      soundBtnRef.current.style.opacity = (0.45 * (1 - portalEase)).toFixed(3);
    }

    for (let i = 0; i < OPENING_BEATS.length; i += 1) {
      const el = beatElRefs.current[i];
      if (!el) continue;

      const d = (progress - BEAT_CENTERS[i]) / BEAT_SPAN;

      if (d <= -1 || d >= 1) {
        el.style.opacity = "0";
        el.style.visibility = "hidden";
        continue;
      }

      el.style.visibility = "visible";

      let scale = 1;
      let opacity = 1;
      let blurPx = 0;
      let translateY = 0;

      if (d < 0) {
        const t = clamp(d + 1, 0, 1);
        scale = 0.15 + 0.85 * easeOutCubic(t);
        translateY = 4.5 * (1 - easeOutCubic(t));

        if (d < -0.15) {
          const blurT = (-d - 0.15) / 0.85;
          blurPx = Math.pow(blurT, 1.3) * 15;
        }
        opacity = clamp(Math.pow(t / 0.5, 1.25), 0, 1);
      } else {
        const u = clamp(d, 0, 1);
        scale = 1 + 2.2 * Math.pow(u, 1.45);
        translateY = -2.8 * u;

        if (d > 0.15) {
          const outT = (d - 0.15) / 0.85;
          blurPx = Math.pow(outT, 1.3) * 16;
          opacity = clamp(1 - Math.pow(outT, 1.15), 0, 1);
        } else {
          opacity = 1;
        }
      }

      el.style.opacity = opacity.toFixed(3);
      el.style.transform = `translate3d(0, ${translateY.toFixed(2)}vh, 0) scale(${scale.toFixed(4)})`;
      el.style.filter = blurPx > 0.08 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      el.style.zIndex = String(Math.round((d + 1) * 100));
    }
  }, []);

  useEffect(() => {
    if (!rawVideoSrc) return;
    let cancelled = false;

    const cached = getPreloadedFrames(rawVideoSrc);
    if (cached && cached.length > 0) {
      framesRef.current = cached;
      drawFrameIndex(0);
      return;
    }

    const src = getPreloadedMediaUrl(rawVideoSrc);
    void extractVideoFrames(src, 72, () => {}).then((frames) => {
      if (cancelled || frames.length === 0) return;
      framesRef.current = frames;
      drawFrameIndex(0);
    });

    return () => {
      cancelled = true;
    };
  }, [drawFrameIndex, rawVideoSrc]);

  useEffect(() => {
    setActiveChapterId("opening");
    const isReduced = prefersReducedMotion();
    setReducedMotion(isReduced);

    if (isReduced || !sectionRef.current) {
      return;
    }

    applyStageTransforms(0);

    const { gsap, ScrollTrigger } = getGsapScroll();
    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 768px)",
        isMobile: "(max-width: 767px)",
      },
      (context) => {
        const { isMobile } = context.conditions as { isMobile: boolean };
        const totalScrollDistance = isMobile ? 3200 : 5200;

        ScrollTrigger.create({
          trigger: sectionRef.current,
          start: "top top",
          end: `+=${totalScrollDistance}`,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            targetProgressRef.current = self.progress;
          },
        });
      }
    );

    const handleResize = () => {
      lastDrawnFrameRef.current = -1;
      const frames = framesRef.current;
      if (frames.length > 0) {
        const idx = Math.round(
          clamp(smoothedProgressRef.current / 0.9, 0, 1) * (frames.length - 1)
        );
        drawFrameIndex(idx);
      }
    };
    window.addEventListener("resize", handleResize);

    let rafId = 0;
    let active = true;

    const tick = () => {
      if (!active) return;

      const target = targetProgressRef.current;
      const prev = smoothedProgressRef.current;
      const diff = target - prev;
      const next =
        Math.abs(diff) < 0.00035 ? target : prev + diff * 0.14;
      smoothedProgressRef.current = next;

      applyStageTransforms(next);

      const frames = framesRef.current;
      if (frames.length > 0) {
        const videoProgress = clamp(next / 0.92, 0, 1);
        const idx = Math.round(videoProgress * (frames.length - 1));
        drawFrameIndex(idx);
      }

      // Narration active during Beats 01-06; silences cleanly as portal breaches into Archive
      if (next >= 0.05 && next < 0.94) {
        let closestIdx = 0;
        let closestDist = Infinity;
        for (let i = 0; i < BEAT_CENTERS.length; i += 1) {
          const dist = Math.abs(next - BEAT_CENTERS[i]);
          if (dist < closestDist) {
            closestDist = dist;
            closestIdx = i;
          }
        }
        if (
          closestIdx !== activeBeatRef.current &&
          (activeBeatRef.current === -1 || closestDist <= 0.06)
        ) {
          activeBeatRef.current = closestIdx;
          setActiveBeat(closestIdx);
          speakBeat(closestIdx);
        }
      } else if (activeBeatRef.current !== -1) {
        activeBeatRef.current = -1;
        setActiveBeat(-1);
        getAudioManager().pause();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      getAudioManager().pause();
      mm.revert();
    };
  }, [applyStageTransforms, drawFrameIndex, setActiveChapterId, speakBeat]);

  const manager = getAudioManager();

  return (
    <div id={openingChapter.anchorId} className="relative z-20 w-full">
      <section
        ref={sectionRef}
        aria-label="Opening transmission"
        className="relative flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-black"
      >
        {/* Zero-lag Frame-by-Frame Canvas Sequence with portal breach zoom */}
        <div
          ref={canvasWrapRef}
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-black will-change-transform"
          style={{ transformOrigin: "50% 52%" }}
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="h-full w-full opacity-90"
          />

          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 46% 52% at 50% 50%, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.26) 45%, rgba(0,0,0,0.88) 85%, #000000 100%)",
            }}
          />
        </div>

        {/* Seamless portal dissolve into Archive (#080A0B with matching subtle top glow) */}
        <div
          ref={portalVeilRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-15 bg-[#080A0B]"
          style={{ opacity: 0 }}
        >
          <div
            className="absolute inset-x-0 top-0 h-[42%]"
            style={{
              background:
                "linear-gradient(rgba(217, 222, 218, 0.09), rgba(217, 222, 218, 0))",
            }}
          />
        </div>

        {/* 3D Depth Stage */}
        {!reducedMotion ? (
          <div className="pointer-events-none relative z-10 flex h-full w-full items-center justify-center px-6 text-center md:px-16">
            {OPENING_BEATS.map((beat, idx) => (
              <div
                key={beat.id}
                ref={(el) => {
                  beatElRefs.current[idx] = el;
                }}
                style={{
                  opacity: 0,
                  visibility: "hidden",
                  transformOrigin: "50% 52%",
                }}
                className="absolute inset-x-0 mx-auto flex max-w-3xl flex-col items-center px-6 will-change-transform"
              >
                <h1
                  className="font-opening-serif text-2xl font-light leading-[1.4] tracking-[0.04em] text-[#F2F4F0] sm:text-4xl md:text-[2.75rem]"
                  style={{
                    textShadow:
                      "0 2px 26px rgba(0,0,0,0.98), 0 0 44px rgba(0,0,0,0.94), 0 0 10px rgba(0,0,0,0.95)",
                  }}
                >
                  {beat.line}
                </h1>
              </div>
            ))}
          </div>
        ) : (
          <div className="relative z-10 flex max-w-3xl flex-col items-center px-6 text-center">
            {activeBeat >= 0 ? (
              <h1
                className="font-opening-serif text-2xl font-light leading-[1.4] tracking-[0.04em] text-[#F2F4F0] sm:text-4xl md:text-[2.75rem]"
                style={{ textShadow: "0 2px 24px rgba(0,0,0,0.95)" }}
              >
                {OPENING_BEATS[activeBeat].line}
              </h1>
            ) : (
              <p className="font-mono text-[11px] tracking-[0.24em] text-[var(--color-text-muted)]">
                SCROLL DOWN TO ENTER ARCHIVE
              </p>
            )}
            <div className="mt-10 flex items-center gap-6 font-mono text-[10px] tracking-[0.2em] text-[var(--color-text-muted)]">
              <button
                type="button"
                disabled={activeBeat <= 0}
                onClick={() => {
                  const next = Math.max(0, activeBeat - 1);
                  setActiveBeat(next);
                  speakBeat(next);
                }}
                className="cursor-pointer hover:text-[var(--color-text)] disabled:opacity-30"
              >
                PREV
              </button>
              <button
                type="button"
                disabled={activeBeat === OPENING_BEATS.length - 1}
                onClick={() => {
                  const next = Math.min(OPENING_BEATS.length - 1, activeBeat + 1);
                  setActiveBeat(next);
                  speakBeat(next);
                }}
                className="cursor-pointer hover:text-[var(--color-text)] disabled:opacity-30"
              >
                NEXT
              </button>
            </div>
          </div>
        )}

        {/* Liquid-type Scroll Indicator */}
        {!reducedMotion && (
          <div
            ref={liquidCueRef}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-3"
          >
            <svg viewBox="0 0 44 68" className="h-14 w-9 overflow-visible">
              <defs>
                <filter id="liquid-scroll-goo">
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
              <g filter="url(#liquid-scroll-goo)">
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
        )}

        {/* Subtle corner audio toggle */}
        <div
          ref={soundBtnRef}
          className="absolute bottom-5 right-6 z-30 flex items-center font-mono text-[10px] tracking-[0.2em] text-[var(--color-text-subtle)] opacity-45 transition-opacity hover:opacity-100"
        >
          <button
            type="button"
            onClick={() =>
              audio.autoplayBlocked
                ? manager.setSoundEnabled(true)
                : manager.setSoundEnabled(!audio.soundEnabled)
            }
            className="cursor-pointer hover:text-[var(--color-text)]"
          >
            {audio.autoplayBlocked
              ? "ENABLE AUDIO"
              : audio.soundEnabled
                ? "SOUND ON"
                : "MUTED"}
          </button>
        </div>
      </section>
    </div>
  );
}
