import type { Metadata } from "next";
import {
  Cormorant_Garamond,
  IBM_Plex_Mono,
  Inter,
  Inter_Tight,
  PT_Serif,
  Space_Grotesk,
} from "next/font/google";
import React from "react";
import { AudioController } from "@/components/audio/AudioController";
import { SubtitleBar } from "@/components/audio/SubtitleBar";
import { ExperienceProvider } from "@/components/interface/ExperienceProvider";
import { GlobalSignalGlitch } from "@/components/interface/GlobalSignalGlitch";
import { ModeSwitch } from "@/components/interface/ModeSwitch";
import { SiteFooter } from "@/components/interface/SiteFooter";
import { TopBar } from "@/components/interface/TopBar";
import { ChapterRail } from "@/components/navigation/ChapterRail";
import "@/styles/globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter-tight",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

const crtSerif = PT_Serif({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-crt-serif",
  display: "swap",
});

const openingSerif = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-opening-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "A MESSAGE FROM 2126",
  description:
    "A speculative scientific archive documenting an anomalous transmission addressed from 2126 to 2026.",
    icons: {
    icon: "/favicon.ico",
    apple: "/apple-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} ${interTight.variable} ${ibmPlexMono.variable} ${crtSerif.variable} ${openingSerif.variable}`}
    >
      <body className="bg-[var(--color-void)] font-body text-[var(--color-text)] antialiased">
        <ExperienceProvider>
          <div className="archive-grain" aria-hidden="true" />
          <GlobalSignalGlitch />
          <TopBar />
          <ChapterRail />
          <main>{children}</main>
          <SiteFooter />
          <SubtitleBar />
          <AudioController />
          <ModeSwitch />
        </ExperienceProvider>
      </body>
    </html>
  );
}
