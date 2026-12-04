import type { Metadata } from "next";
import React from "react";
import { FirstContactScene } from "@/scenes/FirstContactScene";

export const metadata: Metadata = {
  title: "Chapter 02 — First Contact | A MESSAGE FROM 2126",
  description:
    "Isolate highlighted binary clusters from the Band-IV carrier stream to reconstruct the first recovered words.",
};

export default function Chapter02Page() {
  return <FirstContactScene />;
}
