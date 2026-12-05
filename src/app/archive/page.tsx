import type { Metadata } from "next";
import React from "react";
import { SilkArchiveScene } from "@/scenes/SilkArchiveScene";

export const metadata: Metadata = {
  title: "A MESSAGE FROM 2126 — Silk Room Archive",
  description:
    "Interactive Station Nine 2126 Silk Room 3D corridor showcasing featured messages, future discoveries, and the story behind the transmission.",
};

export default function ArchivePage() {
  return <SilkArchiveScene />;
}
