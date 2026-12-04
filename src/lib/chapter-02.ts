export interface OrbRevealBeat {
  id: string;
  line: string;
  narrationLabel: string;
  narrationText: string;
  durationSec: number;
}

export const CH02_ORB_VIDEO =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260511_230229_7c9bc431-46cf-489a-948d-e8144d8eb5d4.mp4";

export const CH02_META = {
  glowingBinary: "01010100 01001111 00100000 00110010 00110000 00110010 00110110",
  decodePrompt: "CLICK THE GLOWING BINARY TO DECODE",
  scrollPrompt: "SCROLL",
  nextHref: "/discoveries",
  nextLabel: "ENTER CHAPTER 03 →",
} as const;

export const CH02_ORB_BEATS: OrbRevealBeat[] = [
  {
    id: "orb-01",
    line: "TO THE PEOPLE WHO REMEMBER THE SKY.",
    narrationLabel: "Ch. 02 · 01 — First Words",
    narrationText:
      "Fragment A resolved out of Band-IV noise—revealing an opening salutation aimed directly at 2026.",
    durationSec: 9,
  },
  {
    id: "orb-02",
    line: "WE DID NOT LOSE THE ARCHIVE — WE HID IT.",
    narrationLabel: "Ch. 02 · 02 — Concealment",
    narrationText:
      "What future historians called catastrophic data loss was deliberate concealment.",
    durationSec: 9,
  },
  {
    id: "orb-03",
    line: "EVERY RECORD FROM 2026 WAS ALTERED.",
    narrationLabel: "Ch. 02 · 03 — Tampering",
    narrationText:
      "Someone inside the twenty-first-century archive rewrote its baseline before 2089.",
    durationSec: 9,
  },
  {
    id: "orb-04",
    line: "THE FULL MESSAGE IS WAITING.",
    narrationLabel: "Ch. 02 · 04 — Ready",
    narrationText:
      "The carrier header is clean. Proceed to Chapter 03 to hear the transmission in full.",
    durationSec: 8,
  },
];
