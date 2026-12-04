"use client";

const blobUrlCache = new Map<string, string>();
const frameSequenceCache = new Map<string, ImageBitmap[]>();

export function setPreloadedMediaUrl(src: string, blobUrl: string): void {
  blobUrlCache.set(src, blobUrl);
}

export function getPreloadedMediaUrl(src: string): string {
  return blobUrlCache.get(src) ?? src;
}

export function setPreloadedFrames(src: string, frames: ImageBitmap[]): void {
  frameSequenceCache.set(src, frames);
}

export function getPreloadedFrames(src: string): ImageBitmap[] | null {
  return frameSequenceCache.get(src) ?? null;
}
