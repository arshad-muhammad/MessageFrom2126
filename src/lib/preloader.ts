"use client";

import { getAudioManager } from "./audio-manager";
import { CHAPTERS, PROJECT_META, SCENE_MEDIA } from "./chapters";
import { getPreloadedFrames, setPreloadedFrames } from "./media-cache";
import { parseWebVtt, type SubtitleCue } from "./subtitles";
import { extractVideoFrames } from "./video-frames";

export interface PreloadProgress {
  ratio: number; // 0..1
  stageLabel: string;
  loadedBytes: number;
  totalBytes: number;
  done: boolean;
}

export interface PreloadResult {
  cuesByUrl: Record<string, SubtitleCue[]>;
  glitchAudioBytes?: ArrayBuffer;
  verifiedAssets: string[];
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url, { cache: "force-cache" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

let extractionPromise: Promise<void> | null = null;
const frameListeners = new Set<(url: string) => void>();

export function subscribeFramesReady(cb: (url: string) => void): () => void {
  frameListeners.add(cb);
  return () => frameListeners.delete(cb);
}

/**
 * Extracts Scene 2 then Scene 3 sequentially (one decoder at a time)
 * with 96 dense frames each so scrolling never stutters or fights for hardware decode.
 */
export function warmSceneVideoFramesInBackground(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (extractionPromise) return extractionPromise;

  extractionPromise = (async () => {
    const queue: { url: string; count: number }[] = [
      { url: SCENE_MEDIA.observatoryVideo, count: 96 },
      { url: SCENE_MEDIA.monitoringRoomVideo, count: 96 },
    ];

    for (const item of queue) {
      const existing = getPreloadedFrames(item.url);
      if (existing && existing.length > 0) {
        for (const cb of frameListeners) cb(item.url);
        continue;
      }

      const frames = await extractVideoFrames(item.url, item.count, () => {});
      if (frames.length > 0) {
        setPreloadedFrames(item.url, frames);
        for (const cb of frameListeners) cb(item.url);
      }
    }
  })();

  return extractionPromise;
}

export async function runRealPreload(
  onProgress: (progress: PreloadProgress) => void
): Promise<PreloadResult> {
  const cuesByUrl: Record<string, SubtitleCue[]> = {};
  const verifiedAssets: string[] = [];
  const vttUrl = CHAPTERS[0].audio.narration?.subtitlesVtt;

  let totalLoadedBytes = 0;

  const emit = (ratio: number, stageLabel: string, done = false) => {
    onProgress({
      ratio: Math.max(0, Math.min(1, ratio)),
      stageLabel,
      loadedBytes: totalLoadedBytes,
      totalBytes: Math.max(totalLoadedBytes, 64 * 1024),
      done,
    });
  };

  emit(0.12, PROJECT_META.boot.stages.init);

  // Start sequential background extraction immediately
  void warmSceneVideoFramesInBackground();

  // 1. Preload boot glitch SFX
  let glitchAudioBytes: ArrayBuffer | undefined;
  try {
    const sfxBytes = await fetchBytes(PROJECT_META.boot.glitchSfx);
    totalLoadedBytes += sfxBytes.byteLength;
    glitchAudioBytes = sfxBytes.buffer.slice(
      sfxBytes.byteOffset,
      sfxBytes.byteOffset + sfxBytes.byteLength
    ) as ArrayBuffer;
    getAudioManager().primeGlitchAudio(glitchAudioBytes);
    verifiedAssets.push(`${PROJECT_META.boot.glitchSfx} (${sfxBytes.byteLength} B)`);
  } catch {
    // Non-fatal fallback
  }

  emit(0.45, PROJECT_META.boot.stages.fonts);

  if (typeof document !== "undefined" && document.fonts) {
    await Promise.race([
      document.fonts.ready.catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, 650)),
    ]);
  }

  emit(0.72, PROJECT_META.boot.stages.poster);

  if (vttUrl) {
    try {
      const vttBytes = await fetchBytes(vttUrl);
      totalLoadedBytes += vttBytes.byteLength;
      const text = new TextDecoder().decode(vttBytes);
      cuesByUrl[vttUrl] = parseWebVtt(text);
      verifiedAssets.push(`${vttUrl} (${cuesByUrl[vttUrl].length} cues)`);
    } catch {
      // Non-fatal fallback
    }
  }

  emit(0.9, PROJECT_META.boot.stages.audio);

  if (typeof document !== "undefined" && document.readyState !== "complete") {
    await new Promise<void>((resolve) => {
      window.addEventListener("load", () => resolve(), { once: true });
      window.setTimeout(resolve, 400);
    });
  }

  emit(1, PROJECT_META.boot.stages.ready, true);
  return { cuesByUrl, glitchAudioBytes, verifiedAssets };
}
