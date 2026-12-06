export type ChapterId =
  | "opening"
  | "ch-01"
  | "ch-02"
  | "ch-03"
  | "ch-04"
  | "ch-05"
  | "ch-06"
  | "ch-07";

export type ExperienceMode = "experience" | "explore";

export type AudioChannelId =
  | "narration"
  | "ambience"
  | "music"
  | "effects"
  | "transmission";

export interface ChapterAudioConfig {
  narration?: {
    src?: string;
    durationSec: number;
    subtitlesVtt: string;
    label: string;
  };
  ambience?: {
    src?: string;
    label: string;
    synthProfile: "void-hum" | "facility" | "static-floor" | "archive" | "orbital";
  };
  music?: {
    src?: string;
    label: string;
  };
  transmission?: {
    src?: string;
    label: string;
    subtitlesVtt?: string;
  };
}

export interface ChapterMediaConfig {
  poster: string;
  videoDesktop?: string;
  videoMobile?: string;
}

export interface ChapterConfig {
  id: ChapterId;
  index: string;
  code: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  yearTag: string;
  scrollBehavior: string;
  summary: string;
  anchorId: string;
  media: ChapterMediaConfig;
  audio: ChapterAudioConfig;
}

export const SCENE_MEDIA = {
  /**
   * Drop your generated Scene 3 video (dark 2026 monitoring room, CRT flickering
   * with green-blue waveform, distant researcher silhouettes) at:
   *   public/bg-vdos/scene-3-monitoring.mp4
   * Falls back cleanly to your existing facility video if not present yet.
   */
  monitoringRoomVideo: "/bg-vdos/scene-3-monitoring.mp4",
  monitoringRoomFallbackVideo: `/bg-vdos/${encodeURIComponent("Facility Wide Shot → Zoom Into Retro PC Screen.mp4")}`,
  /**
   * Drop your generated Scene 2 video (night radio telescope observatory dish
   * aimed at stars, light mist, quiet cold atmosphere) at:
   *   public/bg-vdos/scene-2-observatory.mp4
   * Falls back to atmospheric procedural starfield + dish radar if not present yet.
   */
  observatoryVideo: "/bg-vdos/scene-2-observatory.mp4",
} as const;

export const PROJECT_META = {
  mark: "STATION 09 · 2026 ↔ 2126",
  title: "A MESSAGE FROM 2126",
  classification: "PUBLIC SIGNAL PORTAL · STATION NINE OBSERVATORY (2026)",
  team: {
    name: "FlareX",
    id: "TEAM-26-0042",
    display: "FlareX (TEAM-26-0042)",
  },
  landingPrompt: "INITIALIZE LINK",
  landingSubtext:
    "Anomalous narrow-band carrier intercepted in 2026 with a 2126 synchronization header. Portal open for public inspection.",
  signalFrequency: "1420.405 MHz · BAND-IV",
  boot: {
    wordmark: "2126",
    headline: "Station Nine Deep-Array Terminal · Year 2026",
    subline: "Incoming Carrier Lock · Timestamp Origin: 2126 (+100 YRS)",
    footer:
      "Public Communication Portal (c) 2026 — A Message From 2126 · Station Nine · Verified Team: FlareX (TEAM-26-0042)",
    glitchSfx: "/sound%20effects/kave_msri-glitch-sfx-312910.mp3",
    stages: {
      init: "BOOTING STATION 09 CRT TERMINAL",
      fonts: "CALIBRATING PHOSPHOR MATRIX",
      poster: "LOCKING 1420.405 MHz CARRIER",
      frames: "SYNCING +100 YR PHASE OFFSET",
      subtitles: "DECODING HEADER TIMESTAMP",
      audio: "ARMING MONITORING DESK AUDIO",
      ready: "SIGNAL LOCKED · PULLING BACK",
    },
  },
} as const;

