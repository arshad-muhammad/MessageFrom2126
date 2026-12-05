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
    line: "In the autumn of 2026, a radio array in deep shadow heard something impossible.",
    narrationLabel: "Prologue · 01 — The Silence",
    narrationText:
      "Receiver Four locked onto a single narrow-band pulse at 1420.405 MHz.",
    durationSec: 8,
    depthTone: "abyss",
  },
  {
    id: "beat-02",
    index: "02",
    stamp: "REC-00.2 // HEADER",
    line: "Its synchronization clock was dated one century ahead: 2126.",
    narrationLabel: "Prologue · 02 — The Origin",
    narrationText:
      "The transmission did not come from another star. It was aimed across time to 2026.",
    durationSec: 8,
    depthTone: "horizon",
  },
];

export interface ObservatoryBeat {
  id: string;
  index: string;
  stamp: string;
  heading: string;
  body: string;
  telemetry: string;
}

export interface FeaturedMessage {
  id: string;
  code: string;
  domain: "CIVILIZATION" | "TECHNOLOGY" | "ENVIRONMENT" | "SCIENCE";
  sender: string;
  receivedAt: string;
  sentFrom: string;
  title: string;
  excerpt: string;
  fullLines: string[];
  narrationText: string;
  durationSec: number;
}

export const OBSERVATORY_STORY_BEATS: ObservatoryBeat[] = [
  {
    id: "obs-01",
    index: "01 · 03:17 UTC",
    stamp: "ARRAY FOUR · ATACAMA NIGHT WATCH",
    heading: "Every dish pointed outward. The signal came from home.",
    body: "On October 14, 2026, Radio Array Four was sweeping empty hydrogen-line frequencies when a razor-thin carrier pierced the static floor. Triangulation inverted every expectation: it did not arrive from deep space.",
    telemetry: "AZ 214.8° · EL 18.2° · ORIGIN: TERRESTRIAL HORIZON",
  },
  {
    id: "obs-02",
    index: "02 · HEADER PARADOX",
    stamp: "PHASE-KEY · +100.00 YEARS",
    heading: "A timestamp dated one century ahead of the receiver.",
    body: "Embedded inside the modulation header sat an atomic epoch clock reading 2126.10.14. Not noise, and not an echo — a structured transmission aimed deliberately backward through a century.",
    telemetry: "DRIFT: +3,155,760,000s · SNR +24.8 dB · ZERO DECAY",
  },
  {
    id: "obs-03",
    index: "03 · PUBLIC PORTAL",
    stamp: "STATION NINE · OPEN ACCESS",
    heading: "Nobody knows why they reached back. So we opened the channel.",
    body: "Rather than sealing the logs, Station Nine built this public portal so anyone in 2026 can read the transmissions, inspect the scientific breakthroughs, and witness what the next century left behind.",
    telemetry: "CHANNEL: OPEN · 04 DOMAINS DECODED · 01 RETURN LINK",
  },
];

export const FLAGSHIP_TRANSMISSION: FeaturedMessage = {
  id: "msg-00",
  code: "MSG-001 · PRIORITY CARRIER",
  domain: "CIVILIZATION",
  sender: "ARCHIVIST NODE-07 · NEW GENEVA",
  receivedAt: "2026.10.14 · 03:17 UTC",
  sentFrom: "2126.10.14 · +100 YRS",
  title: "To the People of 2026",
  excerpt:
    "We are not sending you warnings from a ruin, nor promises from a paradise. We are sending the turning points you could not see from inside them.",
  fullLines: [
    "If this carrier resolves on your phosphor screens, then the narrow-band window held across a hundred years of noise.",
    "Do not look for our motive in catastrophe. We survived — though not in the ways your century predicted.",
    "We found your archives fragmented, your climate thresholds crossed, and your sharpest minds building tools faster than wisdom could name them.",
    "Yet between 2031 and 2068, three quiet decisions changed the trajectory of Earth. We are transmitting the records so you recognize the hinge while your hand is still on it.",
  ],
  narrationText:
    "To the people of 2026. If this carrier resolves on your screens, then the narrow-band window held across a hundred years. We are not sending warnings from a ruin. We are sending the hinge points you could not see from inside them.",
  durationSec: 15,
};

export const SECONDARY_MESSAGES: FeaturedMessage[] = [
  {
    id: "msg-01",
    code: "MSG-014 · TECHNOLOGY",
    domain: "TECHNOLOGY",
    sender: "HELION GRID COLLECTIVE",
    receivedAt: "2026.10.19 · 01:42 UTC",
    sentFrom: "2126.08.03",
    title: "Zero-Loss Photonic Lattices",
    excerpt:
      "Silicon ended in 2041. Computation moved into room-temperature light crystals consuming 0.3% of your data-center power.",
    fullLines: [
      "Your century feared intelligence would burn the oceans dry to think.",
      "In 2041, topological light-traps replaced copper interconnects entirely. Cities stopped building power plants for machines and began growing optical reefs.",
    ],
    narrationText:
      "Silicon ended in 2041. Computation moved into room-temperature light crystals consuming less than one percent of your century's energy.",
    durationSec: 10,
  },
  {
    id: "msg-02",
    code: "MSG-027 · ENVIRONMENT",
    domain: "ENVIRONMENT",
    sender: "OCEANIC THERMOCLINE STATION",
    receivedAt: "2026.10.22 · 04:09 UTC",
    sentFrom: "2126.09.18",
    title: "The Kelp-Carbon Reversal",
    excerpt:
      "By 2074, engineered deep-shelf kelp canopies locked 11 gigatons of carbon annually — turning dying coastlines into living shields.",
    fullLines: [
      "Geoengineering in the sky nearly fractured the monsoon belts in 2049.",
      "The sea healed us instead. Symbiotic cold-water kelp forests restored oxygen zones and rebuilt coastal fisheries within two generations.",
    ],
    narrationText:
      "By 2074, deep-shelf kelp forests locked eleven gigatons of carbon each year, turning silent coastlines back into living shields.",
    durationSec: 10,
  },
  {
    id: "msg-03",
    code: "MSG-042 · SCIENCE",
    domain: "SCIENCE",
    sender: "ORBITAL INTERFEROMETRY RING",
    receivedAt: "2026.11.02 · 02:51 UTC",
    sentFrom: "2126.10.11",
    title: "Vacuum Phase Entanglement",
    excerpt:
      "Time-reversed carrier modulation was never supposed to carry symbols. Yet the vacuum remembers every symmetry we broke.",
    fullLines: [
      "We do not send matter backward, nor alter our own past directly.",
      "This message rides a phase-conjugate ripple across quantum vacuum curvature — a whisper only an antenna tuned to 1420.405 MHz in October 2026 could catch.",
    ],
    narrationText:
      "We cannot send matter backward. This transmission rides a phase-conjugate ripple across vacuum curvature, tuned exclusively for your antenna in 2026.",
    durationSec: 11,
  },
];
