import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

export const ENVOY_GLB_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261115_071021_742152ba-5554-4270-9dc5-286bcff36a1a.glb";

export const TOTAL_ENVOY_DOTS = 66000;
const CANDIDATE_COUNT = 5 * TOTAL_ENVOY_DOTS;
export const ENVOY_DUST_COUNT = 900;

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

export interface EnvoyDotData {
  count: number;
  positions: Float32Array;
  normals: Float32Array;
  rands: Float32Array;
  parts: Float32Array;
  shades: Float32Array;
  minNonBustX: number;
  maxNonBustX: number;
}

let cachedEnvoyDots: EnvoyDotData | null = null;
let pendingDotsPromise: Promise<EnvoyDotData> | null = null;

function buildDotData(mesh: THREE.Mesh): EnvoyDotData {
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
  const bustNeeded = Math.max(0, TOTAL_ENVOY_DOTS - visorDots.length - keptLeafCount);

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
  for (let i = 0; i < visorDots.length; i += 1) finalDots.push(visorDots[i]);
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
    const k = `${Math.floor(c.x / R)},${Math.floor(c.y / R)},${Math.floor(c.z / R)}`;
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

export async function loadEnvoyDotData(): Promise<EnvoyDotData> {
  if (cachedEnvoyDots) return cachedEnvoyDots;
  if (pendingDotsPromise) return pendingDotsPromise;

  pendingDotsPromise = (async () => {
    const res = await fetch(ENVOY_GLB_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(buffer, "");

    let firstMesh: THREE.Mesh | null = null;
    gltf.scene.traverse((obj) => {
      if (!firstMesh && (obj as THREE.Mesh).isMesh) {
        firstMesh = obj as THREE.Mesh;
      }
    });
    if (!firstMesh) throw new Error("No mesh found in GLB");

    cachedEnvoyDots = buildDotData(firstMesh);
    return cachedEnvoyDots;
  })();

  return pendingDotsPromise;
}

export function pickEnvoyFemaleVoice(): SpeechSynthesisVoice | null {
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

export const ENVOY_BUST_VERTEX_SHADER = `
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

    if (uGlitch > 0.01) {
      float bandHash = fract(sin(floor(homePos.y * 14.0) * 127.1 + floor(uTime * 24.0)) * 43758.5453);
      if (bandHash > 0.62) {
        worldPos.x += (bandHash - 0.8) * 0.55 * uGlitch;
        worldPos.z += (r2 - 0.5) * 0.08 * uGlitch;
      }
    }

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
`;

export const ENVOY_BUST_FRAGMENT_SHADER = `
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
`;