export const CHAPTERS: ChapterConfig[] = [
  {
    id: "opening",
    index: "00",
    code: "REC-00 // PROLOGUE",
    title: "The Signal",
    shortTitle: "Opening",
    subtitle: "EARTH → HUMANITY → SIGNAL",
    yearTag: "2126.10.14",
    scrollBehavior: "Scroll-controlled multi-shot opening sequence",
    summary:
      "Low-orbit horizon, urban stillness, and the first anomalous narrow-band carrier.",
    anchorId: "scene-opening",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
      videoDesktop: "/bg-vdos/motionsites-background-0acaacf2.mp4",
    },
    audio: {
      narration: {
        durationSec: 16,
        subtitlesVtt: "/placeholders/subtitles/opening.vtt",
        label: "Narrator — Prologue",
      },
      ambience: {
        label: "Low Orbit Static Floor",
        synthProfile: "void-hum",
      },
      music: {
        label: "Opening Score (Placeholder)",
      },
    },
  },
  {
    id: "ch-01",
    index: "01",
    code: "REC-01 // DISCOVERY",
    title: "The Discovery",
    shortTitle: "Discovery",
    subtitle: "DISCOVERY FACILITY",
    yearTag: "2126.10.14",
    scrollBehavior: "Pinned facility camera traversal",
    summary:
      "Inside the 2126 research facility where an impossible retrospective signal was logged.",
    anchorId: "scene-ch-01",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
      videoDesktop: `/bg-vdos/${encodeURIComponent("Facility Wide Shot → Zoom Into Retro PC Screen.mp4")}`,
    },
    audio: {
      narration: {
        durationSec: 20,
        subtitlesVtt: "/placeholders/subtitles/opening.vtt",
        label: "Narrator — Chapter 01",
      },
      ambience: {
        label: "Sub-Level Research Corridor",
        synthProfile: "facility",
      },
    },
  },
  {
    id: "ch-02",
    index: "02",
    code: "REC-02 // DECODING",
    title: "First Contact",
    shortTitle: "First Contact",
    subtitle: "SIGNAL RECONSTRUCTION",
    yearTag: "2126.10.19",
    scrollBehavior: "Interactive waveform & fragment decoding",
    summary:
      "Inspect raw carrier fragments and compare corrupted headers with recovered syntax.",
    anchorId: "scene-ch-02",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
    },
    audio: {
      ambience: {
        label: "Spectrum Analyzer Carrier",
        synthProfile: "static-floor",
      },
      transmission: {
        label: "Recovered Fragment Stream",
      },
    },
  },
  {
    id: "ch-03",
    index: "03",
    code: "REC-03 // TRANSMISSION",
    title: "The First Message",
    shortTitle: "First Message",
    subtitle: "TO THE PEOPLE OF 2026.",
    yearTag: "2126.11.02",
    scrollBehavior: "Natural reading scroll with paragraph reveals",
    summary:
      "An intimate, unhurried verbatim transcript recovered from the primary carrier.",
    anchorId: "scene-ch-03",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
    },
    audio: {
      transmission: {
        label: "Sender Voice Recording",
        subtitlesVtt: "/placeholders/subtitles/opening.vtt",
      },
    },
  },
  {
    id: "ch-04",
    index: "04",
    code: "REC-04 // INDEX",
    title: "A Glimpse of What's Coming",
    shortTitle: "Future Index",
    subtitle: "FIVE DESTINATIONS",
    yearTag: "2026–2126",
    scrollBehavior: "Non-linear spatial destination entry",
    summary:
      "Five enterable archive domains: Humanity, Intelligence, Beyond Earth, Our Planet, Civilization.",
    anchorId: "scene-ch-04",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
    },
    audio: {
      ambience: {
        label: "Domain Telemetry Floor",
        synthProfile: "archive",
      },
    },
  },
  {
    id: "ch-05",
    index: "05",
    code: "REC-05 // DISCREPANCY",
    title: "The Contradictions",
    shortTitle: "Contradictions",
    subtitle: "TWO ACCOUNTS",
    yearTag: "2064–2098",
    scrollBehavior: "Dual-record toggle & side-by-side timeline",
    summary:
      "Two surviving archival records diverge on what happened during the middle decades.",
    anchorId: "scene-ch-05",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
    },
    audio: {
      ambience: {
        label: "Dual-Channel Archive Hum",
        synthProfile: "archive",
      },
    },
  },
  {
    id: "ch-06",
    index: "06",
    code: "REC-06 // OMISSION",
    title: "The Missing Century",
    shortTitle: "Missing Century",
    subtitle: "CLASSIFIED ARCHIVE",
    yearTag: "2026–2126",
    scrollBehavior: "Forensic record inspection & missing-span map",
    summary:
      "Classified logs and structural gaps reveal the mystery belongs to the visitor's own century.",
    anchorId: "scene-ch-06",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
    },
    audio: {
      ambience: {
        label: "Vault Resonance",
        synthProfile: "facility",
      },
    },
  },
  {
    id: "ch-07",
    index: "07",
    code: "REC-07 // RESPONSE",
    title: "The Final Transmission",
    shortTitle: "Final Message",
    subtitle: "YOUR MESSAGE. THEIR FUTURE.",
    yearTag: "2026 → 2126",
    scrollBehavior: "Quiet emotional landing & message submission",
    summary:
      "A single open return channel to 2126. What would you send forward?",
    anchorId: "scene-ch-07",
    media: {
      poster: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528744/message-from-2126/posters/earth-orbit.svg",
    },
    audio: {
      ambience: {
        label: "Orbital Quiet",
        synthProfile: "orbital",
      },
    },
  },
];

export const NAV_LINKS = [
  { label: "ARCHIVE", href: "/archive" },
  { label: "CHAPTERS", href: "/discoveries" },
  { label: "ABOUT", href: "/about" },
] as const;

export function getChapterById(id: ChapterId): ChapterConfig {
  return CHAPTERS.find((chapter) => chapter.id === id) ?? CHAPTERS[0];
}
