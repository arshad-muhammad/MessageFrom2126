"use client";

import React, { useEffect, useState } from "react";
import { prefersReducedMotion } from "@/animations/scroll";

interface SignalWaveformProps {
  cracked?: boolean;
  inspected?: boolean;
  onClickSignal?: () => void;
}

export function SignalWaveform({
  cracked = false,
  inspected = false,
  onClickSignal,
}: SignalWaveformProps) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;
    let active = true;

    const step = () => {
      if (!active) return;
      setPhase((p) => (p + (cracked ? 0.24 : 0.08)) % (Math.PI * 20));
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [cracked]);

  const points: string[] = [];
  const total = 72;
  for (let i = 0; i <= total; i += 1) {
    const x = (i / total) * 640;
    const norm = i / total;
    const distFromCenter = Math.abs(norm - 0.5);
    const envelope = Math.exp(-Math.pow(distFromCenter / 0.11, 2));
    const harmonic =
      Math.sin(norm * 38 + phase) * 34 * envelope +
      Math.sin(norm * 14 - phase * 0.7) * (cracked ? 16 : 4);
    const crackNoise = cracked
      ? Math.sin(i * 19.3 + phase * 3) * 18
      : Math.sin(i * 7.1 + phase * 0.4) * 1.8;
    const y = 64 + harmonic + crackNoise;
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  return (
    <div className="relative border border-[var(--color-border)] bg-[var(--color-void)]/85 p-3">
      <div className="mb-2 flex items-center justify-between font-mono text-[10px] tracking-[0.16em]">
        <span className="text-[var(--color-signal)]">
          {cracked
            ? "CARRIER INSTABILITY // HARMONIC SURGE"
            : "1420.405 MHz // NARROW-BAND SIGNAL LOCK"}
        </span>
        <span className="text-[var(--color-text-subtle)]">
          {inspected ? "PEAK INSPECTED" : "LIVE BUFFER"}
        </span>
      </div>

      <svg
        viewBox="0 0 640 128"
        className="h-24 w-full sm:h-28"
        aria-label="Transmission signal waveform"
      >
        {/* Reference baselines */}
        <line
          x1="0"
          y1="64"
          x2="640"
          y2="64"
          stroke="rgba(217, 222, 218, 0.1)"
          strokeWidth="1"
        />
        <line
          x1="320"
          y1="8"
          x2="320"
          y2="120"
          stroke="rgba(130, 157, 136, 0.25)"
          strokeDasharray="3 4"
          strokeWidth="1"
        />

        <polyline
          fill="none"
          stroke={cracked ? "#D9DEDA" : "#829D88"}
          strokeWidth={cracked ? "1.8" : "1.5"}
          points={points.join(" ")}
        />

        {/* Clickable center signal peak hotspot */}
        {onClickSignal && (
          <g
            role="button"
            tabIndex={0}
            aria-label="Inspect detected signal peak"
            onClick={onClickSignal}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClickSignal();
              }
            }}
            className="cursor-pointer"
          >
            <circle
              cx="320"
              cy="64"
              r="22"
              fill="rgba(130, 157, 136, 0.08)"
              stroke="#829D88"
              strokeOpacity={inspected ? "0.95" : "0.55"}
              strokeDasharray={inspected ? "none" : "3 3"}
            />
            <circle cx="320" cy="64" r="4" fill="#829D88" />
          </g>
        )}
      </svg>

      {onClickSignal && (
        <div className="mt-2 flex items-center justify-between font-mono text-[10px] tracking-[0.14em]">
          <button
            type="button"
            onClick={onClickSignal}
            className="cursor-pointer border border-[var(--color-signal)]/50 bg-[var(--color-surface)]/70 px-2.5 py-1 text-[var(--color-text)] transition-colors hover:border-[var(--color-signal)]"
          >
            {inspected ? "SIGNAL TELEMETRY OPEN" : "CLICK DETECTED SIGNAL"}
          </button>
          <span className="text-[var(--color-text-subtle)]">
            SNR +24.8 dB · RX-04
          </span>
        </div>
      )}
    </div>
  );
}
