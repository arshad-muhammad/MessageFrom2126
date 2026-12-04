"use client";

import { CHAPTERS, PROJECT_META } from "./chapters";
import { setPreloadedFrames, setPreloadedMediaUrl } from "./media-cache";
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

async function fetchWithProgress(
  url: string,
  onChunk: (loaded: number, total: number) => void
): Promise<Uint8Array> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }

  const contentLengthHeader = response.headers.get("content-length");
  const total = contentLengthHeader ? Number(contentLengthHeader) : 0;

  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer());
    onChunk(buf.byteLength, buf.byteLength);
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onChunk(loaded, total || loaded);
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

function decodeImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") {
      resolve();
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().then(resolve).catch(resolve);
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = url;
  });
}

export async function runRealPreload(
  onProgress: (progress: PreloadProgress) => void
): Promise<PreloadResult> {
  const cuesByUrl: Record<string, SubtitleCue[]> = {};
  const verifiedAssets: string[] = [];

  const opening = CHAPTERS[0];
  const posterUrl = opening.media.poster;
  const videoUrl = opening.media.videoDesktop;
  const vttUrl = opening.audio.narration?.subtitlesVtt;

  let totalLoadedBytes = 0;
  let estimatedTotalBytes = 4096;

  const emit = (ratio: number, stageLabel: string, done = false) => {
    onProgress({
      ratio: Math.max(0, Math.min(1, ratio)),
      stageLabel,
      loadedBytes: totalLoadedBytes,
      totalBytes: Math.max(totalLoadedBytes, estimatedTotalBytes),
      done,
    });
  };

  emit(0.05, PROJECT_META.boot.stages.init);

  // 1. Preload boot transition glitch SFX early so it is ready well before 85%
  let glitchAudioBytes: ArrayBuffer | undefined;
  try {
    emit(0.1, PROJECT_META.boot.stages.init);
    const sfxBytes = await fetchWithProgress(
      PROJECT_META.boot.glitchSfx,
      (loaded) => {
        totalLoadedBytes += loaded;
      }
    );
    glitchAudioBytes = sfxBytes.buffer.slice(
      sfxBytes.byteOffset,
      sfxBytes.byteOffset + sfxBytes.byteLength
    ) as ArrayBuffer;
    verifiedAssets.push(`${PROJECT_META.boot.glitchSfx} (${sfxBytes.byteLength} B)`);
  } catch {
    // Non-fatal fallback
  }

  // 2. Wait for DOM & Fonts
  if (typeof document !== "undefined" && document.fonts) {
    emit(0.22, PROJECT_META.boot.stages.fonts);
    await document.fonts.ready.catch(() => undefined);
  }
  emit(0.36, PROJECT_META.boot.stages.fonts);

  // 3. Stream & decode Opening background video into GPU ImageBitmap frames for zero-lag scroll
  if (videoUrl) {
    try {
      emit(0.36, PROJECT_META.boot.stages.poster);
      const videoBytes = await fetchWithProgress(videoUrl, (loaded, total) => {
        const subRatio = total > 0 ? Math.min(1, loaded / total) : 0.65;
        estimatedTotalBytes = Math.max(estimatedTotalBytes, loaded + 4096);
        emit(0.36 + subRatio * 0.16, PROJECT_META.boot.stages.poster);
      });
      totalLoadedBytes += videoBytes.byteLength;
      const blob = new Blob([videoBytes.buffer as ArrayBuffer], {
        type: "video/mp4",
      });
      const blobUrl = URL.createObjectURL(blob);
      setPreloadedMediaUrl(videoUrl, blobUrl);
      verifiedAssets.push(`${videoUrl} (${videoBytes.byteLength} B)`);

      emit(0.54, PROJECT_META.boot.stages.frames);
      const frames = await extractVideoFrames(blobUrl, 72, (done, total) => {
        const frameRatio = total > 0 ? done / total : 1;
        emit(0.54 + frameRatio * 0.34, PROJECT_META.boot.stages.frames);
      });
      if (frames.length > 0) {
        setPreloadedFrames(videoUrl, frames);
        verifiedAssets.push(`${videoUrl} (${frames.length} frames decoded)`);
      }
    } catch {
      // Fallback to streaming URL if preload fails
    }
  }
  await decodeImage(posterUrl).catch(() => undefined);
  emit(0.9, PROJECT_META.boot.stages.frames);

  // 4. Stream & parse WebVTT subtitles
  if (vttUrl) {
    try {
      emit(0.92, PROJECT_META.boot.stages.subtitles);
      const vttBytes = await fetchWithProgress(vttUrl, (loaded) => {
        totalLoadedBytes += loaded;
      });
      const text = new TextDecoder().decode(vttBytes);
      cuesByUrl[vttUrl] = parseWebVtt(text);
      verifiedAssets.push(`${vttUrl} (${cuesByUrl[vttUrl].length} cues)`);
    } catch {
      // Non-fatal fallback
    }
  }
  emit(0.96, PROJECT_META.boot.stages.audio);

  // 5. Verify document readiness
  if (typeof document !== "undefined" && document.readyState !== "complete") {
    await new Promise<void>((resolve) => {
      window.addEventListener("load", () => resolve(), { once: true });
      window.setTimeout(resolve, 1500);
    });
  }

  emit(1, PROJECT_META.boot.stages.ready, true);
  return { cuesByUrl, glitchAudioBytes, verifiedAssets };
}
