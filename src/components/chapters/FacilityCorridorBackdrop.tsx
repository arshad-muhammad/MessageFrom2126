"use client";

import React from "react";

export function FacilityCorridorBackdrop() {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="fac-depth" cx="50%" cy="48%" r="60%">
          <stop offset="0%" stopColor="#14191B" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#0B0E0F" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#080A0B" stopOpacity="1" />
        </radialGradient>
        <radialGradient id="crt-spill" cx="50%" cy="49%" r="22%">
          <stop offset="0%" stopColor="#829D88" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#080A0B" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#fac-depth)" />

      {/* Monumental sub-level facility architectural perspective ribs */}
      <g stroke="#D9DEDA" strokeOpacity="0.09" strokeWidth="1" fill="none">
        <rect x="120" y="60" width="1360" height="780" />
        <rect x="280" y="140" width="1040" height="620" />
        <rect x="440" y="220" width="720" height="460" />
        <rect x="570" y="290" width="460" height="320" />
        <rect x="665" y="340" width="270" height="220" />

        {/* Perspective corner lines */}
        <line x1="0" y1="0" x2="665" y2="340" />
        <line x1="1600" y1="0" x2="935" y2="340" />
        <line x1="0" y1="900" x2="665" y2="560" />
        <line x1="1600" y1="900" x2="935" y2="560" />
      </g>

      {/* Server monolith racks & distant status pinlights */}
      <g fill="#14191B" stroke="#D9DEDA" strokeOpacity="0.08">
        <rect x="310" y="190" width="90" height="480" />
        <rect x="470" y="245" width="75" height="380" />
        <rect x="1200" y="190" width="90" height="480" />
        <rect x="1055" y="245" width="75" height="380" />
      </g>

      <g fill="#829D88" fillOpacity="0.55">
        <circle cx="355" cy="240" r="2" />
        <circle cx="355" cy="260" r="2" />
        <circle cx="507" cy="295" r="2" />
        <circle cx="1245" cy="240" r="2" />
        <circle cx="1092" cy="295" r="2" />
      </g>

      {/* Ambient CRT phosphor light spill across the research table */}
      <rect width="1600" height="900" fill="url(#crt-spill)" />

      {/* Heavy steel research table in foreground */}
      <polygon
        points="220,900 430,575 1170,575 1380,900"
        fill="#0E1213"
        stroke="#D9DEDA"
        strokeOpacity="0.16"
        strokeWidth="1.2"
      />
      <line
        x1="430"
        y1="575"
        x2="1170"
        y2="575"
        stroke="#829D88"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />

      {/* Retro PC monitor chassis sitting on the center of the table */}
      <g>
        {/* Desk keyboard / diagnostic deck */}
        <polygon
          points="660,645 940,645 975,695 625,695"
          fill="#14191B"
          stroke="#D9DEDA"
          strokeOpacity="0.2"
        />
        {/* Monitor stand */}
        <rect
          x="740"
          y="550"
          width="120"
          height="32"
          fill="#101415"
          stroke="#D9DEDA"
          strokeOpacity="0.16"
        />
        {/* Outer monitor housing aligned around exact center (800, 450) */}
        <rect
          x="615"
          y="318"
          width="370"
          height="242"
          fill="#161C1E"
          stroke="#D9DEDA"
          strokeOpacity="0.32"
          strokeWidth="1.5"
        />
        <rect
          x="632"
          y="334"
          width="336"
          height="204"
          fill="#07090A"
          stroke="#829D88"
          strokeOpacity="0.4"
          strokeWidth="1.2"
        />
        {/* Tiny power LED on monitor bezel */}
        <rect x="945" y="546" width="10" height="4" fill="#829D88" />
      </g>
    </svg>
  );
}
