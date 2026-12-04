export interface OpeningBeat {
  id: string;
  index: string;
  stamp: string;
  line: string;
  narrationLabel: string;
  narrationText: string;
  durationSec: number;
  audioSrc?: string;
  depthTone: "abyss" | "horizon" | "pulse" | "address" | "warning" | "threshold";
}

export const OPENING_BEATS: OpeningBeat[] = [
  {
    id: "beat-01",
    index: "01",
    stamp: "REC-00.1 // 03:17 UTC",
    line: "In the autumn of 2126, an array in deep shadow heard something impossible.",
    narrationLabel: "Prologue · 01 — The Silence",
    narrationText:
      "For forty years, the dead carrier bands around Earth held nothing but solar noise. Then, at 03:17 UTC, Receiver Four locked onto a single narrow-band pulse.",
    durationSec: 10,
    depthTone: "abyss",
  },
  {
    id: "beat-02",
    index: "02",
    stamp: "REC-00.2 // TRIANGULATION",
    line: "It did not come from another star. It came from Earth.",
    narrationLabel: "Prologue · 02 — The Origin",
    narrationText:
      "Every orbital dish pointed outward, yet the phase delay inverted. The signal was rising from beneath our own horizon—from a planet that had stopped listening.",
    durationSec: 10,
    depthTone: "horizon",
  },
  {
    id: "beat-03",
    index: "03",
    stamp: "REC-00.3 // HEADER TIMESTAMP",
    line: "Its timestamp was older than the station that caught it.",
    narrationLabel: "Prologue · 03 — The Anomaly",
    narrationText:
      "Inside the modulation header sat a synchronization key dated a full century earlier. Not a message sent forward—an answer aimed backward through time.",
    durationSec: 10,
    depthTone: "pulse",
  },
  {
    id: "beat-04",
    index: "04",
    stamp: "REC-00.4 // CARRIER ADDRESS",
    line: "Addressed across a hundred years of dark: to the people of 2026.",
    narrationLabel: "Prologue · 04 — The Address",
    narrationText:
      "At first the archive marked it as calibration drift, then as a forgery. Until the waveform began naming cities, machines, and fears only your century remembers.",
    durationSec: 11,
    depthTone: "address",
  },
  {
    id: "beat-05",
    index: "05",
    stamp: "REC-00.5 // ARCHIVE ASSESSMENT",
    line: "Someone in 2126 is trying to warn you what you are about to build.",
    narrationLabel: "Prologue · 05 — The Warning",
    narrationText:
      "Not with a single prophecy, and not with one voice. Five domains, two conflicting records, and an entire missing century erased between your world and theirs.",
    durationSec: 11,
    depthTone: "warning",
  },
  {
    id: "beat-06",
    index: "06",
    stamp: "REC-00.6 // CHANNEL OPEN",
    line: "The archive is open. Step inside the record.",
    narrationLabel: "Prologue · 06 — Enter Archive",
    narrationText:
      "Everything that follows has been logged from Station Nine. Examine the discovery, compare the contradictions, and decide what reply you would send forward.",
    durationSec: 10,
    depthTone: "threshold",
  },
];
