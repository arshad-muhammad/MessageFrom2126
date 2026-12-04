import type { Metadata } from "next";
import React from "react";
import { DiscoveryScene } from "@/scenes/DiscoveryScene";

export const metadata: Metadata = {
  title: "Chapter 01 — The Discovery | A MESSAGE FROM 2126",
  description:
    "Inside Station Nine in 2126, an impossible carrier signal triggers an archive quarantine.",
};

export default function Chapter01Page() {
  return <DiscoveryScene />;
}
