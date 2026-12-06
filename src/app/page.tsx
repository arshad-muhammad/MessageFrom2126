"use client";

import React, { useEffect, useState } from "react";
import { useExperience } from "@/components/interface/ExperienceProvider";
import { BootLoader } from "@/scenes/BootLoader";
import { DiscoveryPreludeScene } from "@/scenes/DiscoveryPreludeScene";
import { MessengerPortalScene } from "@/scenes/MessengerPortalScene";
import { MonitoringScrollScene } from "@/scenes/MonitoringScrollScene";
import { ObservatoryScrollScene } from "@/scenes/ObservatoryScrollScene";
import { SilkArchiveScene } from "@/scenes/SilkArchiveScene";
import { SpaceDiscoveryScene } from "@/scenes/SpaceDiscoveryScene";
import { YearRevealScene } from "@/scenes/YearRevealScene";

type PortalPhase = "sequence" | "envoy" | "prelude" | "discovery" | "archive";

export default function HomePage() {
  const { isBootComplete, completeBoot } = useExperience();
  const [portalPhase, setPortalPhase] = useState<PortalPhase>("sequence");
  const [visitorName, setVisitorName] = useState("Researcher");
  const [discoveryAtEnd, setDiscoveryAtEnd] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("phase");
    if (
      requested === "sequence" ||
      requested === "envoy" ||
      requested === "prelude" ||
      requested === "discovery" ||
      requested === "archive"
    ) {
      completeBoot();
      setPortalPhase(requested);
    }
  }, [completeBoot]);

  if (!isBootComplete) {
    return <BootLoader onComplete={completeBoot} />;
  }

  if (portalPhase === "envoy") {
    return (
      <MessengerPortalScene
        onOpenArchive={(name) => {
          setVisitorName(name || "Researcher");
          setDiscoveryAtEnd(false);
          setPortalPhase("prelude");
          window.scrollTo({ top: 0 });
        }}
        onReplay={() => {
          setPortalPhase("sequence");
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (portalPhase === "prelude") {
    return (
      <DiscoveryPreludeScene
        onContinue={() => {
          setDiscoveryAtEnd(false);
          setPortalPhase("discovery");
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (portalPhase === "discovery") {
    return (
      <SpaceDiscoveryScene
        autoAudio
        initialScrollRatio={discoveryAtEnd ? 0.86 : 0}
        onBack={() => {
          setDiscoveryAtEnd(false);
          setPortalPhase("envoy");
          window.scrollTo({ top: 0 });
        }}
        onOpenArchive={() => {
          setPortalPhase("archive");
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (portalPhase === "archive") {
    return (
      <SilkArchiveScene
        visitorName={visitorName}
        onBackToEnvoy={() => {
          setDiscoveryAtEnd(true);
          setPortalPhase("discovery");
        }}
        onReplaySequence={() => {
          setDiscoveryAtEnd(false);
          setPortalPhase("sequence");
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  return (
    <div className="bg-black">
      <YearRevealScene />
      <ObservatoryScrollScene />
      <MonitoringScrollScene
        onOpenArchive={() => {
          setPortalPhase("envoy");
          window.scrollTo({ top: 0 });
        }}
      />
    </div>
  );
}
