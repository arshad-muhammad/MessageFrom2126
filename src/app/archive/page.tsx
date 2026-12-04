import type { Metadata } from "next";
import React from "react";
import { ArchiveRibbonScene } from "@/scenes/ArchiveRibbonScene";

export const metadata: Metadata = {
  title: "A MESSAGE FROM 2126 — Archive",
  description:
    "Explore the 2126 Transmission Archive where live video records sweep through space before landing in an interactive grid.",
};

export default function ArchivePage() {
  return <ArchiveRibbonScene />;
}
