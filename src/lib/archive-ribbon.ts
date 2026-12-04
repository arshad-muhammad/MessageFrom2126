export interface ArchiveRibbonItem {
  title: string;
  src: string;
  href: string;
}

const R2 = "https://pub-86dc5b5484314368ac5436a674b0d919.r2.dev/";

export const ARCHIVE_RIBBON_COPY = {
  brand: "2126 // ARCHIVE",
  headlineLine1: "ARCHIVE",
  headlineLine2: "OF 2126",
  ariaHeadline: "Archive of 2126",
  caption: "Anomalous transmissions recovered across a century of silence.",
  hint: "SCROLL TO INSPECT RECORDS  →",
  footerDescription:
    "Station Nine Deep-Space Archive. Classified records, decoded signals and divergent timelines.",
} as const;

export const ARCHIVE_RIBBON_WORKS: ArchiveRibbonItem[] = [
  {
    title: "01 // The Discovery",
    src: `${R2}designs/space-voyage-video.mp4`,
    href: "/chapters/01",
  },
  {
    title: "02 // First Contact",
    src: `${R2}aaaf/oraciteslArea.mp4`,
    href: "/chapters/02",
  },
  {
    title: "03 // The First Message",
    src: `${R2}designs/ink-reveal-hover.mp4`,
    href: "/discoveries",
  },
  {
    title: "04 // Future Index",
    src: `${R2}aaaf/living-portrait-hero.mp4`,
    href: "/discoveries",
  },
  {
    title: "05 // The Contradictions",
    src: `${R2}aaaf/medusa-jellyfish-hero.mp4`,
    href: "/investigation",
  },
  {
    title: "06 // The Missing Century",
    src: `${R2}designs/helion-dispatch-landing.mp4`,
    href: "/investigation",
  },
  {
    title: "00 // The Signal",
    src: `${R2}designs/roadster-3d-car-landing.mp4`,
    href: "/",
  },
  {
    title: "07 // Final Transmission",
    src: `${R2}designs/honey-bee-melli-landing.mp4`,
    href: "/message",
  },
];
