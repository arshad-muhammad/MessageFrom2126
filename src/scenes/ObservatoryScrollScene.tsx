"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getGsapScroll, prefersReducedMotion } from "@/animations/scroll";
import { SCENE_MEDIA } from "@/lib/chapters";
import { getPreloadedFrames } from "@/lib/media-cache";
import {
  subscribeFramesReady,
  warmSceneVideoFramesInBackground,
} from "@/lib/preloader";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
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

export function ObservatoryScrollScene() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const cameraWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const blackVeilRef = useRef<HTMLDivElement | null>(null);
  const topShutterRef = useRef<HTMLDivElement | null>(null);
  const bottomShutterRef = useRef<HTMLDivElement | null>(null);
  const slitRef = useRef<HTMLDivElement | null>(null);
  const glassRef = useRef<HTMLDivElement | null>(null);

  const framesRef = useRef<ImageBitmap[]>([]);
  const lastDrawKeyRef = useRef("");
  const targetProgressRef = useRef(0);
  const smoothedProgressRef = useRef(0);

  const [framesReady, setFramesReady] = useState(false);

  const drawBlendedFrame = useCallback((progress: number) => {
    const frames = framesRef.current;
    const canvas = canvasRef.current;
    if (frames.length === 0 || !canvas) return;

    const exact = clamp(progress, 0, 1) * (frames.length - 1);
    const idx0 = Math.floor(exact);
    const idx1 = Math.min(frames.length - 1, idx0 + 1);
    const frac = exact - idx0;

    const key = `${idx0}:${idx1}:${Math.round(frac * 16)}`;
    if (lastDrawKeyRef.current === key) return;
    lastDrawKeyRef.current = key;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rect = canvas.getBoundingClientRect();
    const tw = Math.max(2, Math.round(rect.width * dpr));
    const th = Math.max(2, Math.round(rect.height * dpr));

    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    ctx.globalAlpha = 1;
    drawBitmapCover(ctx, frames[idx0], canvas.width, canvas.height);

    if (idx1 !== idx0 && frac > 0.03) {
      ctx.globalAlpha = frac;
      drawBitmapCover(ctx, frames[idx1], canvas.width, canvas.height);
      ctx.globalAlpha = 1;
    }
  }, []);

  useEffect(() => {
    const cached = getPreloadedFrames(SCENE_MEDIA.observatoryVideo);
    if (cached && cached.length > 0) {
      framesRef.current = cached;
      setFramesReady(true);
      drawBlendedFrame(smoothedProgressRef.current);
      return;
    }

    void warmSceneVideoFramesInBackground();
    const unsub = subscribeFramesReady((url) => {
      if (url !== SCENE_MEDIA.observatoryVideo) return;
      const loaded = getPreloadedFrames(SCENE_MEDIA.observatoryVideo);
      if (loaded && loaded.length > 0) {
        framesRef.current = loaded;
        setFramesReady(true);
        lastDrawKeyRef.current = "";
        drawBlendedFrame(smoothedProgressRef.current);
      }
    });

    return () => {
      unsub();
    };
  }, [drawBlendedFrame]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || prefersReducedMotion()) return;

    const { gsap, ScrollTrigger } = getGsapScroll();
    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 768px)",
        isMobile: "(max-width: 767px)",
      },
      (context) => {
        const { isMobile } = context.conditions as { isMobile: boolean };
        ScrollTrigger.create({
          trigger: section,
          start: "top top",
          end: `+=${isMobile ? 1500 : 2200}`,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            targetProgressRef.current = self.progress;
          },
        });
      }
    );

    const onResize = () => {
      lastDrawKeyRef.current = "";
      drawBlendedFrame(smoothedProgressRef.current);
    };
    window.addEventListener("resize", onResize);

    let active = true;
    let rafId = 0;

    const tick = () => {
      if (!active) return;
      const target = targetProgressRef.current;
      const prev = smoothedProgressRef.current;
      const next =
        Math.abs(target - prev) < 0.0003 ? target : prev + (target - prev) * 0.22;
      smoothedProgressRef.current = next;

      drawBlendedFrame(next);

      // Forward push accelerates cleanly into the observatory entrance (0.76 -> 1.0)
      const rushT = clamp((next - 0.76) / 0.24, 0, 1);
      const rushEase = easeInCubic(rushT);
      if (cameraWrapRef.current) {
        const baseScale = 1 + next * 0.14;
        const rushScale = baseScale + rushEase * 0.56;
        const driftY = -next * 1.4 - rushEase * 2.5;
        const blurPx = rushEase * 7;
        cameraWrapRef.current.style.transform = `translate3d(0, ${driftY.toFixed(2)}%, 0) scale(${rushScale.toFixed(4)})`;
        cameraWrapRef.current.style.filter =
          blurPx > 0.1 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      }

      // Entry black dissolve from YearRevealScene (0 -> 0.16)
      if (blackVeilRef.current) {
        const enterBlack = 1 - clamp(next / 0.16, 0, 1);
        blackVeilRef.current.style.opacity = enterBlack.toFixed(3);
      }

      // Architectural horizontal aperture shutters close to a glowing phosphor slit (0.80 -> 1.0)
      const shutterT = easeInOutQuad(clamp((next - 0.8) / 0.19, 0, 1));
      const shutterShift = (1 - shutterT) * 102;
      if (topShutterRef.current && bottomShutterRef.current) {
        topShutterRef.current.style.transform = `translate3d(0, -${shutterShift.toFixed(2)}%, 0)`;
        bottomShutterRef.current.style.transform = `translate3d(0, ${shutterShift.toFixed(2)}%, 0)`;
      }
      if (slitRef.current) {
        const slitOp = clamp((next - 0.84) / 0.14, 0, 1);
        slitRef.current.style.opacity = slitOp.toFixed(3);
        slitRef.current.style.transform = `scaleX(${(0.35 + slitOp * 0.65).toFixed(3)})`;
      }

      if (glassRef.current) {
        const inT = clamp((next - 0.18) / 0.15, 0, 1);
        const outT = clamp((next - 0.72) / 0.12, 0, 1);
        const op = inT * (1 - outT);
        const y = (1 - inT) * 18 - outT * 14;
        glassRef.current.style.opacity = op.toFixed(3);
        glassRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        glassRef.current.style.visibility =
          op <= 0.01 ? "hidden" : "visible";
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      mm.revert();
    };
  }, [drawBlendedFrame]);

  return (
    <section
      ref={sectionRef}
      aria-label="Observatory outside Station Nine"
      className="relative h-[100dvh] w-full overflow-hidden bg-black"
    >
      <div
        ref={cameraWrapRef}
        className="pointer-events-none absolute inset-0 origin-center will-change-transform"
      >
        {!framesReady && (
          <video
            src={SCENE_MEDIA.observatoryVideo}
            muted
            playsInline
            autoPlay
            loop
            preload="metadata"
            className="h-full w-full object-cover"
          />
        )}

        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`h-full w-full transition-opacity duration-300 ${
            framesReady ? "opacity-100" : "opacity-0"
          }`}
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 75% at 50% 45%, transparent 45%, rgba(0, 0, 0, 0.72) 100%)",
        }}
      />

      {/* Entry black dissolve veil */}
      <div
        ref={blackVeilRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-black"
        style={{ opacity: 1 }}
      />

      {/* Architectural Doorway Shutters + Center CRT Phosphor Slit Handoff */}
      <div
        ref={topShutterRef}
        aria-hidden="true"
        style={{ transform: "translate3d(0, -102%, 0)" }}
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[50%] bg-black will-change-transform"
      />
      <div
        ref={bottomShutterRef}
        aria-hidden="true"
        style={{ transform: "translate3d(0, 102%, 0)" }}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[50%] bg-black will-change-transform"
      />
      <div
        ref={slitRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-x-0 top-1/2 z-40 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-emerald-300/90 to-transparent shadow-[0_0_24px_rgba(52,211,153,0.75)] will-change-transform"
      />

      {/* Liquid Glass Morphing Message */}
      <div
        ref={glassRef}
        style={{ opacity: 0, visibility: "hidden" }}
        className="pointer-events-none absolute bottom-8 left-6 z-20 max-w-md sm:bottom-12 sm:left-12 will-change-transform"
      >
        <div className="liquid-glass-morph px-6 py-5 sm:px-7 sm:py-6">
          <p className="font-mono text-[10px] tracking-[0.22em] text-[#829D88]">
            ARRAY FOUR · SECTOR 09
          </p>
          <p className="mt-2.5 font-opening-serif text-lg font-light leading-relaxed text-[#F2F4F0] sm:text-xl">
            Every dish pointed toward the stars. Yet the narrow-band pulse is
            coming from inside our own atmosphere. Scroll down to walk inside.
          </p>
        </div>
      </div>
    </section>
  );
}
