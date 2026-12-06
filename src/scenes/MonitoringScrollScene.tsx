"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getGsapScroll, prefersReducedMotion } from "@/animations/scroll";
import { getAudioManager } from "@/lib/audio-manager";
import { SCENE_MEDIA } from "@/lib/chapters";
import { getPreloadedFrames } from "@/lib/media-cache";
import {
  subscribeFramesReady,
  warmSceneVideoFramesInBackground,
} from "@/lib/preloader";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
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

type TerminalStage = "scroll" | "blackhole" | "glitch-blank" | "popup";

const KEYBOARD_ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["Z", "X", "C", "V", "B", "N", "M", "DEL", "ENTER"],
];

interface MonitoringScrollSceneProps {
  onOpenArchive: () => void;
}

export function MonitoringScrollScene({
  onOpenArchive,
}: MonitoringScrollSceneProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const cameraWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const topShutterRef = useRef<HTMLDivElement | null>(null);
  const bottomShutterRef = useRef<HTMLDivElement | null>(null);
  const slitRef = useRef<HTMLDivElement | null>(null);
  const glassRef = useRef<HTMLDivElement | null>(null);

  const framesRef = useRef<ImageBitmap[]>([]);
  const lastDrawKeyRef = useRef("");
  const targetProgressRef = useRef(0);
  const smoothedProgressRef = useRef(0);

  const [framesReady, setFramesReady] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [stage, setStage] = useState<TerminalStage>("scroll");
  const [password, setPassword] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState(false);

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
    const cached = getPreloadedFrames(SCENE_MEDIA.monitoringRoomVideo);
    if (cached && cached.length > 0) {
      framesRef.current = cached;
      setFramesReady(true);
      drawBlendedFrame(smoothedProgressRef.current);
      return;
    }

    void warmSceneVideoFramesInBackground();
    const unsub = subscribeFramesReady((url) => {
      if (url !== SCENE_MEDIA.monitoringRoomVideo) return;
      const loaded = getPreloadedFrames(SCENE_MEDIA.monitoringRoomVideo);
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

  const submitPassword = useCallback(
    (currentValue: string) => {
      if (stage !== "scroll") return;
      const manager = getAudioManager();

      if (currentValue.trim().length === 0) {
        setErrorHint(true);
        manager.playEffect("click");
        return;
      }

      manager.playEffect("signal-lock");
      void manager.playBootGlitchSfx();
      setStage("blackhole");

      window.setTimeout(() => {
        setStage("glitch-blank");
        void manager.playBootGlitchSfx();
        window.setTimeout(() => {
          setStage("popup");
          manager.playEffect("click");
        }, 1050);
      }, 940);
    },
    [stage]
  );

  const handleKeyInput = useCallback(
    (key: string) => {
      if (stage !== "scroll") return;
      const manager = getAudioManager();
      manager.playEffect("click");
      setErrorHint(false);
      setActiveKey(key);
      window.setTimeout(() => setActiveKey(null), 130);

      if (key === "DEL") {
        setPassword((prev) => prev.slice(0, -1));
        return;
      }
      if (key === "ENTER") {
        setPassword((prev) => {
          submitPassword(prev);
          return prev;
        });
        return;
      }

      setPassword((prev) => (prev.length < 12 ? prev + key : prev));
    },
    [stage, submitPassword]
  );

  useEffect(() => {
    if (!showKeyboard || stage !== "scroll") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Backspace") {
        e.preventDefault();
        handleKeyInput("DEL");
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleKeyInput("ENTER");
      } else if (/^[a-zA-Z0-9]$/.test(e.key)) {
        e.preventDefault();
        handleKeyInput(e.key.toUpperCase());
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleKeyInput, showKeyboard, stage]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    if (prefersReducedMotion()) {
      setShowKeyboard(true);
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
        ScrollTrigger.create({
          trigger: section,
          start: "top top",
          end: `+=${isMobile ? 1600 : 2400}`,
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

      // Inherit forward camera inertia from Observatory aperture & focus-rack into the dark room
      const enterT = easeOutCubic(clamp(next / 0.2, 0, 1));
      if (cameraWrapRef.current) {
        const entryOvershoot = (1 - enterT) * 0.16;
        const walkScale = 1 + entryOvershoot + next * 0.16;
        const focusBlur = (1 - enterT) * 5;
        cameraWrapRef.current.style.transform = `scale(${walkScale.toFixed(4)})`;
        cameraWrapRef.current.style.filter =
          focusBlur > 0.1 ? `blur(${focusBlur.toFixed(2)}px)` : "none";
      }

      // Matched aperture shutters part cleanly from the center emerald phosphor slit (0 -> 0.18)
      const openShift = easeOutCubic(clamp(next / 0.18, 0, 1)) * 102;
      if (topShutterRef.current && bottomShutterRef.current) {
        topShutterRef.current.style.transform = `translate3d(0, -${openShift.toFixed(2)}%, 0)`;
        bottomShutterRef.current.style.transform = `translate3d(0, ${openShift.toFixed(2)}%, 0)`;
      }
      if (slitRef.current) {
        const slitOut = 1 - clamp(next / 0.14, 0, 1);
        slitRef.current.style.opacity = slitOut.toFixed(3);
      }

      if (glassRef.current) {
        const inT = clamp((next - 0.16) / 0.14, 0, 1);
        const outT = clamp((next - 0.68) / 0.14, 0, 1);
        const op = inT * (1 - outT);
        glassRef.current.style.opacity = op.toFixed(3);
        glassRef.current.style.visibility =
          op <= 0.01 ? "hidden" : "visible";
      }

      setShowKeyboard(next >= 0.84);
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
      aria-label="Monitoring Room 2026"
      className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-black"
    >
      {stage !== "popup" && stage !== "glitch-blank" && (
        <div
          className={`relative flex h-full w-full items-center justify-center ${
            stage === "blackhole" ? "black-hole-suck pointer-events-none" : ""
          }`}
        >
          <div
            ref={cameraWrapRef}
            className="pointer-events-none absolute inset-0 origin-center will-change-transform"
          >
            {!framesReady && (
              <video
                src={SCENE_MEDIA.monitoringRoomVideo}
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
                "radial-gradient(ellipse 70% 70% at 50% 50%, transparent 40%, rgba(0, 0, 0, 0.78) 100%)",
            }}
          />

          {/* Matched Aperture Shutters parting from Observatory phosphor slit */}
          <div
            ref={topShutterRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[50%] bg-black will-change-transform"
          />
          <div
            ref={bottomShutterRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[50%] bg-black will-change-transform"
          />
          <div
            ref={slitRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 z-40 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-emerald-300/90 to-transparent shadow-[0_0_24px_rgba(52,211,153,0.75)]"
          />

          <div
            ref={glassRef}
            style={{ opacity: 0, visibility: "hidden" }}
            className="pointer-events-none absolute bottom-8 left-6 z-20 max-w-md sm:bottom-12 sm:left-12"
          >
            <div className="liquid-glass-morph px-6 py-5 sm:px-7 sm:py-6">
              <p className="font-mono text-[10px] tracking-[0.22em] text-emerald-300/90">
                MONITORING ROOM B · RX-04
              </p>
              <p className="mt-2.5 font-opening-serif text-lg font-light leading-relaxed text-[#F2F4F0] sm:text-xl">
                One CRT console flickers alive with a green-blue waveform.
                Approach the screen to unlock the transmission.
              </p>
            </div>
          </div>

          {showKeyboard && (
            <div className="relative z-30 mx-auto w-[min(94vw,610px)] px-2">
              {/* Machined Anodized Hardware Input Deck */}
              <div
                className="relative rounded-[14px] border border-[#2d3035] bg-gradient-to-b from-[#1e2024] to-[#121316] p-4 shadow-[0_36px_90px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-6"
              >
                {/* Upper Instrument Header & Recessed Segment Readout */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-2 w-2 rounded-full transition-colors ${
                        errorHint
                          ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
                          : "bg-[#d4a359] shadow-[0_0_8px_rgba(212,163,89,0.55)]"
                      }`}
                    />
                    <span className="font-mono text-[10px] tracking-[0.22em] text-[#a2a5ab]">
                      RX-04 DECK
                    </span>
                  </div>

                  {/* Subtle Engraved Brass Spec Tag */}
                  <span className="rounded-[4px] border border-[#32353b] bg-[#141518] px-2 py-0.5 font-mono text-[10px] tracking-[0.18em] text-[#8d9096]">
                    PASSKEY · 2126
                  </span>
                </div>

                {/* Recessed Smoked Glass Readout Well */}
                <div
                  className={`mt-3.5 flex items-center justify-between rounded-[8px] border px-4 py-3 shadow-[inset_0_3px_10px_rgba(0,0,0,0.85)] transition-colors ${
                    errorHint
                      ? "border-red-500/45 bg-[#120b0c]"
                      : "border-[#25282d] bg-[#08090b]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {[0, 1, 2, 3].map((slot) => {
                      const ch = password[slot];
                      const isActive = slot === password.length;
                      return (
                        <div
                          key={slot}
                          className={`flex h-9 w-8 items-center justify-center rounded-[4px] border font-mono text-base sm:h-10 sm:w-9 sm:text-lg ${
                            ch
                              ? "border-[#3c3a32] bg-[#12110e] text-[#f3ebd8] shadow-[0_0_12px_rgba(243,235,216,0.16)]"
                              : isActive
                                ? "border-[#565347] bg-[#0e0f11] text-[#8d8a7e]"
                                : "border-[#1d1f23] bg-[#0b0c0e] text-[#3a3c40]"
                          }`}
                        >
                          {ch ?? "·"}
                        </div>
                      );
                    })}
                  </div>

                  <span className="font-mono text-[10px] tracking-[0.16em] text-[#7a7e85]">
                    {errorHint ? "INPUT 2126" : "ENTER KEY"}
                  </span>
                </div>

                {/* Sunken Steel Keybed Well */}
                <div
                  className="mt-4 space-y-1.5 rounded-[10px] border border-[#0a0b0d] bg-[#0b0c0e] p-2.5 shadow-[inset_0_4px_14px_rgba(0,0,0,0.9)] select-none sm:p-3"
                  role="group"
                  aria-label="Mechanical hardware keyboard"
                >
                  {KEYBOARD_ROWS.map((row, rIdx) => {
                    const rowOffsetClass =
                      rIdx === 1
                        ? "pl-1.5 sm:pl-2"
                        : rIdx === 2
                          ? "pl-3 sm:pl-4"
                          : rIdx === 3
                            ? "pl-2 sm:pl-3"
                            : "";
                    return (
                      <div
                        key={rIdx}
                        className={`flex justify-center gap-1 sm:gap-1.5 ${rowOffsetClass}`}
                      >
                        {row.map((key) => {
                          const isDel = key === "DEL";
                          const isEnter = key === "ENTER";
                          const isPressed = activeKey === key;

                          const capTone = isEnter
                            ? "bg-gradient-to-b from-[#b86743] to-[#984f30] text-[#faf6ef] border-[#66311b] shadow-[0_2px_4px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] hover:from-[#c4724e] hover:to-[#a55939]"
                            : isDel
                              ? "bg-gradient-to-b from-[#34373d] to-[#25282d] text-[#d5d7dc] border-[#15171a] shadow-[0_2px_4px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] hover:from-[#3d4148]"
                              : "bg-gradient-to-b from-[#2b2e33] to-[#1e2024] text-[#ecebe4] border-[#101215] shadow-[0_2px_4px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.1)] hover:from-[#34383f]";

                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleKeyInput(key)}
                              className={`relative flex cursor-pointer select-none items-start justify-start rounded-[5px] border-x border-t border-white/[0.06] border-b-[4px] font-mono transition-all duration-75 ${
                                isEnter || isDel
                                  ? "h-9 px-2.5 pt-1.5 text-[10px] tracking-[0.08em] sm:h-10 sm:px-3.5"
                                  : "h-9 w-7 pl-1.5 pt-1 text-[11px] sm:h-10 sm:w-10 sm:pl-2 sm:pt-1.5 sm:text-xs"
                              } ${capTone} ${
                                isPressed
                                  ? "translate-y-[3px] border-b-[1px] brightness-110"
                                  : "active:translate-y-[3px] active:border-b-[1px]"
                              }`}
                            >
                              {key}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {stage === "glitch-blank" && (
        <div
          aria-hidden="true"
          className="relative z-40 h-full w-full overflow-hidden bg-black"
        >
          <div className="screen-glitch-burst pointer-events-none absolute inset-0">
            <div className="crt-scanlines absolute inset-0 opacity-90" />
            <div className="absolute inset-x-0 top-[18%] h-3 -translate-x-3 bg-gradient-to-r from-red-500/40 via-white/35 to-cyan-400/40 mix-blend-screen" />
            <div className="absolute inset-x-0 top-[46%] h-6 translate-x-4 bg-gradient-to-r from-cyan-400/35 via-emerald-200/45 to-red-500/35 mix-blend-screen" />
            <div className="absolute inset-x-0 top-[74%] h-2 -translate-x-2 bg-white/40" />
            <div className="absolute inset-0 bg-white/[0.04]" />
          </div>
        </div>
      )}

      {stage === "popup" && (
        <div
          className="relative z-40 flex h-full w-full items-center justify-center bg-black px-6"
          onWheel={(e) => {
            if (e.deltaY < -20) {
              targetProgressRef.current = 0.72;
              setStage("scroll");
            }
          }}
        >
          <button
            type="button"
            onClick={() => {
              targetProgressRef.current = 0.72;
              setStage("scroll");
            }}
            className="fixed left-5 top-[80px] z-50 cursor-pointer border-0 border-b border-white/35 bg-transparent pb-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/75 transition-colors hover:border-white hover:text-white md:left-7 md:top-6"
          >
            ← Back
          </button>
          <button
            type="button"
            onClick={() => {
              const manager = getAudioManager();
              manager.playEffect("fragment");
              // Prime speechSynthesis inside user click gesture so female narration plays reliably
              if (typeof window !== "undefined" && "speechSynthesis" in window) {
                try {
                  window.speechSynthesis.cancel();
                } catch {
                  // Ignore speechSynthesis init issues
                }
              }
              onOpenArchive();
            }}
            aria-label="Open incoming message from 2126"
            className="group relative flex cursor-pointer flex-col items-center gap-6 focus:outline-none"
          >
            {/* Refined notification icon with glowing red dot */}
            <div className="relative flex h-24 w-24 items-center justify-center rounded-[26px] border border-white/25 bg-gradient-to-b from-white/[0.11] to-white/[0.03] shadow-[0_20px_70px_rgba(0,0,0,0.9),inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-xl transition-all duration-300 group-hover:scale-105 group-hover:border-white/50 group-hover:shadow-[0_0_50px_rgba(239,68,68,0.22),inset_0_1px_1px_rgba(255,255,255,0.35)]">
              <svg
                viewBox="0 0 32 32"
                className="h-10 w-10 text-[#F4F6F2] transition-transform duration-300 group-hover:scale-105"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.45"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 9.5A2.5 2.5 0 0 1 7.5 7h17A2.5 2.5 0 0 1 27 9.5v13a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 5 22.5v-13Z" />
                <path d="m6.5 9 9.5 7 9.5-7" />
              </svg>

              {/* Glowing red notification dot */}
              <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-red-500 ring-2 ring-black shadow-[0_0_16px_rgba(239,68,68,1)]" />
              </span>
            </div>

            {/* Flickering minimal click prompt */}
            <div className="prompt-flicker-anim text-center font-mono">
              <p className="text-[11px] tracking-[0.28em] text-[#F2F4F0]">
                INCOMING MESSAGE · 2126
              </p>
              <p className="mt-2 text-[10px] tracking-[0.24em] text-red-400 group-hover:text-red-300">
                [ CLICK TO OPEN ]
              </p>
            </div>
          </button>
        </div>
      )}
    </section>
  );
}
