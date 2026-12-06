"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { getGsapScroll, prefersReducedMotion } from "@/animations/scroll";
import {
  ACTION_2026_ITEMS,
  createActionCardsSheet,
  createAnimatedFlockCanvas,
  createBandWaveCanvas,
  createBotanicalCanopyCanvas,
  createObservatoryHorizonCanvas,
  createSlatCanvas,
  type Action2026Card,
  type SlatLayer,
} from "@/lib/slat-renderer";
import { PROJECT_META } from "@/lib/chapters";
import { EnvoyClosingSection } from "@/scenes/EnvoyClosingSection";
import "@/styles/station-exit.css";

interface StationExitSequenceProps {
  visitorName?: string;
  onReenterArchive: () => void;
  onBackToHorizon?: () => void;
  onReplaySequence?: () => void;
}

const PROLOGUE_QUOTE =
  "THE FUTURE WAS NEVER SAVED BY A MIRACLE IN 2100 — IT BEGAN WITH THREE QUIET DECISIONS BUILT IN 2026";

function seededCardJitter(idx: number) {
  let seed = 3 + idx * 71;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const s1 = next() > 0.5 ? 1 : -1;
  const s2 = next() > 0.5 ? 1 : -1;
  const s3 = next() > 0.5 ? 1 : -1;
  return {
    rx: (10 * next() + 20) * s1,
    ry: 5 * s2 + (idx % 2 === 0 ? 15 : -15) + 75,
    rot: (5 * next() + 5) * s3,
  };
}

