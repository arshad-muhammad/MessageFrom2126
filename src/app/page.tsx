"use client";

import React from "react";
import { useExperience } from "@/components/interface/ExperienceProvider";
import { ArchiveRibbonScene } from "@/scenes/ArchiveRibbonScene";
import { BootLoader } from "@/scenes/BootLoader";
import { DiscoveryScene } from "@/scenes/DiscoveryScene";
import { OpeningScene } from "@/scenes/OpeningScene";

export default function HomePage() {
  const { isBootComplete, completeBoot } = useExperience();

  if (!isBootComplete) {
    return <BootLoader onComplete={completeBoot} />;
  }

  return (
    <>
      <OpeningScene />
      <ArchiveRibbonScene embedded />
      <DiscoveryScene embedded />
    </>
  );
}
