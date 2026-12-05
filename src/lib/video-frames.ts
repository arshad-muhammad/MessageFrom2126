"use client";

export async function extractVideoFrames(
  videoUrl: string,
  frameCount: number,
  onFrame: (done: number, total: number) => void
): Promise<ImageBitmap[]> {
  if (
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return [];
  }

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  video.src = videoUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("Video metadata timeout")),
        10000
      );
      const onLoaded = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      const onError = () => {
        window.clearTimeout(timeout);
        reject(new Error("Video metadata error"));
      };
      video.addEventListener("loadeddata", onLoaded, { once: true });
      video.addEventListener("error", onError, { once: true });
      video.load();
    });
  } catch {
    video.removeAttribute("src");
    video.load();
    return [];
  }

  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  if (duration <= 0 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    video.removeAttribute("src");
    video.load();
    return [];
  }

  // 960px keeps decode fast & memory lean while staying sharp full-bleed
  const maxWidth = 960;
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const width = Math.max(2, Math.round(video.videoWidth * scale));
  const height = Math.max(2, Math.round(video.videoHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    return [];
  }

  const frames: ImageBitmap[] = [];
  const safeDuration = Math.max(0.05, duration - 0.04);

  for (let i = 0; i < frameCount; i += 1) {
    const targetTime =
      frameCount === 1 ? 0 : (i / (frameCount - 1)) * safeDuration;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const guard = window.setTimeout(done, 400);
      video.addEventListener(
        "seeked",
        () => {
          window.clearTimeout(guard);
          done();
        },
        { once: true }
      );
      video.currentTime = targetTime;
    });

    ctx.drawImage(video, 0, 0, width, height);
    try {
      const bitmap = await createImageBitmap(canvas);
      frames.push(bitmap);
    } catch {
      // Skip frame if bitmap allocation fails
    }

    onFrame(i + 1, frameCount);
  }

  video.pause();
  video.removeAttribute("src");
  video.load();
  return frames;
}
