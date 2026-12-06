export interface EvidenceRecord {
  id: string;
  code: string;
  title: string;
  timestamp: string;
  classification: string;
  image: string;
  summary: string;
  telemetry: string;
}

export interface FacilityTimelineEntry {
  time: string;
  code: string;
  title: string;
  operator: string;
  detail: string;
  anomalous?: boolean;
}

export interface DiscoveryBeat {
  id: string;
  phase: "corridor" | "fpv-console" | "glitch-popup" | "signal-crack" | "blackout" | "new-message";
  label: string;
  narrationText: string;
  durationSec: number;
}

export const CH01_META = {
  code: "REC-01 // THE DISCOVERY",
  facilityName: "STATION NINE SUB-LEVEL RESEARCH FACILITY",
  year: "2126.10.14",
  terminalId: "RX-04 // RETRO ARCHIVE CONSOLE",
  videos: {
    corridorZoom: `/bg-vdos/${encodeURIComponent("Facility Wide Shot → Zoom Into Retro PC Screen.mp4")}`,
    crtFpv: `/bg-vdos/${encodeURIComponent("Inside the Retro PC Screen FPV Signal, Glitch & Blackout.mp4")}`,
  },
  detectedSignalTitle: "CARRIER LOCK: 1420.405 MHz",
  detectedSignalNote:
    "Click the pulsing carrier peak to inspect raw telemetry and quarantine records.",
  popup: {
    code: "ARCHIVE INTEGRITY CONFLICT // ERR-2026",
    headline: "IMPOSSIBLE TRANSMISSION HEADER",
    fields: [
      { k: "DETECTED BY", v: "DR. ARIS THORNE · WATCH IV" },
      { k: "FACILITY", v: "STATION NINE // DEEP VAULT B" },
      { k: "ORIGIN TIMESTAMP", v: "2026-10-14  [-100 YEARS]" },
      { k: "DISPOSITION", v: "QUARANTINED AS IMPOSSIBLE" },
    ],
  },
  newMessage: {
    badge: "NEW MESSAGE RECEIVED",
    from: "UNKNOWN CARRIER // 2126 → 2026",
    subject: "SIGNAL RECONSTRUCTION PENDING",
    body: "A second packet bypassed the quarantine buffer during the carrier collapse. The archive could not erase it.",
    nextHref: "/chapters/02",
    nextLabel: "CONTINUE TO CHAPTER 02 →",
  },
} as const;

export const CH01_NARRATION_BEATS: DiscoveryBeat[] = [
  {
    id: "ch01-beat-01",
    phase: "corridor",
    label: "Ch. 01 · 01 — Station Nine",
    narrationText:
      "October 14, 2126. Forty meters beneath the permafrost, Station Nine operated almost entirely automated—quiet, vast, and built to listen to dead sky.",
    durationSec: 11,
  },
  {
    id: "ch01-beat-02",
    phase: "fpv-console",
    label: "Ch. 01 · 02 — Receiver Four",
    narrationText:
      "At 03:17 UTC, night archivist Dr. Aris Thorne noticed an unauthorized flicker on a legacy CRT diagnostic terminal wired to Receiver Four.",
    durationSec: 11,
  },
  {
    id: "ch01-beat-03",
    phase: "glitch-popup",
    label: "Ch. 01 · 03 — Why It Was Impossible",
    narrationText:
      "The archive immediately quarantined the packet. Its phase triangulation pointed back to Earth, and its modulation clock carried a date one hundred years in the past.",
    durationSec: 12,
  },
  {
    id: "ch01-beat-04",
    phase: "signal-crack",
    label: "Ch. 01 · 04 — Carrier Collapse",
    narrationText:
      "When Thorne bypassed the filter to log the raw carrier, the waveform spiked across every harmonic band—and Receiver Four went dark.",
    durationSec: 10,
  },
  {
    id: "ch01-beat-05",
    phase: "new-message",
    label: "Ch. 01 · 05 — New Message Received",
    narrationText:
      "Two seconds after blackout, a fresh frame materialized on the buffer. Not a calibration error. A direct incoming message.",
    durationSec: 10,
  },
];

