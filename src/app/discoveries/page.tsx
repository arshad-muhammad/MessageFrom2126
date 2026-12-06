"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { EnvoyDotPortrait } from "@/components/envoy/EnvoyDotPortrait";
import { getAudioManager } from "@/lib/audio-manager";
import { PROJECT_META } from "@/lib/chapters";
import { pickEnvoyFemaleVoice } from "@/lib/envoy-dots";

const CHAPTER_DESTINATIONS = [
  {
    index: "00",
    label: "Year 2026 & Observatory",
    href: "/?phase=sequence",
  },
  {
    index: "01",
    label: "Envoy 2126",
    href: "/?phase=envoy",
  },
  {
    index: "02",
    label: "Discoveries from 2126",
    href: "/?phase=discovery",
  },
  {
    index: "03",
    label: "Images from 2126",
    href: "/?phase=archive",
  },
] as const;

const WELCOME_LINES = [
  "Welcome to Station Nine. Every recovered chapter from 2126 is open before you.",
  "Which chapter would you like to enter?",
];

export default function DiscoveriesPage() {
  const [portraitReady, setPortraitReady] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [captionText, setCaptionText] = useState(WELCOME_LINES[0]);

  const speechSessionRef = useRef(0);
  const spokeOnceRef = useRef(false);

  const speakWelcome = useCallback(() => {
    const manager = getAudioManager();
    const session = ++speechSessionRef.current;
    manager.cancelAllSpeech();

    const step = (idx: number) => {
      if (speechSessionRef.current !== session || idx >= WELCOME_LINES.length) {
        return;
      }
      const line = WELCOME_LINES[idx];
      setCaptionText(line);

      if (voiceMuted) {
        if (idx + 1 < WELCOME_LINES.length) {
          window.setTimeout(() => step(idx + 1), 2400);
        }
        return;
      }

      const voice = pickEnvoyFemaleVoice();
      manager.speakUtterance({
        text: line,
        voice,
        lang: voice?.lang || "en-US",
        rate: 0.95,
        pitch: 1.07,
        volume: 1,
        replayOnUnlock: true,
        onEnd: () => {
          if (speechSessionRef.current !== session) return;
          window.setTimeout(() => step(idx + 1), 300);
        },
        onError: () => {
          if (speechSessionRef.current !== session) return;
          window.setTimeout(() => step(idx + 1), 2400);
        },
      });
    };

    step(0);
  }, [voiceMuted]);

  useEffect(() => {
    if (!portraitReady || spokeOnceRef.current) return;
    spokeOnceRef.current = true;
    const t = window.setTimeout(() => {
      speakWelcome();
    }, 650);
    return () => window.clearTimeout(t);
  }, [portraitReady, speakWelcome]);

  useEffect(() => {
    const sessionRef = speechSessionRef;
    return () => {
      sessionRef.current += 1;
      getAudioManager().cancelAllSpeech();
    };
  }, []);

  return (
    <section
      aria-label="2126 Chapter Directory"
      className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-black text-[#D9DEDA]"
    >
      {/* 66,000-Dot Envoy Portrait Backdrop */}
      <div className="absolute inset-0">
        <EnvoyDotPortrait
          cameraY={-0.02}
          lookAtY={-0.15}
          distanceFactor={5.35}
          onReady={() => setPortraitReady(true)}
        />
      </div>

      {/* Seamless Dark Gradient Scrim for Legible Bottom Choices */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[58vh] bg-gradient-to-t from-black via-black/80 to-transparent"
      />

      {/* Minimal Top Bar: Quiet Heading Left & Voice Toggle Right */}
      <div className="relative z-20 flex items-start justify-between px-6 pt-[80px] md:px-10 md:pt-8">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#829D88]">
            2126 · Chapter Directory
          </p>
          <h1 className="mt-1 font-display text-lg font-medium tracking-[-0.01em] text-[#F0E5C8] sm:text-xl">
            Select a Destination
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !voiceMuted;
            setVoiceMuted(next);
            if (next) {
              speechSessionRef.current += 1;
              getAudioManager().cancelAllSpeech();
            } else {
              speakWelcome();
            }
          }}
          className="cursor-pointer border-0 border-b border-[#F0E5C8]/35 bg-transparent pb-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F0E5C8]/75 transition-colors hover:border-[#F0E5C8] hover:text-[#F0E5C8]"
        >
          {voiceMuted ? "Voice Muted" : "Replay Voice"}
        </button>
      </div>

      {/* Bottom Interactive Prompt & Liquid-Glass Chapter Buttons */}
      <div className="relative z-20 mx-auto w-full max-w-4xl px-6 pb-8 pt-10 text-center">
        <p
          className="mx-auto max-w-2xl font-opening-serif text-xl font-light italic leading-relaxed text-[#F0E5C8]/92 sm:text-2xl"
          style={{ textShadow: "0 2px 18px rgba(0, 0, 0, 0.95)" }}
        >
          “{captionText}”
        </p>

        <nav
          aria-label="Available chapters"
          className="mt-7 flex flex-wrap items-center justify-center gap-3"
        >
          {CHAPTER_DESTINATIONS.map((ch) => (
            <Link
              key={ch.index}
              href={ch.href}
              onClick={() => {
                getAudioManager().playEffect("click");
                getAudioManager().cancelAllSpeech();
              }}
              className="liquid-glass group inline-flex items-center gap-3 rounded-full px-5 py-3 transition-all duration-300 ease-out hover:scale-[1.03] hover:bg-white/[0.08]"
            >
              <span className="font-mono text-[10px] tracking-[0.18em] text-[#829D88]">
                {ch.index}
              </span>
              <span className="font-display text-xs font-medium tracking-[0.04em] text-[#F0E5C8] sm:text-sm">
                {ch.label}
              </span>
              <span
                aria-hidden="true"
                className="font-mono text-xs text-[#D9DEDA]/55 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-[#F0E5C8]"
              >
                →
              </span>
            </Link>
          ))}
        </nav>

        <footer className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[10px] tracking-[0.16em] text-[#D9DEDA]/45">
          <span>{PROJECT_META.title}</span>
          <span>·</span>
          <span className="text-[#D9DEDA]/75">
            {PROJECT_META.team.name}{" "}
            <span className="text-[#829D88]">({PROJECT_META.team.id})</span>
          </span>
        </footer>
      </div>
    </section>
  );
}
