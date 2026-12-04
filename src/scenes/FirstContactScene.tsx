"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { getGsapScroll, prefersReducedMotion } from "@/animations/scroll";
import {
  useAudioState,
  useExperience,
} from "@/components/interface/ExperienceProvider";
import { getAudioManager } from "@/lib/audio-manager";
import {
  CH02_META,
  CH02_ORB_BEATS,
  CH02_ORB_VIDEO,
} from "@/lib/chapter-02";
import { getPreloadedFrames, setPreloadedFrames } from "@/lib/media-cache";
import { extractVideoFrames } from "@/lib/video-frames";

interface WaveBit {
  u: number; // 0 (top-right) -> 1 (bottom-left)
  band: number;
  offset: number;
  speed: number;
  bit: "0" | "1";
  alpha: number;
  size: number;
  flipCooldown: number;
}

type StagePhase = "wave" | "zooming" | "orb";

const ORB_CENTERS = [0.16, 0.4, 0.64, 0.88];
const ORB_SPAN = 0.2;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawBitmapCover(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  canvasW: number,
  canvasH: number
) {
  const imgRatio = bitmap.width / bitmap.height;
  const canvasRatio = canvasW / canvasH;

  let drawW = canvasW;
  let drawH = canvasH;
  let offsetX = 0;
  let offsetY = 0;

  if (canvasRatio > imgRatio) {
    drawW = canvasW;
    drawH = canvasW / imgRatio;
    offsetY = (canvasH - drawH) * 0.5;
  } else {
    drawH = canvasH;
    drawW = canvasH * imgRatio;
    offsetX = (canvasW - drawW) * 0.5;
  }

  ctx.drawImage(bitmap, offsetX, offsetY, drawW, drawH);
}

