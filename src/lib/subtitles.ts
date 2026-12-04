export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(",", ".");
  const parts = cleaned.split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;

  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] ?? 0;
}

export function parseWebVtt(vttText: string): SubtitleCue[] {
  const normalized = vttText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 0 || lines[0].startsWith("WEBVTT")) continue;

    const timingIdx = lines.findIndex((line) => line.includes("-->"));
    if (timingIdx === -1) continue;

    const [startRaw, endRaw] = lines[timingIdx].split("-->").map((s) => s.trim().split(" ")[0]);
    const text = lines.slice(timingIdx + 1).join(" ").trim();

    if (!text) continue;
    cues.push({
      startSec: parseTimestamp(startRaw),
      endSec: parseTimestamp(endRaw),
      text,
    });
  }

  return cues;
}

export async function loadWebVtt(url: string): Promise<SubtitleCue[]> {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const text = await res.text();
    return parseWebVtt(text);
  } catch {
    return [];
  }
}

export function getActiveCue(cues: SubtitleCue[], currentTimeSec: number): SubtitleCue | null {
  for (const cue of cues) {
    if (currentTimeSec >= cue.startSec && currentTimeSec <= cue.endSec) {
      return cue;
    }
  }
  return null;
}
