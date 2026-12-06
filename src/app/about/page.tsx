"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/animations/scroll";
import { EnvoyDotPortrait } from "@/components/envoy/EnvoyDotPortrait";
import { getAudioManager } from "@/lib/audio-manager";
import { PROJECT_META } from "@/lib/chapters";
import { pickEnvoyFemaleVoice } from "@/lib/envoy-dots";

const ABOUT_PARAGRAPHS = [
  "A Message From 2126 is a speculative scientific archive—an imagined century-long bridge between your world and ours.",
  "On October 14, 2026, Station Nine's deep-array receivers isolated an impossible narrow-band carrier at 1420.405 megahertz, stamped one hundred years ahead.",
  "Rather than warning of collapse, the transmission preserves the deliberate shifts—photonic computing, coastal fusion, ocean restoration, and century-scale stewardship—that made 2126 possible.",
  "Built by Team FlareX, this interactive portal invites you to walk the visual archive, explore the discoveries, and shape what begins in 2026.",
] as const;

export default function AboutPage() {
  const [portraitReady, setPortraitReady] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [allRevealed, setAllRevealed] = useState(false);

  const speechSessionRef = useRef(0);
  const startedRef = useRef(false);
  const boundaryTargetRef = useRef(0);
  const rafRef = useRef(0);

  const revealAllNow = useCallback(() => {
    speechSessionRef.current += 1;
    window.cancelAnimationFrame(rafRef.current);
    setActiveIdx(ABOUT_PARAGRAPHS.length - 1);
    setRevealedCount(ABOUT_PARAGRAPHS[ABOUT_PARAGRAPHS.length - 1].length);
    setAllRevealed(true);
  }, []);

  const startNarrationAndReveal = useCallback(() => {
    const manager = getAudioManager();
    const session = ++speechSessionRef.current;
    manager.cancelAllSpeech();
    window.cancelAnimationFrame(rafRef.current);

    if (prefersReducedMotion()) {
      revealAllNow();
      return;
    }

    setAllRevealed(false);
    setActiveIdx(0);
    setRevealedCount(0);

    const playParagraph = (idx: number) => {
      if (speechSessionRef.current !== session) return;
      if (idx >= ABOUT_PARAGRAPHS.length) {
        setAllRevealed(true);
        return;
      }

      const text = ABOUT_PARAGRAPHS[idx];
      setActiveIdx(idx);
      setRevealedCount(0);
      boundaryTargetRef.current = 0;

      let finished = false;
      let startMs = performance.now();
      let currentFloat = 0;

      const tick = (now: number) => {
        if (speechSessionRef.current !== session || finished) return;
        const elapsed = (now - startMs) / 1000;
        const estimated = elapsed * 15.8;
        const target = Math.min(
          text.length,
          Math.max(estimated, boundaryTargetRef.current)
        );
        currentFloat += (target - currentFloat) * 0.25;
        if (target > currentFloat) currentFloat = Math.max(currentFloat, target - 0.5);

        const nextCount = Math.min(text.length, Math.ceil(currentFloat));
        setRevealedCount(nextCount);

        if (nextCount < text.length) {
          rafRef.current = window.requestAnimationFrame(tick);
        }
      };

      const finishParagraph = () => {
        if (finished || speechSessionRef.current !== session) return;
        finished = true;
        window.cancelAnimationFrame(rafRef.current);
        setRevealedCount(text.length);
        window.setTimeout(() => {
          playParagraph(idx + 1);
        }, 320);
      };

      rafRef.current = window.requestAnimationFrame(tick);

      if (voiceMuted) {
        const silentDurationMs = Math.max(2200, (text.length / 16.5) * 1000);
        window.setTimeout(finishParagraph, silentDurationMs);
        return;
      }

      const voice = pickEnvoyFemaleVoice();
      manager.speakUtterance({
        text,
        voice,
        lang: voice?.lang || "en-US",
        rate: 0.94,
        pitch: 1.06,
        volume: 1,
        replayOnUnlock: true,
        onBoundary: (charIndex, charLength) => {
          if (speechSessionRef.current !== session) return;
          if (boundaryTargetRef.current === 0) {
            startMs = performance.now() - (charIndex / 15.8) * 1000;
          }
          boundaryTargetRef.current = Math.max(
            boundaryTargetRef.current,
            charIndex + Math.max(1, charLength)
          );
        },
        onEnd: finishParagraph,
        onError: () => {
          const fallbackMs = Math.max(2400, (text.length / 16) * 1000);
          window.setTimeout(finishParagraph, fallbackMs);
        },
      });
    };

    playParagraph(0);
  }, [revealAllNow, voiceMuted]);

  useEffect(() => {
    if (!portraitReady || startedRef.current) return;
    startedRef.current = true;
    const t = window.setTimeout(() => {
      startNarrationAndReveal();
    }, 550);
    return () => window.clearTimeout(t);
  }, [portraitReady, startNarrationAndReveal]);

  useEffect(() => {
    const sessionRef = speechSessionRef;
    return () => {
      sessionRef.current += 1;
      window.cancelAnimationFrame(rafRef.current);
      getAudioManager().cancelAllSpeech();
    };
  }, []);

  return (
    <section
      aria-label="About A Message From 2126"
      className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-black text-[#D9DEDA]"
    >
      {/* Subtle Ambient Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_72%_45%,rgba(130,157,136,0.09)_0%,rgba(0,0,0,0)_58%)]"
      />

      {/* Top-Right Quiet Voice Control */}
      <button
        type="button"
        onClick={() => {
          const next = !voiceMuted;
          setVoiceMuted(next);
          if (next) {
            getAudioManager().cancelAllSpeech();
          } else {
            startNarrationAndReveal();
          }
        }}
        className="fixed right-6 top-[80px] z-20 cursor-pointer border-0 border-b border-[#F0E5C8]/35 bg-transparent pb-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F0E5C8]/75 transition-colors hover:border-[#F0E5C8] hover:text-[#F0E5C8] md:right-10 md:top-8"
      >
        {voiceMuted ? "Voice Muted" : "Replay Voice"}
      </button>

      {/* Main Split Content: Liquid Glass Narrative Left + 66,000-Dot Woman Right */}
      <div className="relative z-10 mx-auto my-auto grid w-full max-w-6xl items-center gap-8 px-6 pb-8 pt-[110px] md:px-10 md:pt-24 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
        {/* Right-side on desktop (first on mobile) 66,000-Dot Woman */}
        <div className="relative order-1 h-[320px] w-full sm:h-[380px] lg:order-2 lg:h-[580px]">
          <EnvoyDotPortrait
            cameraY={-0.04}
            lookAtY={-0.1}
            distanceFactor={4.85}
            onReady={() => setPortraitReady(true)}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black to-transparent"
          />
        </div>

        {/* Liquid-Glass Narrative Panel with Smooth Letter-by-Letter Reveal */}
        <div className="order-2 lg:order-1">
          <div className="liquid-glass rounded-3xl bg-[#0a0d0f]/65 p-7 sm:p-10">
            <div className="flex items-center justify-between gap-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#829D88]">
                2126 Archive // About
              </p>
              {!allRevealed && (
                <button
                  type="button"
                  onClick={revealAllNow}
                  className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.16em] text-[#D9DEDA]/50 transition-colors hover:text-[#D9DEDA]"
                >
                  Reveal All
                </button>
              )}
            </div>

            <h1 className="mt-3 font-display text-2xl font-medium tracking-[-0.01em] text-[#F0E5C8] sm:text-3xl">
              {PROJECT_META.title}
            </h1>

            <div className="mt-6 space-y-4 font-body text-[14.5px] leading-[1.75] text-[#D9DEDA]/88 sm:text-[15.5px]">
              {ABOUT_PARAGRAPHS.map((para, pIdx) => {
                const isPast = allRevealed || pIdx < activeIdx;
                const isCurrent = !allRevealed && pIdx === activeIdx;
                const visibleChars = isPast
                  ? para.length
                  : isCurrent
                    ? revealedCount
                    : 0;

                return (
                  <p key={pIdx} className="m-0">
                    {isPast ? (
                      para
                    ) : (
                      <>
                        {para.split("").map((ch, cIdx) => {
                          const shown = cIdx < visibleChars;
                          return (
                            <span
                              key={cIdx}
                              style={{
                                opacity: shown ? 1 : 0,
                                filter: shown ? "blur(0px)" : "blur(4px)",
                                transition:
                                  "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), filter 240ms cubic-bezier(0.22, 1, 0.36, 1)",
                              }}
                            >
                              {ch}
                            </span>
                          );
                        })}
                      </>
                    )}
                  </p>
                );
              })}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-white/10 pt-6">
              <Link
                href="/discoveries"
                onClick={() => {
                  getAudioManager().playEffect("click");
                  getAudioManager().cancelAllSpeech();
                }}
                className="liquid-glass inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#F0E5C8] transition-all duration-300 hover:scale-[1.03] hover:bg-white/[0.08]"
              >
                Explore Chapters →
              </Link>
              <Link
                href="/?phase=sequence"
                onClick={() => {
                  getAudioManager().playEffect("click");
                  getAudioManager().cancelAllSpeech();
                }}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D9DEDA]/75 transition-colors hover:border-[#829D88] hover:text-[#F0E5C8]"
              >
                Return to Sequence
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Verified Team Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-white/10 px-6 py-5 md:px-10">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#D9DEDA]/45">
          {PROJECT_META.title} · {PROJECT_META.mark}
        </span>
        <span className="text-xs text-[#D9DEDA]">
          <span className="mr-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#D9DEDA]/45">
            Verified Team
          </span>
          <span className="font-display font-medium">
            {PROJECT_META.team.name}
          </span>{" "}
          <span className="font-mono text-[11px] text-[#829D88]">
            ({PROJECT_META.team.id})
          </span>
        </span>
      </footer>
    </section>
  );
}
