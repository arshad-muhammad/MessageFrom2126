"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { prefersReducedMotion } from "@/animations/scroll";
import "@/styles/messenger-portal.css";

const GLB_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261115_071021_742152ba-5554-4270-9dc5-286bcff36a1a.glb";

const TOTAL_DOTS = 66000;
const CANDIDATE_COUNT = 5 * TOTAL_DOTS;
const RING_SEGMENTS = 96;
const DUST_COUNT = 900;

interface Candidate {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

interface FinalDot extends Candidate {
  part: number;
  rand: number;
}

interface GlitchSlice {
  topPct: number;
  heightPx: number;
  shiftPx: number;
  tint: string;
}

function buildDotData(mesh: THREE.Mesh) {
  const geom = mesh.geometry.clone();
  mesh.updateWorldMatrix(true, false);
  geom.applyMatrix4(mesh.matrixWorld);
  if (!geom.getAttribute("normal")) {
    geom.computeVertexNormals();
  }

  const tempMesh = new THREE.Mesh(geom);
  const sampler = new MeshSurfaceSampler(tempMesh).build();
  const pos = new THREE.Vector3();
  const norm = new THREE.Vector3();

  const candidates: Candidate[] = new Array(CANDIDATE_COUNT);
  for (let i = 0; i < CANDIDATE_COUNT; i += 1) {
    sampler.sample(pos, norm);
    candidates[i] = {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      nx: norm.x,
      ny: norm.y,
      nz: norm.z,
    };
  }

  const heightMap = new Map<string, number>();
  const hKey = (ix: number, iy: number) => `${ix},${iy}`;
  for (let i = 0; i < CANDIDATE_COUNT; i += 1) {
    const c = candidates[i];
    if (c.nz < 0.2) continue;
    if (c.x < -0.32 || c.x > 0.32 || c.y < 0.2 || c.y > 0.45) continue;
    const ix = Math.floor(c.x / 0.01);
    const iy = Math.floor(c.y / 0.01);
    const k = hKey(ix, iy);
    const prev = heightMap.get(k);
    if (prev === undefined || c.z > prev) {
      heightMap.set(k, c.z);
    }
  }

  const faceHeightAt = (x: number, y: number): number => {
    const ix = Math.floor(x / 0.01);
    const iy = Math.floor(y / 0.01);
    let best = -Infinity;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const v = heightMap.get(hKey(ix + dx, iy + dy));
        if (v !== undefined && v > best) best = v;
      }
    }
    return best;
  };

  const W = 0.215;
  const clearance = 0.028;
  const topEdge = (x: number) => 0.378 - 0.022 * Math.pow(x / W, 2);
  const lowerEdge = (x: number) =>
    0.282 +
    0.032 * Math.exp(-Math.pow(x / 0.034, 2)) +
    0.026 * Math.pow(x / W, 4);

  let noseCenterMax = -Infinity;
  for (let sx = -0.06; sx <= 0.06; sx += 0.01) {
    for (let sy = 0.3; sy <= 0.36; sy += 0.01) {
      const h = faceHeightAt(sx, sy);
      if (h > noseCenterMax) noseCenterMax = h;
    }
  }
  const front = (Number.isFinite(noseCenterMax) ? noseCenterMax : 0.25) + clearance;

  let wrap = Infinity;
  for (let sx = -W; sx <= W + 1e-6; sx += 0.01) {
    if (Math.abs(sx) < 0.05) continue;
    let need = -Infinity;
    const lo = lowerEdge(sx);
    const hi = topEdge(sx);
    for (let sy = lo; sy <= hi; sy += 0.01) {
      const h = faceHeightAt(sx, sy);
      if (h > need) need = h;
    }
    if (Number.isFinite(need)) {
      const candidateWrap = (front - need - 0.7 * clearance) / (sx * sx);
      if (candidateWrap < wrap) wrap = candidateWrap;
    }
  }
  if (!Number.isFinite(wrap) || wrap <= 0) wrap = 2.4;

  const visorNormal = (x: number) => {
    const len = Math.hypot(2 * wrap * x, 1);
    return { nx: (2 * wrap * x) / len, ny: 0, nz: 1 / len };
  };

  const visorDots: FinalDot[] = [];
  const pushVisor = (
    x: number,
    y: number,
    z: number,
    part: number,
    jitter = 0.0012
  ) => {
    const n = visorNormal(x);
    visorDots.push({
      x: x + (Math.random() - 0.5) * jitter,
      y: y + (Math.random() - 0.5) * jitter,
      z: z + (Math.random() - 0.5) * jitter,
      nx: n.nx,
      ny: n.ny,
      nz: n.nz,
      part,
      rand: Math.random(),
    });
  };

  for (let i = 0; i < 950; i += 1) {
    const x = (Math.random() * 2 - 1) * W;
    const y = topEdge(x) - Math.pow(Math.random(), 2.2) * 0.016;
    const z = front - wrap * x * x + 0.004;
    pushVisor(x, y, z, 3);
  }
  for (let i = 0; i < 380; i += 1) {
    const x = (Math.random() * 2 - 1) * W;
    const y = lowerEdge(x);
    const z = front - wrap * x * x + 0.002;
    pushVisor(x, y, z, 3);
  }
  for (const side of [-1, 1]) {
    const x = side * W;
    const lo = lowerEdge(x);
    const hi = topEdge(x);
    for (let i = 0; i < 70; i += 1) {
      const y = lo + Math.random() * (hi - lo);
      const z = front - wrap * x * x + 0.002;
      pushVisor(x, y, z, 3);
    }
  }
  for (let i = 0; i < 1500; i += 1) {
    const x = (Math.random() * 2 - 1) * W;
    const lo = lowerEdge(x);
    const hi = topEdge(x);
    const y = lo + Math.random() * (hi - lo);
    const z = front - wrap * x * x;
    pushVisor(x, y, z, 4, 0.0018);
  }
  for (const side of [-1, 1]) {
    const startX = side * W;
    const startY = topEdge(startX) - 0.008;
    const startZ = front - wrap * startX * startX;
    for (let i = 0; i < 70; i += 1) {
      const t = Math.random();
      const x = startX + side * 0.03 * t;
      const y = startY;
      const z = startZ - 0.15 * t;
      pushVisor(x, y, z, 3);
    }
  }

  const leafCandidates: Candidate[] = [];
  const bustCandidates: Candidate[] = [];
  for (let i = 0; i < CANDIDATE_COUNT; i += 1) {
    const c = candidates[i];
    const isLeaf =
      c.x > 0.13 &&
      c.y > 0.6 &&
      (c.x - 0.02) * (c.x - 0.02) + (c.z + 0.06) * (c.z + 0.06) > 0.035;
    if (isLeaf) {
      leafCandidates.push(c);
    } else {
      bustCandidates.push(c);
    }
  }

  const keptLeafCount = Math.floor(leafCandidates.length * 0.6);
  const bustNeeded = Math.max(0, TOTAL_DOTS - visorDots.length - keptLeafCount);

  const VOXEL = 0.022;
  const voxelBuckets = new Map<string, Candidate[]>();
  for (let i = 0; i < bustCandidates.length; i += 1) {
    const c = bustCandidates[i];
    const vx = Math.floor(c.x / VOXEL);
    const vy = Math.floor(c.y / VOXEL);
    const vz = Math.floor(c.z / VOXEL);
    const k = `${vx},${vy},${vz}`;
    let bucket = voxelBuckets.get(k);
    if (!bucket) {
      bucket = [];
      voxelBuckets.set(k, bucket);
    }
    bucket.push(c);
  }

  const targetPool = Math.ceil(1.8 * bustNeeded);
  const counts = Array.from(voxelBuckets.values(), (b) => b.length);
  let cap = 1;
  let lo = 1;
  let hi = Math.max(1, ...counts);
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    let sum = 0;
    for (let i = 0; i < counts.length; i += 1) {
      sum += counts[i] < mid ? counts[i] : mid;
    }
    if (sum >= targetPool) {
      cap = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  const pool: Candidate[] = [];
  for (const bucket of voxelBuckets.values()) {
    const take = Math.min(cap, bucket.length);
    for (let i = 0; i < take; i += 1) {
      pool.push(bucket[i]);
    }
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const finalDots: FinalDot[] = [];
  for (let i = 0; i < visorDots.length; i += 1) {
    finalDots.push(visorDots[i]);
  }
  for (let i = 0; i < keptLeafCount; i += 1) {
    const c = leafCandidates[i];
    finalDots.push({ ...c, part: 2, rand: Math.random() });
  }
  for (let i = 0; i < bustNeeded && i < pool.length; i += 1) {
    const c = pool[i];
    finalDots.push({ ...c, part: 1, rand: Math.random() });
  }

  const R = 0.03;
  const halfCount = Math.floor(CANDIDATE_COUNT * 0.5);
  const hashGrid = new Map<string, number[]>();
  for (let i = 0; i < halfCount; i += 1) {
    const c = candidates[i];
    const gx = Math.floor(c.x / R);
    const gy = Math.floor(c.y / R);
    const gz = Math.floor(c.z / R);
    const k = `${gx},${gy},${gz}`;
    let arr = hashGrid.get(k);
    if (!arr) {
      arr = [];
      hashGrid.set(k, arr);
    }
    arr.push(i);
  }

  const nDots = finalDots.length;
  const rawRidge = new Float32Array(nDots);
  const absRidge = new Float32Array(nDots);
  const rawCount = new Float32Array(nDots);
  const R2 = R * R;

  for (let i = 0; i < nDots; i += 1) {
    const d = finalDots[i];
    const gx = Math.floor(d.x / R);
    const gy = Math.floor(d.y / R);
    const gz = Math.floor(d.z / R);
    let sumDx = 0;
    let sumDy = 0;
    let sumDz = 0;
    let nCount = 0;

    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const cell = hashGrid.get(`${gx + dx},${gy + dy},${gz + dz}`);
          if (!cell) continue;
          for (let k = 0; k < cell.length; k += 1) {
            const c = candidates[cell[k]];
            const ox = c.x - d.x;
            const oy = c.y - d.y;
            const oz = c.z - d.z;
            if (ox * ox + oy * oy + oz * oz <= R2) {
              sumDx += ox;
              sumDy += oy;
              sumDz += oz;
              nCount += 1;
            }
          }
        }
      }
    }

    rawCount[i] = nCount;
    if (nCount > 0) {
      const avgX = sumDx / nCount;
      const avgY = sumDy / nCount;
      const avgZ = sumDz / nCount;
      const rVal = -(avgX * d.nx + avgY * d.ny + avgZ * d.nz) / R;
      rawRidge[i] = rVal;
      absRidge[i] = Math.abs(rVal);
    }
  }

  const sortedAbsRidge = Float32Array.from(absRidge).sort();
  const ridgeP90 = Math.max(
    1e-4,
    sortedAbsRidge[Math.min(nDots - 1, Math.floor(nDots * 0.9))]
  );
  const sortedCounts = Float32Array.from(rawCount).sort();
  const medianCount = Math.max(1, sortedCounts[Math.floor(nDots * 0.5)]);
  const countRef = 0.55 * medianCount;

  const positions = new Float32Array(nDots * 3);
  const normals = new Float32Array(nDots * 3);
  const rands = new Float32Array(nDots);
  const parts = new Float32Array(nDots);
  const shades = new Float32Array(nDots * 2);

  let minNonBustX = Infinity;
  let maxNonBustX = -Infinity;

  for (let i = 0; i < nDots; i += 1) {
    const d = finalDots[i];
    const wx = d.x * 2.8;
    const wy = d.y * 2.8 - 0.68;
    const wz = d.z * 2.8;

    positions[i * 3] = wx;
    positions[i * 3 + 1] = wy;
    positions[i * 3 + 2] = wz;

    normals[i * 3] = d.nx;
    normals[i * 3 + 1] = d.ny;
    normals[i * 3 + 2] = d.nz;

    rands[i] = d.rand;
    parts[i] = d.part;

    if (d.part >= 2) {
      if (wx < minNonBustX) minNonBustX = wx;
      if (wx > maxNonBustX) maxNonBustX = wx;
    }

    const ridge = Math.max(-1, Math.min(1, rawRidge[i] / ridgeP90));
    const thin = Math.max(0, Math.min(1, 1 - rawCount[i] / countRef));
    shades[i * 2] = ridge;
    shades[i * 2 + 1] = thin;
  }

  geom.dispose();

  return {
    count: nDots,
    positions,
    normals,
    rands,
    parts,
    shades,
    minNonBustX: Number.isFinite(minNonBustX) ? minNonBustX : -0.6,
    maxNonBustX: Number.isFinite(maxNonBustX) ? maxNonBustX : 0.6,
  };
}

function pickClearFemaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;

  const priorityPatterns = [
    /microsoft\s+(aria|jenny|sonia|libby).*natural/i,
    /google\s+uk\s+english\s+female/i,
    /google\s+us\s+english/i,
    /(samantha|victoria|ava|allison|karen|serena|moira)/i,
    /microsoft\s+zira/i,
    /(female|woman|aria|jenny|sonia|libby|natasha)/i,
  ];

  const enVoices = voices.filter((v) => /^en/i.test(v.lang));
  const pool = enVoices.length > 0 ? enVoices : voices;

  for (const rx of priorityPatterns) {
    const match = pool.find((v) => rx.test(v.name));
    if (match) return match;
  }

  return pool[0] ?? null;
}

/** Synthesizes a short, realistic analog radio static hiss burst (non-jarring). */
function playAnalogStaticBurst(audioCtxRef: React.MutableRefObject<AudioContext | null>) {
  if (typeof window === "undefined") return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new Ctx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const duration = 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * 0.25 * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1850;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.value = 0.14;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // Ignore audio context errors
  }
}

interface MessengerPortalSceneProps {
  onOpenArchive: (visitorName: string) => void;
  onReplay?: () => void;
}

export function MessengerPortalScene({
  onOpenArchive,
  onReplay,
}: MessengerPortalSceneProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [phase, setPhase] = useState<"loading" | "ready" | "scattering">("loading");
  const [progress, setProgress] = useState(0);
  const [loadError, setLoadError] = useState(false);

  const [nameInput, setNameInput] = useState("");
  const [visitorName, setVisitorName] = useState<string | null>(null);
  const [showAskInput, setShowAskInput] = useState(false);

  const [voiceMuted, setVoiceMuted] = useState(false);
  const [captionText, setCaptionText] = useState(
    "Before we begin... what is your name?"
  );

  // Realistic multi-slice signal glitch state (both DOM + WebGL shader uniform)
  const [glitchSlices, setGlitchSlices] = useState<GlitchSlice[]>([]);
  const [glitchActive, setGlitchActive] = useState(false);
  const glitchUniformRef = useRef(0);
  const scatterStartMsRef = useRef<number | null>(null);

  const askedOnceRef = useRef(false);
  const speechSessionRef = useRef(0);

  const greetingLines = useMemo(() => {
    const clean = (visitorName || "friend").trim();
    return [
      `Hello, ${clean}. Thank you for answering.`,
      "I am speaking to you from the year 2126. Just moments ago, your array at Station Nine caught our narrow-band carrier across a hundred years of silence.",
      "We did not reach back out of fear, nor from a broken world. Between your decade and ours, humanity unlocked photonic computing, clean fusion, and living ocean restoration.",
      "We sent these records back so you can recognize the turning points while your hands are still on them. Open the archive below to read our messages and future discoveries.",
    ];
  }, [visitorName]);

  const triggerRealGlitch = useCallback((withStatic = true) => {
    if (prefersReducedMotion()) return;

    if (withStatic && !voiceMuted) {
      playAnalogStaticBurst(audioCtxRef);
    }

    const tints = [
      "rgba(127, 168, 163, 0.28)",
      "rgba(240, 229, 200, 0.22)",
      "rgba(239, 68, 68, 0.18)",
      "rgba(255, 255, 255, 0.22)",
    ];
    const generateSlices = (): GlitchSlice[] =>
      Array.from({ length: 6 }, () => ({
        topPct: Math.random() * 94,
        heightPx: 1 + Math.floor(Math.random() * 6),
        shiftPx: (Math.random() - 0.5) * 42,
        tint: tints[Math.floor(Math.random() * tints.length)],
      }));

    setGlitchActive(true);
    setGlitchSlices(generateSlices());
    glitchUniformRef.current = 1;

    const midTimer = window.setTimeout(() => {
      setGlitchSlices(generateSlices());
      glitchUniformRef.current = 0.65;
    }, 95);

    const endTimer = window.setTimeout(() => {
      setGlitchActive(false);
      setGlitchSlices([]);
      glitchUniformRef.current = 0;
    }, 260);

    return () => {
      window.clearTimeout(midTimer);
      window.clearTimeout(endTimer);
    };
  }, [voiceMuted]);

  const speakSingleLine = useCallback(
    (text: string, onDone?: () => void) => {
      setCaptionText(text);
      if (
        voiceMuted ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        return;
      }

      const synth = window.speechSynthesis;
      const u = new SpeechSynthesisUtterance(text);
      const voice = pickClearFemaleVoice();
      if (voice) u.voice = voice;
      u.lang = voice?.lang || "en-US";
      u.rate = 0.93;
      u.pitch = 1.05;
      u.volume = 1;
      if (onDone) {
        u.onend = onDone;
        u.onerror = () => window.setTimeout(onDone, 2800);
      }
      synth.speak(u);
    },
    [voiceMuted]
  );

  // When 66,000 dots finish assembling: woman asks "Before we begin... what is your name?" & bottom input appears
  useEffect(() => {
    if (phase !== "ready" || askedOnceRef.current) return;
    askedOnceRef.current = true;

    const timer = window.setTimeout(() => {
      setShowAskInput(true);
      const askText = "Before we begin... what is your name?";

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const synth = window.speechSynthesis;
        synth.cancel();
        const runAsk = () => speakSingleLine(askText);
        if (synth.getVoices().length === 0) {
          let fired = false;
          const once = () => {
            if (fired) return;
            fired = true;
            runAsk();
          };
          synth.addEventListener("voiceschanged", once, { once: true });
          window.setTimeout(once, 250);
        } else {
          runAsk();
        }
      }
    }, 550);

    return () => window.clearTimeout(timer);
  }, [phase, speakSingleLine]);

  const speakFullExplanation = useCallback(
    (lines: string[]) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const sessionId = ++speechSessionRef.current;

      const step = (idx: number) => {
        if (sessionId !== speechSessionRef.current || idx >= lines.length) return;
        setCaptionText(lines[idx]);

        if (idx > 0) {
          triggerRealGlitch(true);
        }

        if (voiceMuted) return;

        const u = new SpeechSynthesisUtterance(lines[idx]);
        const voice = pickClearFemaleVoice();
        if (voice) u.voice = voice;
        u.lang = voice?.lang || "en-US";
        u.rate = 0.94;
        u.pitch = 1.05;
        u.volume = 1;

        u.onend = () => {
          if (sessionId !== speechSessionRef.current) return;
          window.setTimeout(() => step(idx + 1), 280);
        };
        u.onerror = () => {
          if (sessionId !== speechSessionRef.current) return;
          window.setTimeout(() => step(idx + 1), 4000);
        };

        synth.speak(u);
      };

      step(0);
    },
    [triggerRealGlitch, voiceMuted]
  );

  // Subtle organic signal glitches periodically while connected
  useEffect(() => {
    if (phase !== "ready" || prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      if (Math.random() < 0.65) {
        triggerRealGlitch(true);
      }
    }, 4500);
    return () => window.clearInterval(id);
  }, [phase, triggerRealGlitch]);

  useEffect(() => {
    return () => {
      speechSessionRef.current += 1;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Build 66,000-dot WebGL portrait immediately on mount
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    let alive = true;
    let rafId = 0;
    const reduced = prefersReducedMotion();

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 1);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const targetVec = new THREE.Vector3(0, -0.15, 0);

    const uRingCenter = new THREE.Vector3(0, -0.15, 0);
    const uRingRadius = { value: 0.4 };

    const updateSize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const aspect = w / Math.max(1, h);
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      const tan15 = Math.tan((15 * Math.PI) / 180);
      const dist = Math.max(2.35 / tan15, 1.7 / (tan15 * aspect));
      camera.position.set(0, -0.15, dist);
      camera.lookAt(targetVec);
      camera.updateProjectionMatrix();

      const worldPerPx = (2 * dist * tan15) / Math.max(1, h);
      uRingRadius.value = 92 * worldPerPx;
    };
    updateSize();
    window.addEventListener("resize", updateSize);

    const lightUniforms = {
      uPos: { value: new THREE.Vector3(-1.4, 1.2, 1.6) },
      uSize: { value: 240 * dpr },
      uOn: { value: reduced ? 1 : 0 },
    };
    const lightGeom = new THREE.BufferGeometry();
    lightGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3)
    );
    const lightMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: lightUniforms,
      vertexShader: `
        uniform vec3 uPos;
        uniform float uSize;
        void main() {
          vec4 mv = modelViewMatrix * vec4(uPos, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize / max(0.1, -mv.z);
        }
      `,
      fragmentShader: `
        uniform float uOn;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float core = smoothstep(0.14, 0.08, r);
          float glow = exp(-4.0 * r) * 0.45 + exp(-12.0 * r) * 0.7;
          float alpha = (core + glow) * uOn;
          gl_FragColor = vec4(vec3(1.0) * alpha, alpha);
        }
      `,
    });
    const lightPoints = new THREE.Points(lightGeom, lightMat);
    lightPoints.frustumCulled = false;
    scene.add(lightPoints);

    const dustPos = new Float32Array(DUST_COUNT * 3);
    const dustRand = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i += 1) {
      dustPos[i * 3] = (Math.random() - 0.5) * 18;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
      dustPos[i * 3 + 2] = -6 + Math.random() * 8;
      dustRand[i] = Math.random();
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    dustGeom.setAttribute("aRand", new THREE.BufferAttribute(dustRand, 1));
    const dustUniforms = {
      uTime: { value: 0 },
      uSize: { value: 22 * dpr },
      uOn: { value: reduced ? 1 : 0 },
      uInk: { value: new THREE.Color("#c9d4b8") },
    };
    const dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: dustUniforms,
      vertexShader: `
        attribute float aRand;
        uniform float uTime;
        uniform float uSize;
        varying float vRand;
        void main() {
          vRand = aRand;
          vec3 p = position;
          float speed = 0.03 + aRand * 0.05;
          p.y = mod(p.y + 6.0 + uTime * speed, 12.0) - 6.0;
          p.x += sin(uTime * 0.2 + aRand * 40.0) * 0.15;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * (0.5 + aRand) / max(0.1, -mv.z);
        }
      `,
      fragmentShader: `
        uniform float uOn;
        uniform vec3 uInk;
        varying float vRand;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          float a = exp(-16.0 * r * r);
          float b = (0.1 + vRand * 0.18) * uOn;
          gl_FragColor = vec4(uInk * b * a, b * a);
        }
      `,
    });
    const dustPoints = new THREE.Points(dustGeom, dustMat);
    dustPoints.frustumCulled = false;
    scene.add(dustPoints);

    let bustPoints: THREE.Points | null = null;
    let bustUniforms: {
      uTime: { value: number };
      uAssemble: { value: number };
      uScatter: { value: number };
      uSize: { value: number };
      uGlint: { value: number };
      uShine: { value: number };
      uGlitch: { value: number };
      uHead: { value: THREE.Vector2 };
      uLight: { value: THREE.Vector3 };
      uRingCenter: { value: THREE.Vector3 };
      uRingRadius: { value: number };
      uInk: { value: THREE.Color };
      uBlue: { value: THREE.Color };
      uCream: { value: THREE.Color };
    } | null = null;

    let minNonBustX = -0.6;
    let maxNonBustX = 0.6;
    let readyTriggered = false;

    const headCur = new THREE.Vector2(0, 0);
    const headTarget = new THREE.Vector2(0, 0);
    const lightCur = new THREE.Vector3(-1.4, 1.2, 1.6);
    const lightTarget = new THREE.Vector3(-1.4, 1.2, 1.6);

    let hasPointer = false;
    let lastTouchTime = -999;

    const ndc = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const lightPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.6);
    const planeHit = new THREE.Vector3();

    const updatePointer = (clientX: number, clientY: number, isTouch: boolean) => {
      ndc.x = (clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(lightPlane, planeHit)) {
        lightTarget.copy(planeHit);
        headTarget.set(0.5 * planeHit.x, 0.18 * planeHit.y);
      }
      hasPointer = true;
      if (isTouch) lastTouchTime = performance.now() * 0.001;
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY, e.pointerType === "touch");
    };
    const onPointerDown = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY, e.pointerType === "touch");
    };
    const onPointerLeave = () => {
      hasPointer = false;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("mouseleave", onPointerLeave);

    let startMs = 0;
    let lastMs = 0;

    const animate = (nowMs: number) => {
      if (!alive) return;
      if (!startMs) {
        startMs = nowMs;
        lastMs = nowMs;
      }

      const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      const t = reduced ? 0 : (nowMs - startMs) / 1000;

      if (bustUniforms) {
        const assemble = reduced ? 1 : Math.min(1, t / 2.6);
        bustUniforms.uAssemble.value = assemble;
        bustUniforms.uTime.value = t;
        bustUniforms.uRingRadius.value = uRingRadius.value;
        bustUniforms.uGlitch.value = glitchUniformRef.current;

        let scatterVal = 0;
        if (scatterStartMsRef.current !== null) {
          const elapsed = (nowMs - scatterStartMsRef.current) / 950;
          scatterVal = Math.min(1, Math.max(0, elapsed));
        }
        bustUniforms.uScatter.value = scatterVal;

        if (!readyTriggered && assemble > 0.55) {
          readyTriggered = true;
          setPhase("ready");
        }

        const lightGoal = Math.min(1, 1.6 * assemble) * (1 - scatterVal);
        lightUniforms.uOn.value +=
          (lightGoal - lightUniforms.uOn.value) * (1 - Math.exp(-dt * 4));
        dustUniforms.uOn.value +=
          ((1 - scatterVal) - dustUniforms.uOn.value) * (1 - Math.exp(-dt * 2));
        dustUniforms.uTime.value = t;

        if (!reduced && t >= 2.34 && t <= 4.54) {
          const s = (t - 2.34) / 2.2;
          bustUniforms.uShine.value = 2.8 - (1 - (1 - s) * (1 - s)) * 7.4;
        } else {
          bustUniforms.uShine.value = 99;
        }

        if (!reduced && t >= 4.6) {
          const cycle = (t - 4.6) % 4.2;
          if (cycle <= 0.9) {
            const gFrac = cycle / 0.9;
            bustUniforms.uGlint.value =
              minNonBustX - 0.15 + gFrac * (maxNonBustX - minNonBustX + 0.3);
          } else {
            bustUniforms.uGlint.value = -9;
          }
        } else {
          bustUniforms.uGlint.value = -9;
        }

        const nowSec = nowMs * 0.001;
        const touchStale = lastTouchTime > 0 && nowSec - lastTouchTime > 1.5;
        if (!hasPointer || touchStale) {
          lightTarget.set(
            1.9 * Math.sin(0.45 * t),
            0.5 + 0.8 * Math.cos(0.33 * t),
            2.6
          );
          headTarget.set(
            0.35 * Math.sin(0.45 * t),
            0.12 * Math.cos(0.33 * t)
          );
          const idleAlpha = 1 - Math.exp(-dt * 1.5);
          lightCur.lerp(lightTarget, idleAlpha);
          headCur.lerp(headTarget, idleAlpha);
        } else {
          lightCur.lerp(lightTarget, 1 - Math.exp(-dt * 5));
          headCur.lerp(headTarget, 1 - Math.exp(-dt * 3));
        }

        if (reduced) {
          lightCur.copy(lightTarget);
          headCur.set(0, 0);
        }

        lightUniforms.uPos.value.copy(lightCur);
        bustUniforms.uLight.value.copy(lightCur);
        bustUniforms.uHead.value.set(headCur.x, -headCur.y);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    (async () => {
      try {
        const res = await fetch(GLB_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const contentLenHeader = res.headers.get("content-length");
        const contentLen = contentLenHeader ? Number(contentLenHeader) : 0;

        let buffer: ArrayBuffer;
        if (res.body) {
          const reader = res.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              if (!alive) return;
              const p =
                contentLen > 0
                  ? Math.min(1, received / contentLen)
                  : Math.min(0.95, received / (1.5 * 1024 * 1024));
              setProgress(p);
            }
          }
          const merged = new Uint8Array(received);
          let off = 0;
          for (const c of chunks) {
            merged.set(c, off);
            off += c.byteLength;
          }
          buffer = merged.buffer;
        } else {
          buffer = await res.arrayBuffer();
        }

        if (!alive) return;

        const loader = new GLTFLoader();
        const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
          loader.parse(buffer, "", resolve, reject);
        });

        let firstMesh: THREE.Mesh | null = null;
        gltf.scene.traverse((obj) => {
          if (!firstMesh && (obj as THREE.Mesh).isMesh) {
            firstMesh = obj as THREE.Mesh;
          }
        });

        if (!firstMesh) throw new Error("No mesh found in GLB");

        const dots = buildDotData(firstMesh);
        if (!alive) return;

        minNonBustX = dots.minNonBustX;
        maxNonBustX = dots.maxNonBustX;

        const geom = new THREE.BufferGeometry();
        geom.setAttribute(
          "position",
          new THREE.BufferAttribute(dots.positions, 3)
        );
        geom.setAttribute("normal", new THREE.BufferAttribute(dots.normals, 3));
        geom.setAttribute("aRand", new THREE.BufferAttribute(dots.rands, 1));
        geom.setAttribute("aPart", new THREE.BufferAttribute(dots.parts, 1));
        geom.setAttribute("aShade", new THREE.BufferAttribute(dots.shades, 2));

        bustUniforms = {
          uTime: { value: 0 },
          uAssemble: { value: reduced ? 1 : 0 },
          uScatter: { value: 0 },
          uSize: { value: 26 * dpr },
          uGlint: { value: -9 },
          uShine: { value: 99 },
          uGlitch: { value: 0 },
          uHead: { value: new THREE.Vector2(0, 0) },
          uLight: { value: new THREE.Vector3(-1.4, 1.2, 1.6) },
          uRingCenter: { value: uRingCenter },
          uRingRadius: uRingRadius,
          uInk: { value: new THREE.Color("#c9d4b8") },
          uBlue: { value: new THREE.Color("#7fa8a3") },
          uCream: { value: new THREE.Color("#f0e5c8") },
        };

        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: bustUniforms,
          vertexShader: `
            attribute float aRand;
            attribute float aPart;
            attribute vec2 aShade;
            uniform float uTime;
            uniform float uAssemble;
            uniform float uScatter;
            uniform float uSize;
            uniform float uGlint;
            uniform float uShine;
            uniform float uGlitch;
            uniform vec2 uHead;
            uniform vec3 uLight;
            uniform vec3 uRingCenter;
            uniform float uRingRadius;

            varying float vBright;
            varying float vAlpha;
            varying float vPart;
            varying float vGlint;
            varying float vShine;

            mat3 rotX(float a) {
              float c = cos(a), s = sin(a);
              return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
            }
            mat3 rotY(float a) {
              float c = cos(a), s = sin(a);
              return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
            }

            void main() {
              float headMask = smoothstep(-1.3, -0.6, position.y);
              mat3 headRot = rotY(uHead.x * (0.25 + 0.75 * headMask)) * rotX(uHead.y * headMask);
              vec3 pivot = vec3(0.0, -1.0, 0.0);

              vec3 homePos = pivot + headRot * (position - pivot);
              vec3 n = normalize(headRot * normal);
              homePos += n * sin(uTime * 1.4 + aRand * 60.0) * 0.006;

              float r2 = fract(sin(aRand * 91.7) * 43758.5453);
              float t = clamp((uAssemble - aRand * 0.45) / 0.55, 0.0, 1.0);
              float e = t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;

              float angle = aRand * 6.28318530718;
              float ringR = uRingRadius * (1.0 + (r2 - 0.5) * 0.06);
              vec3 startPos = uRingCenter + vec3(cos(angle), sin(angle), 0.0) * ringR;

              vec3 arc = vec3(sin(aRand * 40.0 + uTime * 0.3), cos(aRand * 31.0), 0.9 + r2 * 1.4) * sin(e * 3.14159265) * 0.45;
              vec3 worldPos = mix(startPos, homePos, e) + arc;

              // Real horizontal scanline-band tear inside the 3D dot cloud during signal glitches
              if (uGlitch > 0.01) {
                float bandHash = fract(sin(floor(homePos.y * 14.0) * 127.1 + floor(uTime * 24.0)) * 43758.5453);
                if (bandHash > 0.62) {
                  worldPos.x += (bandHash - 0.8) * 0.55 * uGlitch;
                  worldPos.z += (r2 - 0.5) * 0.08 * uGlitch;
                }
              }

              // Disperse all 66,000 dots outward on Open Archive
              float sc = uScatter * uScatter;
              if (uScatter > 0.001) {
                vec3 radial = normalize(homePos - vec3(0.0, -0.25, -0.4) + vec3(0.001));
                vec3 swirl = vec3(sin(aRand * 62.0 + r2 * 6.28), cos(aRand * 47.0), 0.55 + r2 * 0.9);
                worldPos += (radial * 1.8 + swirl * 1.5) * sc * (1.4 + r2 * 3.4);
              }

              vec3 toLight = uLight - worldPos;
              float dist2 = dot(toLight, toLight);
              float lit = max(dot(n, normalize(toLight)), 0.0) / (1.0 + dist2 * 0.32);
              float key = max(dot(n, normalize(vec3(-0.5, 0.6, 0.7))), 0.0);
              float facing = normalize(normalMatrix * n).z;
              float rim = pow(1.0 - abs(facing), 3.0);

              float b = 0.3 + key * 0.22 + lit * 1.5 + rim * 0.14;
              b *= mix(0.55, 1.0, smoothstep(-0.3, 0.25, facing));

              float ridge = aShade.x;
              float thin = aShade.y;
              b *= (ridge > 0.0 ? 1.0 + ridge * 0.7 : 1.0 + ridge * 0.5);
              b += thin * (0.26 + key * 0.3);

              if (aPart > 1.5 && aPart < 2.5) b *= 0.9;
              if (aPart > 2.5) b *= 0.78;
              if (aPart > 3.5) b *= 0.7;
              b *= (0.7 + r2 * 0.5);

              float glint = 0.0;
              if (aPart > 1.5) {
                glint = smoothstep(0.09, 0.0, abs(position.x - uGlint));
                b += glint * 1.2;
              }

              float band = homePos.y - homePos.x * 0.5 - uShine;
              float shine = exp(-band * band * 4.0);
              b += shine * 1.3;
              b += uGlitch * 0.35 * step(0.7, r2);

              vBright = b;
              vAlpha = mix(0.75, 1.0, e) * (1.0 - smoothstep(0.28, 1.0, uScatter));
              vPart = aPart;
              vGlint = glint;
              vShine = shine;

              vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
              gl_Position = projectionMatrix * mv;
              gl_PointSize = uSize * (0.45 + r2 * r2 * 1.3) * (1.0 + shine * 0.6) * (1.0 + sc * 0.8) / max(0.1, -mv.z);
            }
          `,
          fragmentShader: `
            uniform vec3 uInk;
            uniform vec3 uBlue;
            uniform vec3 uCream;
            varying float vBright;
            varying float vAlpha;
            varying float vPart;
            varying float vGlint;
            varying float vShine;

            void main() {
              float r = length(gl_PointCoord - 0.5);
              if (r > 0.5) discard;
              float a = exp(-16.0 * r * r) * vAlpha;
              vec3 ink = uInk;
              ink = mix(ink, uCream, vShine * 0.6);
              if (vPart > 3.5) ink = mix(ink, uBlue, 0.6);
              ink = mix(ink, uBlue, vGlint * 0.7);
              gl_FragColor = vec4(ink * vBright * a, a);
            }
          `,
        });

        bustPoints = new THREE.Points(geom, mat);
        bustPoints.frustumCulled = false;
        scene.add(bustPoints);

        setProgress(1);
        if (!reduced) {
          await new Promise((r) => window.setTimeout(r, 380));
        }
        if (!alive) return;

        if (reduced) {
          setPhase("ready");
        }
        rafId = window.requestAnimationFrame(animate);
      } catch {
        if (!alive) return;
        setLoadError(true);
      }
    })();

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateSize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("mouseleave", onPointerLeave);

      lightGeom.dispose();
      lightMat.dispose();
      dustGeom.dispose();
      dustMat.dispose();
      if (bustPoints) {
        bustPoints.geometry.dispose();
        (bustPoints.material as THREE.Material).dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleSubmitName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim() || "Researcher";
    setVisitorName(cleaned);
    setShowAskInput(false);
    triggerRealGlitch(true);

    const lines = [
      `Hello, ${cleaned}. Thank you for answering.`,
      "I am speaking to you from the year 2126. Just moments ago, your array at Station Nine caught our narrow-band carrier across a hundred years of silence.",
      "We did not reach back out of fear, nor from a broken world. Between your decade and ours, humanity unlocked photonic computing, clean fusion, and living ocean restoration.",
      "We sent these records back so you can recognize the turning points while your hands are still on them. Open the archive below to read our messages and future discoveries.",
    ];

    window.setTimeout(() => {
      speakFullExplanation(lines);
    }, 240);
  };

  const pct = Math.round(progress * 100);
  const counterText = loadError
    ? "Could not load"
    : String(pct).padStart(3, "0");

  return (
    <main
      className={`messenger-page ${glitchActive ? "messenger-glitch-active" : ""}`}
      data-phase={phase}
    >
      <div className="messenger-stage" ref={stageRef} aria-hidden="true" />

      {/* Realistic multi-slice CRT / signal interference overlay */}
      {glitchActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
        >
          <div className="crt-scanlines absolute inset-0 opacity-95" />
          {glitchSlices.map((s, idx) => (
            <div
              key={idx}
              style={{
                top: `${s.topPct}%`,
                height: `${s.heightPx}px`,
                transform: `translateX(${s.shiftPx}px)`,
                background: s.tint,
              }}
              className="absolute inset-x-0 mix-blend-screen"
            />
          ))}
        </div>
      )}

      {/* Ring Loader */}
      <div
        className="messenger-loader"
        role="progressbar"
        aria-label="Loading the dots"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <svg className="messenger-ring" viewBox="-110 -110 220 220">
          {Array.from({ length: RING_SEGMENTS }).map((_, i) => {
            const angle = (i / RING_SEGMENTS) * Math.PI * 2 - Math.PI / 2;
            const cx = Number((92 * Math.cos(angle)).toFixed(2));
            const cy = Number((92 * Math.sin(angle)).toFixed(2));
            const on = !loadError && i / RING_SEGMENTS < progress;
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={on ? 2.2 : 1.6}
                data-on={on ? "true" : undefined}
              />
            );
          })}
        </svg>
        <span className="messenger-counter">{counterText}</span>
        <span className="messenger-loader-label">
          {loadError
            ? "Refresh to try again"
            : "Message decoding · 66,000 dots"}
        </span>
      </div>

      {/* Logo */}
      <button
        type="button"
        onClick={() => (onReplay ? onReplay() : onOpenArchive(visitorName || "Researcher"))}
        className="messenger-logo bg-transparent border-0 p-0"
      >
        2126.
      </button>

      {/* Voice Control */}
      <button
        type="button"
        onClick={() => {
          const nextMuted = !voiceMuted;
          setVoiceMuted(nextMuted);
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            if (nextMuted) {
              speechSessionRef.current += 1;
              window.speechSynthesis.cancel();
            } else if (visitorName) {
              speakFullExplanation(greetingLines);
            } else {
              speakSingleLine("Before we begin... what is your name?");
            }
          }
        }}
        className="messenger-voice-btn"
      >
        {voiceMuted ? "Voice Muted" : "Replay Voice"}
      </button>

      {/* Left & Right Vertically Centered Copy */}
      <h1 className="messenger-name">
        {visitorName ? `Hello, ${visitorName}` : "Envoy 2126"}
      </h1>
      <p className="messenger-tagline">
        {visitorName ? "Transmission from 2126" : "Channel open · 2026"}
      </p>

      {/* Synchronized Woman Voice Caption */}
      <p
        className="messenger-voice-caption"
        style={showAskInput && !visitorName ? { bottom: "112px" } : undefined}
      >
        “{captionText}”
      </p>

      {/* Beautiful Minimal Bottom Input — appears only when she asks for your name */}
      {phase === "ready" && showAskInput && !visitorName && (
        <form onSubmit={handleSubmitName} className="messenger-bottom-ask">
          <div className="messenger-ask-pill">
            <input
              type="text"
              autoFocus
              maxLength={32}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Type your name..."
              aria-label="Enter your name"
              className="messenger-ask-input"
            />
            <button type="submit" className="messenger-ask-submit">
              REPLY →
            </button>
          </div>
        </form>
      )}

      {visitorName && <p className="messenger-hint">Move the light</p>}

      {onReplay && (
        <button
          type="button"
          onClick={() => {
            speechSessionRef.current += 1;
            if (typeof window !== "undefined" && "speechSynthesis" in window) {
              window.speechSynthesis.cancel();
            }
            onReplay();
          }}
          className="fixed bottom-7 left-7 z-20 cursor-pointer border-0 border-b border-[#f0e5c8]/35 bg-transparent pb-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#f0e5c8]/75 transition-colors hover:border-[#f0e5c8] hover:text-[#f0e5c8]"
        >
          ← Back
        </button>
      )}

      {/* Pill Button to Scatter Dots & Open Archive */}
      {visitorName && (
        <button
          type="button"
          onClick={() => {
            if (phase === "scattering") return;
            speechSessionRef.current += 1;
            if (typeof window !== "undefined" && "speechSynthesis" in window) {
              window.speechSynthesis.cancel();
            }
            if (prefersReducedMotion()) {
              onOpenArchive(visitorName);
              return;
            }
            playAnalogStaticBurst(audioCtxRef);
            scatterStartMsRef.current = performance.now();
            setPhase("scattering");
            window.setTimeout(() => {
              onOpenArchive(visitorName);
            }, 960);
          }}
          className="messenger-pill"
        >
          Open the archive →
        </button>
      )}
    </main>
  );
}