export function StationExitSequence({
  visitorName = "Researcher",
  onReenterArchive,
  onBackToHorizon,
  onReplaySequence,
}: StationExitSequenceProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const prologueRef = useRef<HTMLElement>(null);
  const prologueCanvasRef = useRef<HTMLCanvasElement>(null);
  const bandCanvasRef = useRef<HTMLCanvasElement>(null);
  const whyRef = useRef<HTMLElement>(null);
  const whyCanvasRef = useRef<HTMLCanvasElement>(null);
  const whyTitleRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([null, null, null]);

  const [activeCard, setActiveCard] = useState<Action2026Card | null>(null);
  const [cardSheetUrl] = useState(() =>
    typeof document !== "undefined" ? createActionCardsSheet() : ""
  );

  const quoteChars = useMemo(() => PROLOGUE_QUOTE.split(""), []);

  // Lock scroll strictly at y=0 and absorb gallery inertia, then allow upward scroll-back to gallery
  const [exitingBack, setExitingBack] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    let entryLocked = true;
    let backPull = 0;
    let returning = false;

    const handleWheel = (e: WheelEvent) => {
      if (entryLocked) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: "auto" });
        return;
      }

      if (returning) return;

      if (window.scrollY <= 4 && e.deltaY < 0) {
        e.preventDefault();
        backPull += Math.abs(e.deltaY);
        if (backPull > 160) {
          returning = true;
          setExitingBack(true);
          window.setTimeout(() => {
            onReenterArchive();
          }, 360);
        }
      } else {
        backPull = 0;
      }
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    const releaseTimer = window.setTimeout(() => {
      entryLocked = false;
    }, 650);

    return () => {
      window.clearTimeout(releaseTimer);
      window.removeEventListener("wheel", handleWheel);
    };
  }, [onReenterArchive]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeCard) {
        setActiveCard(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeCard]);

  useEffect(() => {
    if (
      !prologueCanvasRef.current ||
      !bandCanvasRef.current ||
      !whyCanvasRef.current ||
      !prologueRef.current ||
      !whyRef.current
    ) {
      return;
    }

    const reduced = prefersReducedMotion();
    const isDesktop = window.innerWidth >= 992;
    const { gsap, ScrollTrigger } = getGsapScroll();
    gsap.config({ nullTargetWarn: false });

    const canopyCanvas = createBotanicalCanopyCanvas();
    const horizonCanvas = createObservatoryHorizonCanvas();
    const bandCanvas = createBandWaveCanvas();
    const flockPrologue = createAnimatedFlockCanvas();
    const flockSection3 = createAnimatedFlockCanvas();

    const prologueFlockLayer: SlatLayer = {
      id: "p-flock",
      source: flockPrologue.canvas,
      dynamic: true,
      cut: 0.015,
      config: isDesktop
        ? {
            x: -20,
            y: 38,
            width: 20,
            height: 20,
            heightMode: "vw",
            xSquares: 140,
            ySquares: 140,
            blackPoint: 210,
            whitePoint: 20,
            bgOpacity: 0,
          }
        : {
            x: -50,
            y: 40,
            width: 50,
            height: 50,
            heightMode: "vw",
            xSquares: 110,
            ySquares: 110,
            blackPoint: 210,
            whitePoint: 20,
            bgOpacity: 0,
          },
    };

    const prologueLayers: SlatLayer[] = [
      {
        id: "p-canopy-l",
        source: canopyCanvas,
        cut: 0.03,
        config: isDesktop
          ? {
              x: -8,
              y: 8,
              width: 36,
              height: 90,
              xSquares: 125,
              ySquares: 150,
              blackPoint: 205,
              whitePoint: 22,
              bgOpacity: 0,
            }
          : {
              x: -22,
              y: 52,
              width: 70,
              height: 48,
              xSquares: 95,
              ySquares: 110,
              blackPoint: 205,
              whitePoint: 22,
              bgOpacity: 0,
            },
      },
      {
        id: "p-canopy-r",
        source: canopyCanvas,
        flipX: true,
        cut: 0.03,
        config: isDesktop
          ? {
              x: 64,
              y: 40,
              width: 24,
              height: 58,
              xSquares: 110,
              ySquares: 130,
              blackPoint: 205,
              whitePoint: 28,
              bgOpacity: 0,
            }
          : {
              x: 52,
              y: 64,
              width: 52,
              height: 36,
              xSquares: 85,
              ySquares: 95,
              blackPoint: 205,
              whitePoint: 28,
              bgOpacity: 0,
            },
      },
      {
        id: "p-horizon",
        source: horizonCanvas,
        cut: 0.02,
        config: isDesktop
          ? {
              x: 8,
              y: 52,
              width: 50,
              height: 38,
              xSquares: 190,
              ySquares: 120,
              blackPoint: 200,
              whitePoint: 25,
              bgOpacity: 0,
            }
          : {
              x: -4,
              y: 72,
              width: 92,
              height: 26,
              xSquares: 120,
              ySquares: 80,
              blackPoint: 200,
              whitePoint: 25,
              bgOpacity: 0,
            },
      },
      prologueFlockLayer,
    ];

    const prologueSlat = createSlatCanvas(prologueCanvasRef.current, prologueLayers, {
      bg: "#08090c",
      fill: "#d9d8cf",
    });

    const bandSlat = createSlatCanvas(
      bandCanvasRef.current,
      [
        {
          id: "band-wave",
          source: bandCanvas,
          cut: 0,
          config: {
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            xSquares: 150,
            ySquares: 40,
            blackPoint: 205,
            whitePoint: 15,
            bgOpacity: 1,
          },
        },
      ],
      { bg: "#08090c", fill: "#0f131b" }
    );

    const sec3Flock: SlatLayer = {
      id: "w-flock",
      source: flockSection3.canvas,
      dynamic: true,
      cut: 0.015,
      config: isDesktop
        ? {
            x: 9,
            y: 11,
            width: 22,
            height: 22,
            heightMode: "vw",
            xSquares: 140,
            ySquares: 140,
            blackPoint: reduced ? 200 : 256,
            whitePoint: reduced ? 55 : 255,
            bgOpacity: 0,
          }
        : {
            x: 52,
            y: 0,
            width: 46,
            height: 18,
            xSquares: 100,
            ySquares: 100,
            blackPoint: 200,
            whitePoint: 55,
            bgOpacity: 0,
          },
    };

    const sec3TopTree: SlatLayer = {
      id: "w-tree-top",
      source: canopyCanvas,
      flipX: true,
      cut: 0.03,
      config: isDesktop
        ? {
            x: 77,
            y: 4,
            width: 21,
            height: 50,
            xSquares: 170,
            ySquares: 150,
            gamma: 0.6,
            blackPoint: reduced ? 195 : 256,
            whitePoint: reduced ? 30 : 255,
            bgOpacity: 0,
          }
        : {
            x: 62,
            y: 1,
            width: 34,
            height: 13,
            xSquares: 110,
            ySquares: 100,
            gamma: 0.6,
            blackPoint: 195,
            whitePoint: 30,
            bgOpacity: 0,
          },
    };

    const sec3BotTree: SlatLayer = {
      id: "w-tree-bot",
      source: canopyCanvas,
      cut: 0.03,
      config: isDesktop
        ? {
            x: 1,
            y: 62,
            width: 14,
            height: 34,
            xSquares: 170,
            ySquares: 150,
            gamma: 0.6,
            blackPoint: reduced ? 195 : 256,
            whitePoint: reduced ? 30 : 255,
            bgOpacity: 0,
          }
        : {
            x: 2,
            y: 86,
            width: 30,
            height: 12,
            xSquares: 100,
            ySquares: 100,
            gamma: 0.6,
            blackPoint: 195,
            whitePoint: 30,
            bgOpacity: 0,
          },
    };

    const whySlat = createSlatCanvas(
      whyCanvasRef.current,
      [sec3Flock, sec3TopTree, sec3BotTree],
      { bg: "#0f131b", fill: "#283934" }
    );

    let flockRaf = 0;
    const t0 = performance.now();
    const tickFlock = (now: number) => {
      if (!reduced) {
        const sec = (now - t0) / 1000;
        flockPrologue.step(sec);
        flockSection3.step(sec + 1.4);
      }
      flockRaf = requestAnimationFrame(tickFlock);
    };
    flockRaf = requestAnimationFrame(tickFlock);

    const ctx = gsap.context(() => {
      if (reduced) return;

      const charEls = rootRef.current?.querySelectorAll(".ex-quote-char");
      if (charEls && charEls.length > 0) {
        gsap.to(charEls, {
          opacity: 1,
          stagger: 0.04,
          ease: "power2.out",
          scrollTrigger: {
            trigger: prologueRef.current,
            start: "top 85%",
            end: "bottom 65%",
            scrub: true,
          },
        });
      }

      const prologueFlight = gsap.to(prologueFlockLayer.config, {
        x: 105,
        duration: 7,
        ease: "none",
        repeat: -1,
        repeatDelay: 2,
      });

      ScrollTrigger.create({
        trigger: prologueRef.current,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => {
          if (self.isActive) prologueFlight.play();
          else prologueFlight.pause();
        },
      });

      const sec3Flight = gsap.to(sec3Flock.config, {
        x: 102,
        duration: 7,
        ease: "none",
        repeat: -1,
        repeatDelay: 2,
      });

      ScrollTrigger.create({
        trigger: whyRef.current,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => {
          if (self.isActive) sec3Flight.play();
          else sec3Flight.pause();
        },
      });

      if (isDesktop) {
        gsap.to(sec3Flock.config, {
          blackPoint: 200,
          whitePoint: 55,
          ease: "none",
          scrollTrigger: {
            trigger: whyRef.current,
            start: "top 80%",
            end: "top -45%",
            scrub: true,
          },
        });

        [sec3TopTree.config, sec3BotTree.config].forEach((cfg) => {
          gsap.to(cfg, {
            blackPoint: 195,
            whitePoint: 30,
            ease: "none",
            scrollTrigger: {
              trigger: whyRef.current,
              start: "top 80%",
              end: "top -45%",
              scrub: true,
            },
          });
        });

        if (whyTitleRef.current) {
          gsap.fromTo(
            whyTitleRef.current,
            { scale: 0.2, opacity: 0.1 },
            {
              scale: 1,
              opacity: 1,
              ease: "power2.inOut",
              scrollTrigger: {
                trigger: whyRef.current,
                start: "top 75%",
                end: "top -35%",
                scrub: true,
              },
            }
          );
        }

        const cardTl = gsap.timeline({
          scrollTrigger: {
            trigger: whyRef.current,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.35,
          },
        });

        cardRefs.current.forEach((el, idx) => {
          if (!el) return;
          const jitter = seededCardJitter(idx);
          const rect = el.getBoundingClientRect();
          const offRightX = window.innerWidth - rect.left + 80;

          cardTl.fromTo(
            el,
            {
              x: offRightX,
              xPercent: jitter.rx,
              yPercent: jitter.ry,
              rotation: jitter.rot,
            },
            {
              x: 0,
              xPercent: 0,
              yPercent: 0,
              rotation: 0,
              ease: "power2.out",
              duration: 1,
            },
            idx * 0.45
          );
        });

        cardTl.to({}, { duration: 0.35 });
      } else {
        cardRefs.current.forEach((el) => {
          if (!el) return;
          gsap.from(el, {
            scale: 0,
            rotateY: -90,
            rotation: -25,
            transformPerspective: 1000,
            duration: 1.1,
            delay: 0.15,
            ease: "power2.out",
            scrollTrigger: {
              trigger: el,
              start: "top 85%",
              toggleActions: "play none none reset",
            },
          });
        });
      }

      ScrollTrigger.refresh();
    }, rootRef);

    return () => {
      cancelAnimationFrame(flockRaf);
      ctx.revert();
      prologueSlat.destroy();
      bandSlat.destroy();
      whySlat.destroy();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="ex-root"
      style={{
        opacity: exitingBack ? 0 : 1,
        transition: "opacity 0.35s ease",
      }}
    >
      {/* Fixed minimal back to gallery link */}
      <button
        type="button"
        className="ex-intro-back"
        onClick={() => {
          setExitingBack(true);
          window.setTimeout(onReenterArchive, 320);
        }}
      >
        ← Back to gallery
      </button>

      {/* Section 1: 66,000-Dot Woman Introducing How 2026 Implements These Discoveries */}
      <EnvoyClosingSection variant="bridge" visitorName={visitorName} />

      {/* Section 2: Prologue */}
      <section ref={prologueRef} id="prologue" className="ex-prologue">
        <canvas ref={prologueCanvasRef} className="ex-prologue-canvas" />

        <div className="ex-quote-box">
          <blockquote className="ex-quote">
            {quoteChars.map((ch, i) => (
              <span key={i} className="ex-quote-char">
                {ch}
              </span>
            ))}
          </blockquote>
        </div>

        <div className="ex-lbl ex-dots-label">PROLOGUE</div>
      </section>

      {/* Slat Band Transition Strip */}
      <div className="ex-band-strip" aria-hidden="true">
        <canvas ref={bandCanvasRef} className="ex-band-canvas" />
      </div>

      {/* Section 3: What Starts In 2026 */}
      <section ref={whyRef} id="what-2026-builds" className="ex-why">
        <div className="ex-why-sticky">
          <canvas ref={whyCanvasRef} className="ex-why-canvas" />

          <div className="ex-why-frame">
            <div ref={whyTitleRef} className="ex-why-title-block">
              <div className="ex-lbl ex-why-kicker">2026</div>
              <h2 className="ex-why-h2">
                <span>WHAT STARTS</span>
                <span className="ex-why-line2">IN 2026</span>
              </h2>
            </div>

            {ACTION_2026_ITEMS.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                type="button"
                aria-label={item.title}
                className={`ex-card ex-card-${idx + 1}`}
                style={{
                  backgroundImage: cardSheetUrl ? `url("${cardSheetUrl}")` : undefined,
                }}
                onClick={() => setActiveCard(item)}
              >
                <div className="ex-card-scrim">
                  <div className="ex-card-title">{item.title}</div>
                  <span className="ex-card-arrow" aria-hidden="true">
                    ↗
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Monograph Drawer for Card Details */}
      {activeCard && (
        <div
          className="ex-modal-backdrop"
          onClick={() => setActiveCard(null)}
          role="dialog"
          aria-modal="true"
          aria-label={activeCard.title}
        >
          <div
            className="ex-modal-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <span
                className="ex-mono"
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  color: "var(--ex-sage)",
                  textTransform: "uppercase",
                }}
              >
                {activeCard.horizon}
              </span>
              <button
                type="button"
                className="ex-footer-link"
                onClick={() => setActiveCard(null)}
              >
                Close
              </button>
            </div>

            <h3
              style={{
                margin: "14px 0 0",
                fontFamily: "var(--font-display), system-ui, sans-serif",
                fontWeight: 500,
                fontSize: "34px",
                textTransform: "uppercase",
                lineHeight: 1.04,
              }}
            >
              {activeCard.title}
            </h3>
            <p
              style={{
                margin: "6px 0 0",
                fontFamily: "var(--font-opening-serif), Georgia, serif",
                fontStyle: "italic",
                fontSize: "19px",
                color: "rgba(236, 235, 228, 0.65)",
              }}
            >
              {activeCard.subtitle}
            </p>
            <p
              style={{
                margin: "18px 0 0",
                fontSize: "15.5px",
                lineHeight: 1.65,
                color: "rgba(236, 235, 228, 0.86)",
              }}
            >
              {activeCard.summary}
            </p>

            <ul
              style={{
                margin: "20px 0 0",
                paddingLeft: "18px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                fontSize: "14.5px",
                lineHeight: 1.55,
                color: "rgba(236, 235, 228, 0.78)",
              }}
            >
              {activeCard.steps2026.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>

            <p
              style={{
                margin: "22px 0 0",
                paddingTop: "16px",
                borderTop: "1px solid rgba(236, 235, 228, 0.14)",
                fontSize: "14.5px",
                lineHeight: 1.55,
                color: "var(--ex-sage)",
              }}
            >
              By 2126: {activeCard.outcome2126}
            </p>
          </div>
        </div>
      )}

      {/* Returning 66,000-Dot Envoy Closing Message Before Footer */}
      <EnvoyClosingSection visitorName={visitorName} />

      {/* Animated Editorial Footer */}
      <footer className="ex-footer" aria-label="2126 Archive Footer">
        <svg
          className="ex-footer-wave"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            className="ex-footer-wave-path"
            d="M0,118 C180,40 310,145 480,82 C640,22 770,138 960,72 C1120,16 1280,126 1440,56"
            fill="none"
            stroke="#9bb7ad"
            strokeWidth="1.2"
          />
          <path
            className="ex-footer-wave-path"
            style={{ animationDelay: "1.5s", opacity: 0.35 }}
            d="M0,136 C210,82 370,152 560,104 C760,54 910,148 1140,94 C1290,58 1380,106 1440,86"
            fill="none"
            stroke="#ecebe4"
            strokeWidth="0.8"
          />
        </svg>

        <div className="ex-footer-inner">
          <div className="ex-footer-top">
            <p
              style={{
                margin: 0,
                maxWidth: "460px",
                fontFamily: "var(--font-opening-serif), Georgia, serif",
                fontSize: "19px",
                lineHeight: 1.55,
                color: "rgba(236, 235, 228, 0.72)",
              }}
            >
              &ldquo;We survived because enough people in 2026 treated a century ahead
              as neighbors in the next room.&rdquo;
            </p>

            <div className="ex-footer-team">
              <div className="ex-footer-team-label">Verified Team</div>
              <div className="ex-footer-team-value">
                {PROJECT_META.team.name}
                <span className="ex-footer-team-id">
                  ({PROJECT_META.team.id})
                </span>
              </div>
            </div>
          </div>

          <div className="ex-footer-wordmark">A MESSAGE FROM 2126</div>

          <div className="ex-footer-bottom">
            <span>23°01&apos;S · 67°45&apos;W</span>
            <span>Visitor: {visitorName}</span>
            <span>2026 — 2126</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