export function FirstContactScene() {
  const { jumpToChapter } = useExperience();
  const audio = useAudioState();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveBitsRef = useRef<WaveBit[]>([]);

  const orbSectionRef = useRef<HTMLElement | null>(null);
  const orbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbVideoRef = useRef<HTMLVideoElement | null>(null);
  const orbFramesRef = useRef<ImageBitmap[]>([]);
  const lastOrbFrameRef = useRef(-1);

  const orbBeatRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollHintRef = useRef<HTMLParagraphElement | null>(null);
  const nextBtnRef = useRef<HTMLDivElement | null>(null);

  const targetProgressRef = useRef(0);
  const smoothedProgressRef = useRef(0);
  const activeBeatRef = useRef(-1);

  const [entered, setEntered] = useState(false);
  const [stage, setStage] = useState<StagePhase>("wave");
  const [activeBeat, setActiveBeat] = useState(-1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [orbFramesReady, setOrbFramesReady] = useState(false);

  const speakBeat = useCallback((idx: number) => {
    const beat = CH02_ORB_BEATS[idx];
    if (!beat) return;
    void getAudioManager().playStoryBeat({
      label: beat.narrationLabel,
      text: beat.narrationText,
      durationSec: beat.durationSec,
    });
  }, []);

  // Sync hand-and-orb media strictly to normalized progress [0..1]
  const syncOrbMediaToProgress = useCallback((progress: number) => {
    const p = clamp(progress, 0, 1);
    const frames = orbFramesRef.current;
    const canvas = orbCanvasRef.current;

    if (frames.length > 0 && canvas) {
      const idx = Math.round(p * (frames.length - 1));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(2, Math.round(rect.width * dpr));
      const targetH = Math.max(2, Math.round(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        lastOrbFrameRef.current = -1;
      }

      if (lastOrbFrameRef.current !== idx) {
        const bitmap = frames[idx];
        const ctx = canvas.getContext("2d", { alpha: false });
        if (bitmap && ctx) {
          lastOrbFrameRef.current = idx;
          drawBitmapCover(ctx, bitmap, canvas.width, canvas.height);
        }
      }
      return;
    }

    // Fallback: direct video currentTime scrubbing when frames aren't decoded or CORS restricts canvas
    const video = orbVideoRef.current;
    if (!video) return;
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (duration <= 0) return;

    if (!video.paused) {
      video.pause();
    }
    const safeDuration = Math.max(0.05, duration - 0.05);
    const targetTime = p * safeDuration;
    if (!video.seeking && Math.abs(targetTime - video.currentTime) > 0.016) {
      video.currentTime = targetTime;
    }
  }, []);

  useEffect(() => {
    const manager = getAudioManager();
    void jumpToChapter("ch-02", { autoPlayNarration: false });

    const reduced = prefersReducedMotion();
    setReducedMotion(reduced);

    const t = window.setTimeout(() => {
      setEntered(true);
    }, reduced ? 40 : 380);

    return () => {
      window.clearTimeout(t);
      manager.pause();
    };
  }, [jumpToChapter]);

  // Pre-extract Stage 2 orb frames on mount so hand scrubbing responds with zero seek lag
  useEffect(() => {
    let cancelled = false;

    const cached = getPreloadedFrames(CH02_ORB_VIDEO);
    if (cached && cached.length > 0) {
      orbFramesRef.current = cached;
      setOrbFramesReady(true);
      return;
    }

    void extractVideoFrames(CH02_ORB_VIDEO, 72, () => {}).then((frames) => {
      if (cancelled || frames.length === 0) return;
      setPreloadedFrames(CH02_ORB_VIDEO, frames);
      orbFramesRef.current = frames;
      setOrbFramesReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Stage 1: Diagonal wave of 0s and 1s flowing from Top-Right to Bottom-Left
  useEffect(() => {
    if (stage === "orb") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const initWave = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = w < 640 ? 280 : 480;
      const bits: WaveBit[] = [];
      for (let i = 0; i < count; i += 1) {
        bits.push({
          u: Math.random(),
          band: Math.random() * Math.PI * 2,
          offset: (Math.random() - 0.5) * 2.1,
          speed: 0.00055 + Math.random() * 0.00085,
          bit: Math.random() > 0.5 ? "1" : "0",
          alpha: 0.14 + Math.random() * 0.52,
          size: 11 + Math.floor(Math.random() * 5),
          flipCooldown: 12 + Math.random() * 48,
        });
      }
      waveBitsRef.current = bits;
    };

    initWave();
    window.addEventListener("resize", initWave);

    const drawFrame = (phaseTime: number, animate: boolean) => {
      ctx.clearRect(0, 0, w, h);

      // Diagonal vector from Top-Right (w, 0) -> Bottom-Left (0, h), plus normal vector
      const diagLen = Math.hypot(w, h);
      const nx = h / diagLen;
      const ny = w / diagLen;
      const waveAmp = Math.min(w, h) * 0.11;
      const bandSpread = Math.min(w, h) * 0.13;

      for (const b of waveBitsRef.current) {
        if (animate) {
          b.u += b.speed;
          if (b.u > 1.06) b.u = -0.06;
          b.flipCooldown -= 1;
          if (b.flipCooldown <= 0) {
            b.bit = b.bit === "1" ? "0" : "1";
            b.flipCooldown = 16 + Math.random() * 55;
          }
        }

        // Base point along top-right -> bottom-left diagonal
        const baseX = w * (1 - b.u);
        const baseY = h * b.u;

        // Smooth undulating wave curve perpendicular to the diagonal
        const waveShift =
          Math.sin(b.u * 7.2 - phaseTime * 1.4 + b.band * 0.22) * waveAmp +
          b.offset * bandSpread;

        const px = baseX + nx * waveShift;
        const py = baseY + ny * waveShift;

        // Emphasize bits closer to the center ridge of the wave
        const ridgeWeight = Math.max(0.25, 1 - Math.abs(b.offset) * 0.45);
        const finalAlpha = b.alpha * ridgeWeight;

        ctx.font = `${b.size}px 'IBM Plex Mono', monospace`;
        ctx.fillStyle =
          Math.abs(b.offset) < 0.35
            ? `rgba(217, 222, 218, ${finalAlpha})`
            : `rgba(130, 157, 136, ${finalAlpha * 0.9})`;
        ctx.fillText(b.bit, px, py);
      }
    };

    if (prefersReducedMotion()) {
      drawFrame(0, false);
      return () => {
        window.removeEventListener("resize", initWave);
      };
    }

    let rafId = 0;
    let alive = true;
    const start = performance.now();

    const tick = (now: number) => {
      if (!alive) return;
      drawFrame((now - start) / 1000, true);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", initWave);
    };
  }, [stage]);

  // Ensure canvas / video immediately reflects current scroll frame once frames finish extracting
  useEffect(() => {
    if (stage === "orb" && orbFramesReady) {
      lastOrbFrameRef.current = -1;
      syncOrbMediaToProgress(smoothedProgressRef.current);
    }
  }, [orbFramesReady, stage, syncOrbMediaToProgress]);

  // Stage 2: Smooth pinned scroll reveal + hand scrubbing inside the Glowing Orb
  useEffect(() => {
    if (stage !== "orb") return;

    window.scrollTo({ top: 0, behavior: "auto" });
    targetProgressRef.current = 0;
    smoothedProgressRef.current = 0;
    activeBeatRef.current = -1;
    lastOrbFrameRef.current = -1;
    setActiveBeat(-1);
    syncOrbMediaToProgress(0);

    if (reducedMotion || !orbSectionRef.current) {
      setActiveBeat(0);
      speakBeat(0);
      return;
    }

    const { gsap, ScrollTrigger } = getGsapScroll();
    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 768px)",
        isMobile: "(max-width: 767px)",
      },
      (context) => {
        const { isMobile } = context.conditions as { isMobile: boolean };
        const totalScroll = isMobile ? 2200 : 3400;

        ScrollTrigger.create({
          trigger: orbSectionRef.current,
          start: "top top",
          end: `+=${totalScroll}`,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            targetProgressRef.current = self.progress;
          },
        });
      }
    );

    const handleResize = () => {
      lastOrbFrameRef.current = -1;
      syncOrbMediaToProgress(smoothedProgressRef.current);
    };
    window.addEventListener("resize", handleResize);

    const refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 60);

    let rafId = 0;
    let alive = true;

    const applyOrbTransforms = (p: number) => {
      syncOrbMediaToProgress(p);

      if (scrollHintRef.current) {
        const hintAlpha = clamp(1 - p / 0.08, 0, 1);
        scrollHintRef.current.style.opacity = hintAlpha.toFixed(3);
      }

      for (let i = 0; i < CH02_ORB_BEATS.length; i += 1) {
        const el = orbBeatRefs.current[i];
        if (!el) continue;

        // Keep final beat visible once reached at the end of scroll
        const d =
          i === CH02_ORB_BEATS.length - 1 && p > ORB_CENTERS[i]
            ? 0
            : (p - ORB_CENTERS[i]) / ORB_SPAN;

        if (d <= -1 || d >= 1) {
          el.style.opacity = "0";
          el.style.visibility = "hidden";
          continue;
        }

        el.style.visibility = "visible";
        const absD = Math.abs(d);
        const opacity = clamp(1 - Math.pow(absD, 1.4), 0, 1);
        const scale = 0.88 + (d + 1) * 0.1; // 0.88 entering -> 0.98 center -> 1.08 exiting
        const blur = absD > 0.2 ? ((absD - 0.2) / 0.8) * 9 : 0;

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = `scale(${scale.toFixed(4)})`;
        el.style.filter = blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : "none";
      }

      if (nextBtnRef.current) {
        const btnAlpha = clamp((p - 0.84) / 0.1, 0, 1);
        nextBtnRef.current.style.opacity = btnAlpha.toFixed(3);
        nextBtnRef.current.style.pointerEvents = btnAlpha > 0.4 ? "auto" : "none";
      }
    };

    const tick = () => {
      if (!alive) return;

      const target = targetProgressRef.current;
      const prev = smoothedProgressRef.current;
      const diff = target - prev;
      const p = Math.abs(diff) < 0.0004 ? target : prev + diff * 0.12;
      smoothedProgressRef.current = p;

      applyOrbTransforms(p);

      if (p >= 0.06) {
        let closestIdx = 0;
        let closestDist = Infinity;
        for (let i = 0; i < ORB_CENTERS.length; i += 1) {
          const dist = Math.abs(p - ORB_CENTERS[i]);
          if (dist < closestDist) {
            closestDist = dist;
            closestIdx = i;
          }
        }
        if (
          closestIdx !== activeBeatRef.current &&
          (activeBeatRef.current === -1 || closestDist <= 0.08)
        ) {
          activeBeatRef.current = closestIdx;
          setActiveBeat(closestIdx);
          speakBeat(closestIdx);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      alive = false;
      window.clearTimeout(refreshTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      mm.revert();
    };
  }, [reducedMotion, speakBeat, stage, syncOrbMediaToProgress]);

  const handleDecodeClick = () => {
    if (stage !== "wave") return;
    const manager = getAudioManager();
    manager.playEffect("signal-lock");
    setStage("zooming");

    window.setTimeout(() => {
      setStage("orb");
    }, reducedMotion ? 40 : 480);
  };

  const manager = getAudioManager();

  return (
    <div id="scene-ch-02" className="relative min-h-[100dvh] w-full bg-black">
      {/* Stage 1: Diagonal Wavy Binary Stream + Single Glowing Clickable Binary + Center Bottom Hint */}
      {stage !== "orb" && (
        <section
          aria-label="Chapter 02: Binary Carrier Stream"
          className={`relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-black transition-all duration-500 ease-out ${
            entered ? "opacity-100 blur-0" : "opacity-0 blur-[18px]"
          }`}
        >
          {/* Animated diagonal 0s and 1s wave — rushes back & blurs rapidly when clicked */}
          <div
            className={`pointer-events-none absolute inset-0 transition-all duration-500 ease-in ${
              stage === "zooming"
                ? "scale-[0.42] opacity-0 blur-[8px]"
                : "scale-100 opacity-100 blur-0"
            }`}
          >
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="h-full w-full"
            />
            <div
              className="crt-scanlines absolute inset-0 opacity-55"
              aria-hidden="true"
            />
          </div>

          {/* One glowing binary sequence along the diagonal wave — surges forward when clicked */}
          <button
            type="button"
            onClick={handleDecodeClick}
            className={`group relative z-20 cursor-pointer px-4 py-3 text-center transition-all duration-500 ease-in focus:outline-none ${
              stage === "zooming"
                ? "scale-[1.45] opacity-0 blur-[6px]"
                : "scale-100 opacity-100 blur-0"
            }`}
          >
            <span
              className="block font-mono text-xs tracking-[0.22em] text-[#F2F4F0] transition-transform duration-300 group-hover:scale-105 sm:text-sm md:text-base"
              style={{
                textShadow:
                  "0 0 18px rgba(130,157,136,0.95), 0 0 36px rgba(217,222,218,0.55), -1px 0 rgba(255,70,70,0.45), 1px 0 rgba(70,220,255,0.45)",
              }}
            >
              {CH02_META.glowingBinary}
            </span>
            <span className="mx-auto mt-2.5 block h-px w-24 bg-[#829D88]/75 transition-all duration-300 group-hover:w-40 group-hover:bg-[#F2F4F0]" />
          </button>

          {/* Single quiet message at bottom-center letting them know to decode */}
          <p
            className={`pointer-events-none absolute bottom-10 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] tracking-[0.26em] text-[var(--color-text-muted)] transition-opacity duration-300 ${
              stage === "zooming" ? "opacity-0" : "opacity-80"
            }`}
          >
            {CH02_META.decodePrompt}
          </p>
        </section>
      )}

      {/* Stage 2: Hand Reaching for Glowing Orb Video — Message Reveals Smoothly Inside the Ball on Scroll */}
      {stage === "orb" && (
        <div className="relative w-full">
          <section
            ref={orbSectionRef}
            aria-label="Chapter 02: Decoded Transmission Inside Orb"
            className="relative h-[100dvh] w-full overflow-hidden bg-black"
          >
            {/* Scroll-scrubbed Hand + Glowing Orb (video scrubbed on currentTime + pre-decoded canvas layer) */}
            <video
              ref={orbVideoRef}
              src={CH02_ORB_VIDEO}
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => {
                e.currentTarget.pause();
                syncOrbMediaToProgress(smoothedProgressRef.current);
              }}
              onLoadedData={() => {
                syncOrbMediaToProgress(smoothedProgressRef.current);
              }}
              onSeeked={() => {
                syncOrbMediaToProgress(smoothedProgressRef.current);
              }}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
            />
            <canvas
              ref={orbCanvasRef}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 ${
                orbFramesReady ? "opacity-100" : "opacity-0"
              }`}
            />

            {/* Subtle dark edge vignette so screen edges melt quietly into black */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 50% 38%, transparent 18%, rgba(0, 0, 0, 0.45) 65%, rgba(0, 0, 0, 0.86) 100%)",
              }}
            />

            {/* Circular Orb Aperture positioned right inside the glowing sphere in the video */}
            <div className="pointer-events-none absolute left-1/2 top-[37%] z-20 flex h-[215px] w-[215px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full sm:h-[270px] sm:w-[270px]">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(6, 9, 12, 0.56) 0%, rgba(6, 9, 12, 0.25) 64%, transparent 100%)",
                }}
              />

              {!reducedMotion ? (
                CH02_ORB_BEATS.map((beat, idx) => (
                  <div
                    key={beat.id}
                    ref={(el) => {
                      orbBeatRefs.current[idx] = el;
                    }}
                    style={{ opacity: 0, visibility: "hidden" }}
                    className="absolute inset-0 flex items-center justify-center px-6 text-center will-change-transform"
                  >
                    <p
                      className="font-opening-serif text-lg font-normal leading-snug tracking-[0.04em] text-[#F4F6F2] sm:text-2xl"
                      style={{
                        textShadow:
                          "0 2px 18px rgba(0,0,0,0.98), 0 0 28px rgba(0,0,0,0.92)",
                      }}
                    >
                      {beat.line}
                    </p>
                  </div>
                ))
              ) : (
                <div className="relative z-10 px-6 text-center">
                  <p className="font-opening-serif text-lg leading-snug text-[#F4F6F2] sm:text-2xl">
                    {CH02_ORB_BEATS[Math.max(0, activeBeat)].line}
                  </p>
                </div>
              )}
            </div>

            {/* Reduced motion step controls */}
            {reducedMotion && (
              <div className="absolute bottom-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-6 font-mono text-[10px] tracking-[0.2em] text-white/75">
                <button
                  type="button"
                  disabled={activeBeat <= 0}
                  onClick={() => {
                    const next = Math.max(0, activeBeat - 1);
                    setActiveBeat(next);
                    speakBeat(next);
                    syncOrbMediaToProgress(
                      next / Math.max(1, CH02_ORB_BEATS.length - 1)
                    );
                  }}
                  className="cursor-pointer disabled:opacity-30"
                >
                  PREV
                </button>
                <button
                  type="button"
                  disabled={activeBeat >= CH02_ORB_BEATS.length - 1}
                  onClick={() => {
                    const next = Math.min(
                      CH02_ORB_BEATS.length - 1,
                      activeBeat + 1
                    );
                    setActiveBeat(next);
                    speakBeat(next);
                    syncOrbMediaToProgress(
                      next / Math.max(1, CH02_ORB_BEATS.length - 1)
                    );
                  }}
                  className="cursor-pointer disabled:opacity-30"
                >
                  NEXT
                </button>
              </div>
            )}

            {/* Final Chapter 03 handoff pill appearing softly below the orb on final beat */}
            <div
              ref={nextBtnRef}
              style={{
                opacity: reducedMotion ? 1 : 0,
                pointerEvents: reducedMotion ? "auto" : "none",
              }}
              className="absolute left-1/2 top-[62%] z-30 -translate-x-1/2"
            >
              <Link
                href={CH02_META.nextHref}
                className="liquid-glass inline-block rounded-full px-6 py-2.5 font-mono text-[10px] tracking-[0.22em] text-white transition-colors hover:bg-white/10"
              >
                {CH02_META.nextLabel}
              </Link>
            </div>

            {/* Quiet scroll prompt at bottom-center before scrolling */}
            {!reducedMotion && (
              <p
                ref={scrollHintRef}
                className="pointer-events-none absolute bottom-8 left-1/2 z-20 -translate-x-1/2 font-mono text-[10px] tracking-[0.28em] text-white/60"
              >
                {CH02_META.scrollPrompt}
              </p>
            )}
          </section>
        </div>
      )}

      {/* Subtle corner sound toggle */}
      <div className="fixed bottom-5 right-6 z-40 flex items-center font-mono text-[10px] tracking-[0.2em] text-white/40 transition-opacity hover:text-white/95">
        <button
          type="button"
          onClick={() => {
            if (audio.autoplayBlocked) {
              manager.setSoundEnabled(true);
            } else {
              manager.setSoundEnabled(!audio.soundEnabled);
            }
          }}
          className="cursor-pointer"
        >
          {audio.autoplayBlocked
            ? "ENABLE AUDIO"
            : audio.soundEnabled
              ? "SOUND ON"
              : "MUTED"}
        </button>
      </div>
    </div>
  );
}