export const CH01_EVIDENCE_RECORDS: EvidenceRecord[] = [
  {
    id: "ev-01",
    code: "EV-01A",
    title: "Receiver 04 Sub-Level Dish Telemetry",
    timestamp: "2126.10.14 · 03:14:02 UTC",
    classification: "VERIFIED HARDWARE LOG",
    image: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528737/message-from-2126/evidence/ev-01.svg",
    summary:
      "Structural elevation and pointing log showing Dish 04 locked at +14.2° during automated quiet-sky sweep prior to the anomaly.",
    telemetry: "AZ 218.4° · EL +14.2° · AMBIENT 2.7K",
  },
  {
    id: "ev-02",
    code: "EV-01B",
    title: "Band-IV Spectrum Spike (1420.405 MHz)",
    timestamp: "2126.10.14 · 03:17:09 UTC",
    classification: "SIGNAL CAPTURE",
    image: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528739/message-from-2126/evidence/ev-02.svg",
    summary:
      "A 24.8 dB narrow-band carrier emerged inside the protected hydrogen line, modulated with structured pulse framing.",
    telemetry: "SNR +24.8 dB · BW 120 Hz · DRIFT 0.00",
  },
  {
    id: "ev-03",
    code: "EV-01C",
    title: "Terrestrial Return Triangulation",
    timestamp: "2126.10.14 · 03:18:44 UTC",
    classification: "ANOMALY REPORT",
    image: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528741/message-from-2126/evidence/ev-03.svg",
    summary:
      "Interferometry across three dishes showed zero interstellar parallax. The phase front originated inside Earth's own orbital shell.",
    telemetry: "PARALLAX 0.000 mas · ORIGIN: EARTH",
  },
  {
    id: "ev-04",
    code: "EV-01D",
    title: "Quarantined Packet Header 0x2026A4",
    timestamp: "2126.10.14 · 03:19:11 UTC",
    classification: "CLASSIFIED // IMPOSSIBLE",
    image: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528743/message-from-2126/evidence/ev-04.svg",
    summary:
      "Decoded header metadata dated the transmission to 2026—a full century before the facility existed—addressed backward and forward simultaneously.",
    telemetry: "EPOCH 2026-10-14 · FLAG: QUARANTINED",
  },
];

export const CH01_FACILITY_TIMELINE: FacilityTimelineEntry[] = [
  {
    time: "03:14 UTC",
    code: "LOG-01",
    title: "Quiet-Sky Sweep Commences",
    operator: "AUTOMATED WATCH",
    detail:
      "Station Nine transitions to passive Band-IV monitoring across sub-level Receivers 01–06.",
  },
  {
    time: "03:17 UTC",
    code: "LOG-02",
    title: "Anomalous Carrier Logged on RX-04",
    operator: "DR. ARIS THORNE",
    detail:
      "Legacy CRT diagnostic monitor registers an unscheduled narrow-band spike at 1420.405 MHz.",
    anomalous: true,
  },
  {
    time: "03:18 UTC",
    code: "LOG-03",
    title: "Archive Auto-Quarantine Triggered",
    operator: "ARCHIVE CORE v9",
    detail:
      "System rejects packet header due to -100 year timestamp discrepancy and terrestrial phase lock.",
    anomalous: true,
  },
  {
    time: "03:20 UTC",
    code: "LOG-04",
    title: "Filter Bypass & Carrier Collapse",
    operator: "DR. ARIS THORNE",
    detail:
      "Manual override exposes full waveform; harmonic surge overloads RX-04 and drops facility lighting.",
    anomalous: true,
  },
  {
    time: "03:21 UTC",
    code: "LOG-05",
    title: "Unlogged Frame Written to Buffer",
    operator: "UNKNOWN",
    detail:
      "Single incoming payload remains resident in cold memory after power restoration.",
    anomalous: true,
  },
];
