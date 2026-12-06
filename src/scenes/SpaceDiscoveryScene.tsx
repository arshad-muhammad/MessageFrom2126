"use client";

import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { prefersReducedMotion } from "@/animations/scroll";
import { getAudioManager } from "@/lib/audio-manager";
import {
  type ExportedInstance,
  SD_ASSETS,
  SEC1_DATA,
  SEC2_DATA,
  SEC3_DATA,
  SEC4_DATA,
} from "@/lib/space-discovery-data";
import "@/styles/space-discovery.css";

gsap.registerPlugin(ScrollTrigger, CustomEase);

// Shared geometry prep: Float32 dequantize, world matrix, owl rotation, bbox center, wingspan=1
function prepareBirdGeometry(mesh: THREE.Mesh, isOwl = false): THREE.BufferGeometry {
  const src = mesh.geometry;
  const geom = new THREE.BufferGeometry();

  for (const name of Object.keys(src.attributes)) {
    const attr = src.attributes[name];
    const itemSize = attr.itemSize;
    const arr = new Float32Array(attr.count * itemSize);
    for (let i = 0; i < attr.count; i += 1) {
      if (itemSize === 1) arr[i] = attr.getX(i);
      else if (itemSize === 2) {
        arr[i * 2] = attr.getX(i);
        arr[i * 2 + 1] = attr.getY(i);
      } else if (itemSize === 3) {
        arr[i * 3] = attr.getX(i);
        arr[i * 3 + 1] = attr.getY(i);
        arr[i * 3 + 2] = attr.getZ(i);
      } else if (itemSize === 4) {
        arr[i * 4] = attr.getX(i);
        arr[i * 4 + 1] = attr.getY(i);
        arr[i * 4 + 2] = attr.getZ(i);
        arr[i * 4 + 3] = attr.getW(i);
      }
    }
    geom.setAttribute(name, new THREE.BufferAttribute(arr, itemSize));
  }
  if (src.index) {
    geom.setIndex(src.index.clone());
  }

  mesh.updateWorldMatrix(true, false);
  geom.applyMatrix4(mesh.matrixWorld);

  if (isOwl) {
    geom.rotateX(Math.PI / 2);
    geom.rotateY(Math.PI / 2);
  }

  geom.computeBoundingBox();
  const bb = geom.boundingBox!;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  geom.translate(-cx, -cy, -cz);

  const spanZ = Math.max(1e-4, bb.max.z - bb.min.z);
  geom.scale(1 / spanZ, 1 / spanZ, 1 / spanZ);
  geom.computeVertexNormals();
  return geom;
}

function createBirdMaterial(
  map: THREE.Texture | null,
  flapAmp: number,
  flapFreq: number,
  uTime: { value: number },
  emissiveHex?: number
) {
  const mat = new THREE.MeshLambertMaterial({
    map,
    side: THREE.DoubleSide,
    fog: true,
    transparent: true,
    opacity: 1,
    emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color(0x000000),
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uFlapAmp = { value: flapAmp };
    shader.uniforms.uFlapFreq = { value: flapFreq };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aPhase;
        uniform float uTime;
        uniform float uFlapAmp;
        uniform float uFlapFreq;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float wTip = pow(clamp(abs(position.z) / 0.5, 0.0, 1.0), 1.5);
        float fl = sin(uTime * uFlapFreq * (0.85 + 0.3 * fract(aPhase * 0.37)) + aPhase);
        transformed.y += uFlapAmp * wTip * fl;
        transformed.z *= 1.0 - 0.08 * wTip * max(fl, 0.0);`
      );
  };
  return mat;
}

function createInstancedBirds(
  geom: THREE.BufferGeometry,
  mat: THREE.Material,
  count: number
): THREE.InstancedMesh {
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) phases[i] = Math.random() * 100;
  geom.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
  const mesh = new THREE.InstancedMesh(geom, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
}

function createSoftParticles(opts: {
  count: number;
  xRange: [number, number];
  yRange: [number, number];
  zRange: [number, number];
  sizeMin: number;
  sizeMax: number;
  opacity: number;
  soft: number;
  fall?: number;
  wrap?: number;
  color?: number;
}) {
  const pos = new Float32Array(opts.count * 3);
  const sizes = new Float32Array(opts.count);
  const rands = new Float32Array(opts.count);

  for (let i = 0; i < opts.count; i += 1) {
    pos[i * 3] = opts.xRange[0] + Math.random() * (opts.xRange[1] - opts.xRange[0]);
    pos[i * 3 + 1] = opts.yRange[0] + Math.random() * (opts.yRange[1] - opts.yRange[0]);
    pos[i * 3 + 2] = opts.zRange[0] + Math.random() * (opts.zRange[1] - opts.zRange[0]);
    sizes[i] = opts.sizeMin + Math.random() * (opts.sizeMax - opts.sizeMin);
    rands[i] = Math.random();
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geom.setAttribute("aRand", new THREE.BufferAttribute(rands, 1));

  const uniforms = {
    uTime: { value: 0 },
    uSize: { value: 1 },
    uVH: { value: 900 },
    uOpacity: { value: opts.opacity },
    uSoft: { value: opts.soft },
    uFall: { value: opts.fall ?? 0 },
    uWrap: { value: opts.wrap ?? 16 },
    uYMin: { value: opts.yRange[0] },
    uColor: { value: new THREE.Color(opts.color ?? 0xeeeff2) },
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aRand;
      uniform float uTime;
      uniform float uSize;
      uniform float uVH;
      uniform float uFall;
      uniform float uWrap;
      uniform float uYMin;
      void main() {
        vec3 p = position;
        if (uFall > 0.001) {
          float dy = uFall * uTime * (0.4 + 0.6 * aRand);
          p.y = uYMin + mod(p.y - uYMin - dy, uWrap);
          p.x += sin(uTime * 0.3 + aRand * 6.2831853) * 0.25 * uFall;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * aSize * (uVH * 0.5) / max(0.1, -mv.z);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uSoft;
      uniform vec3 uColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float a = (1.0 - smoothstep(1.0 - uSoft, 1.0, d)) * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });

  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false;
  return { points, uniforms, geom, mat };
}

interface CameraController {
  camPath: THREE.CatmullRomCurve3;
  tgtPath: THREE.CatmullRomCurve3;
  camState: { path: number; tgt: number; focal: number };
  camTl: gsap.core.Timeline;
  tgtTl: gsap.core.Timeline;
  zOffset: number;
  useBrownian: boolean;
  xTranslate: number;
  yTranslate: number;
  zTranslate: number;
}

function buildCameraController(
  camPts: [number, number, number][],
  tgtPts: [number, number, number][],
  camMarkers: [number, number][],
  tgtMarkers: [number, number][],
  focalMarkers: [number, number][],
  zOffset: number,
  useBrownian: boolean
): CameraController {
  const camPath = new THREE.CatmullRomCurve3(
    camPts.map((p) => new THREE.Vector3(...p)),
    false,
    "centripetal"
  );
  const tgtPath = new THREE.CatmullRomCurve3(
    tgtPts.map((p) => new THREE.Vector3(...p)),
    false,
    "centripetal"
  );

  const camState = {
    path: camMarkers[0][0],
    tgt: tgtMarkers[0][0],
    focal: focalMarkers[0]?.[0] ?? 80,
  };

  const camTl = gsap.timeline({ paused: true });
  const segEase = camMarkers.length > 2 ? "camInOut" : "none";
  for (let i = 0; i < camMarkers.length - 1; i += 1) {
    const dur = Math.max(0.001, camMarkers[i + 1][1] - camMarkers[i][1]);
    const targetFocal = focalMarkers[i + 1]?.[0] ?? focalMarkers[0]?.[0] ?? 80;
    camTl.to(camState, {
      path: camMarkers[i + 1][0],
      focal: targetFocal,
      duration: dur,
      ease: segEase,
    });
  }

  const tgtTl = gsap.timeline({ paused: true });
  const tgtEase = tgtMarkers.length > 2 ? "camInOut" : "none";
  for (let i = 0; i < tgtMarkers.length - 1; i += 1) {
    const dur = Math.max(0.001, tgtMarkers[i + 1][1] - tgtMarkers[i][1]);
    tgtTl.to(camState, {
      tgt: tgtMarkers[i + 1][0],
      duration: dur,
      ease: tgtEase,
    });
  }

  return {
    camPath,
    tgtPath,
    camState,
    camTl,
    tgtTl,
    zOffset,
    useBrownian,
    xTranslate: 0,
    yTranslate: 0,
    zTranslate: 0,
  };
}

interface SpaceDiscoverySceneProps {
  onOpenArchive: () => void;
  onBack?: () => void;
  initialScrollRatio?: number;
  autoAudio?: boolean;
}

export function SpaceDiscoveryScene({
  onOpenArchive,
  onBack,
  initialScrollRatio = 0,
  autoAudio = true,
}: SpaceDiscoverySceneProps) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sec1Ref = useRef<HTMLDivElement | null>(null);
  const sec2Ref = useRef<HTMLDivElement | null>(null);
  const sec3Ref = useRef<HTMLDivElement | null>(null);
  const sec4Ref = useRef<HTMLDivElement | null>(null);

  const ui1Ref = useRef<HTMLDivElement | null>(null);
  const ui2Ref = useRef<HTMLDivElement | null>(null);
  const ui3Ref = useRef<HTMLDivElement | null>(null);
  const ui4Ref = useRef<HTMLDivElement | null>(null);
  const magnifierRef = useRef<HTMLDivElement | null>(null);
  const magCrossRef = useRef<SVGGElement | null>(null);
  const magR1Ref = useRef<SVGCircleElement | null>(null);
  const magR2Ref = useRef<SVGCircleElement | null>(null);
  const magLabelRef = useRef<HTMLDivElement | null>(null);
  const scrollPromptRef = useRef<HTMLDivElement | null>(null);

  // UI block refs for scroll choreography
  const blkLandingRef = useRef<HTMLDivElement | null>(null);
  const blkIntroRef = useRef<HTMLDivElement | null>(null);
  const blkProjRef = useRef<HTMLDivElement | null>(null);
  const blkFlyRef = useRef<HTMLDivElement | null>(null);
  const blkIceCapRef = useRef<HTMLDivElement | null>(null);
  const blkIceStdRef = useRef<HTMLDivElement | null>(null);
  const blkFormRef = useRef<HTMLDivElement | null>(null);
  const blkCloseRef = useRef<HTMLDivElement | null>(null);

  const [loadPct, setLoadPct] = useState(0);
  const [loaderDone, setLoaderDone] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [fadingToArchive, setFadingToArchive] = useState(false);

  const archiveTriggeredRef = useRef(false);
  const soundOnRef = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const windAudioRef = useRef<{
    ctx: AudioContext;
    gain: GainNode;
    filter: BiquadFilterNode;
    lfo: OscillatorNode;
    src: AudioBufferSourceNode;
  } | null>(null);
  const unlockUnsubRef = useRef<(() => void) | null>(null);

  const smoothScrollTargetRef = useRef(0);
  const smoothScrollCurrentRef = useRef(0);
  const scrollLockedRef = useRef(true);

  const toggleSound = useCallback((forceOn?: boolean) => {
    const next = forceOn !== undefined ? forceOn : !soundOnRef.current;
    soundOnRef.current = next;
    setSoundOn(next);
    if (typeof window === "undefined") return;

    try {
      if (next) {
        const manager = getAudioManager();
        if (!windAudioRef.current) {
          const ctx = manager.getSharedAudioContext();
          if (!ctx) return;
          const len = ctx.sampleRate * 4;
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buf.getChannelData(0);
          let lastOut = 0;
          for (let i = 0; i < len; i += 1) {
            const white = Math.random() * 2 - 1;
            data[i] = (lastOut + 0.02 * white) / 1.02;
            lastOut = data[i];
            data[i] *= 3.2;
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;

          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = 600;

          const lfo = ctx.createOscillator();
          lfo.frequency.value = 0.07;
          const lfoGain = ctx.createGain();
          lfoGain.gain.value = 260;
          lfo.connect(lfoGain);
          lfoGain.connect(filter.frequency);
          lfo.start();

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, ctx.currentTime);
          src.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          src.start();

          windAudioRef.current = { ctx, gain, filter, lfo, src };
        }
        const applyWindGain = () => {
          if (!windAudioRef.current || !soundOnRef.current) return;
          const { ctx, gain } = windAudioRef.current;
          if (ctx.state === "suspended") void ctx.resume().catch(() => {});
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setTargetAtTime(0.5, ctx.currentTime, 0.28);
        };
        applyWindGain();
        unlockUnsubRef.current?.();
        unlockUnsubRef.current = manager.onUnlocked(applyWindGain);
      } else {
        unlockUnsubRef.current?.();
        unlockUnsubRef.current = null;
        if (windAudioRef.current) {
          const { ctx, gain } = windAudioRef.current;
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
        }
      }
    } catch {
      // Ignore audio errors
    }
  }, []);

  const triggerSmoothExitToArchive = useCallback(() => {
    if (archiveTriggeredRef.current) return;
    archiveTriggeredRef.current = true;
    scrollLockedRef.current = true;
    setFadingToArchive(true);
    toggleSound(false);
    window.setTimeout(() => {
      onOpenArchive();
    }, 950);
  }, [onOpenArchive, toggleSound]);

  // Automatically start wind audio on mount when unlocked by DiscoveryPreludeScene
  useEffect(() => {
    if (autoAudio) {
      toggleSound(true);
    }
  }, [autoAudio, toggleSound]);

  const scrollToTarget = useCallback((targetY: number) => {
    scrollLockedRef.current = false;
    const obj = { y: window.scrollY };
    smoothScrollTargetRef.current = targetY;
    smoothScrollCurrentRef.current = targetY;
    gsap.to(obj, {
      y: targetY,
      duration: 2.2,
      ease: "power3.out",
      onUpdate: () => {
        window.scrollTo(0, obj.y);
        smoothScrollTargetRef.current = obj.y;
        smoothScrollCurrentRef.current = obj.y;
        ScrollTrigger.update();
      },
    });
  }, []);

  useEffect(() => {
    const container = canvasHostRef.current;
    if (!container) return;

    let alive = true;
    const isPhone = window.innerWidth <= 744;
    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const reduced = prefersReducedMotion();

    CustomEase.create(
      "camInOut",
      "M0,0 C0.1,0 0.1,0.1 0.5,0.5 0.9,0.9 0.9,1 1,1"
    );
    CustomEase.create("customInOut", "M0,0 C0.32,0.02 0,1 1,1");

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    const dpr = Math.min(window.devicePixelRatio || 1, isPhone ? 1.75 : 1.5);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(renderer.domElement);

    const makeRT = (w: number, h: number) =>
      new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    renderer.setSize(vw, vh, false);

    const rtA = makeRT(vw * dpr, vh * dpr);
    const rtB = makeRT(vw * dpr, vh * dpr);
    const rtComp = makeRT(vw * dpr, vh * dpr);

    // Stable fluids velocity ping-pong (256px short side)
    const fShort = 256;
    const fW = vw > vh ? Math.round((fShort * vw) / vh) : fShort;
    const fH = vh > vw ? Math.round((fShort * vh) / vw) : fShort;
    const fluidOpts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    };
    let velA = new THREE.WebGLRenderTarget(fW, fH, fluidOpts);
    let velB = new THREE.WebGLRenderTarget(fW, fH, fluidOpts);
    let divRT = new THREE.WebGLRenderTarget(fW, fH, fluidOpts);
    let pressA = new THREE.WebGLRenderTarget(fW, fH, fluidOpts);
    let pressB = new THREE.WebGLRenderTarget(fW, fH, fluidOpts);

    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quadScene = new THREE.Scene();
    const quadMesh = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(
      quadGeo,
      new THREE.MeshBasicMaterial()
    );
    quadScene.add(quadMesh);

    const splatMat = new THREE.ShaderMaterial({
      uniforms: {
        uVel: { value: null },
        uPoint: { value: new THREE.Vector2(0.5, 0.5) },
        uForce: { value: new THREE.Vector2(0, 0) },
        uRadius: { value: 0.049 },
        uAspect: { value: vw / vh },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uVel;uniform vec2 uPoint;uniform vec2 uForce;uniform float uRadius;uniform float uAspect;
        varying vec2 vUv;
        void main(){
          vec2 p = vUv - uPoint; p.x *= uAspect;
          float splat = exp(-dot(p,p) / (uRadius * uRadius));
          vec2 base = texture2D(uVel, vUv).xy;
          gl_FragColor = vec4(base + splat * uForce, 0.0, 1.0);
        }
      `,
    });

    const advectMat = new THREE.ShaderMaterial({
      uniforms: {
        uVel: { value: null },
        uDt: { value: 0.016 },
        uDiss: { value: 0.969 },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uVel;uniform float uDt;uniform float uDiss;varying vec2 vUv;
        void main(){
          vec2 v = texture2D(uVel, vUv).xy;
          vec2 coord = vUv - uDt * v * 0.08;
          gl_FragColor = vec4(texture2D(uVel, coord).xy * uDiss, 0.0, 1.0);
        }
      `,
    });

    const divMat = new THREE.ShaderMaterial({
      uniforms: {
        uVel: { value: null },
        uTexel: { value: new THREE.Vector2(1 / fW, 1 / fH) },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uVel;uniform vec2 uTexel;varying vec2 vUv;
        void main(){
          float L=texture2D(uVel,vUv-vec2(uTexel.x,0.0)).x;
          float R=texture2D(uVel,vUv+vec2(uTexel.x,0.0)).x;
          float B=texture2D(uVel,vUv-vec2(0.0,uTexel.y)).y;
          float T=texture2D(uVel,vUv+vec2(0.0,uTexel.y)).y;
          gl_FragColor=vec4(0.5*(R-L+T-B),0.0,0.0,1.0);
        }
      `,
    });

    const jacobiMat = new THREE.ShaderMaterial({
      uniforms: {
        uPress: { value: null },
        uDiv: { value: null },
        uTexel: { value: new THREE.Vector2(1 / fW, 1 / fH) },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uPress;uniform sampler2D uDiv;uniform vec2 uTexel;varying vec2 vUv;
        void main(){
          float L=texture2D(uPress,vUv-vec2(uTexel.x,0.0)).x;
          float R=texture2D(uPress,vUv+vec2(uTexel.x,0.0)).x;
          float B=texture2D(uPress,vUv-vec2(0.0,uTexel.y)).x;
          float T=texture2D(uPress,vUv+vec2(0.0,uTexel.y)).x;
          float d=texture2D(uDiv,vUv).x;
          gl_FragColor=vec4((L+R+B+T-d)*0.25*0.991,0.0,0.0,1.0);
        }
      `,
    });

    // Transition Shaders (1->2 Circle, 2->3 Tilted Wipe, 3->4 Magnifier)
    const circleTransMat = new THREE.ShaderMaterial({
      uniforms: {
        uFrom: { value: null },
        uTo: { value: null },
        uProgress: { value: 0 },
        uAspect: { value: vw / vh },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uFrom;uniform sampler2D uTo;uniform float uProgress;uniform float uAspect;
        varying vec2 vUv;
        void main(){
          vec4 fromC = texture2D(uFrom, vUv);
          vec4 toC = texture2D(uTo, vUv);
          vec2 d = vUv - vec2(0.5); d.x *= uAspect;
          float dist = length(d);
          float maxR = length(vec2(0.5)) * max(uAspect, 1.0) + 0.4;
          float rad = mix(-0.4, maxR, uProgress);
          float lum = dot(fromC.rgb, vec3(0.299, 0.587, 0.114));
          float soft = 0.4 - (1.0 - lum) * 0.3;
          float m = 1.0 - smoothstep(rad - soft, rad + soft, dist);
          gl_FragColor = mix(fromC, toC, m);
        }
      `,
    });

    const wipeTransMat = new THREE.ShaderMaterial({
      uniforms: {
        uFrom: { value: null },
        uTo: { value: null },
        uProgress: { value: 0 },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uFrom;uniform sampler2D uTo;uniform float uProgress;
        varying vec2 vUv;
        void main(){
          vec4 fromC = texture2D(uFrom, vUv);
          vec4 toC = texture2D(uTo, vUv);
          vec2 muv = vec2(-(1.0 - vUv.x), vUv.y);
          float ang = mix(0.23, 0.0, clamp(uProgress, 0.0, 0.98) / 0.98);
          float c = cos(ang), s = sin(ang);
          vec2 coords = mat2(c, -s, s, c) * muv;
          float m = 1.0 - smoothstep(-0.001, 0.001, coords.y - uProgress);
          gl_FragColor = mix(fromC, toC, m);
        }
      `,
    });

    const magTransMat = new THREE.ShaderMaterial({
      uniforms: {
        uFrom: { value: null },
        uTo: { value: null },
        uProgress: { value: 0 },
        uOrigin: { value: new THREE.Vector2(0.25, 0.25) },
        uAspect: { value: vw / vh },
        uTime: { value: 0 },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uFrom;uniform sampler2D uTo;uniform float uProgress;
        uniform vec2 uOrigin;uniform float uAspect;uniform float uTime;
        varying vec2 vUv;
        void main(){
          float p = uProgress;
          vec2 d = vUv - uOrigin;
          vec2 dAsp = vec2(d.x * uAspect, d.y);
          float dist = length(dAsp);
          float maxDist = length(vec2(max(uOrigin.x, 1.0 - uOrigin.x) * uAspect, max(uOrigin.y, 1.0 - uOrigin.y)));
          float r = mix(0.0, maxDist * max(uAspect, 1.0), p);
          float mask = smoothstep(r - 0.06, r - 0.03, dist);

          float fromScale = mix(1.0, 0.5, p);
          vec4 fromC = texture2D(uFrom, uOrigin + d * fromScale);

          float pinchT = clamp((p - 0.35) / 0.65, 0.0, 1.0);
          float pinch = mix(0.6, 0.0, pinchT) + sin(dist * 10.0 - uTime * 1.793) * 0.03 * (1.0 - pinchT);
          float z = mix(mix(0.62, 1.0, p), 1.0, clamp(dist / max(0.001, r * 0.457), 0.0, 1.0));
          float ripAmp = 0.01 * smoothstep(0.0, 0.2, p) * (1.0 - smoothstep(0.7, 1.0, p));
          float shake = mix(10.0, 0.0, clamp(p / 0.5, 0.0, 1.0));
          vec2 dir = dist > 0.0001 ? d / dist : vec2(0.0);
          vec2 toUv = uOrigin + d * (z - pinch * 0.25) + dir * cos(dist * 20.0 - uTime * 6.0 + shake) * ripAmp;
          vec4 toC = texture2D(uTo, clamp(toUv, 0.0, 1.0));
          gl_FragColor = mix(fromC, toC, 1.0 - mask);
        }
      `,
    });

    // Final Pass: Cursor Fluid + 5-tap Chromatic Aberration + Gamma + Vignette + Grain
    const finalMat = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: null },
        uVel: { value: velA.texture },
        uVignette: { value: 0.25 },
        uTime: { value: 0 },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `
        uniform sampler2D uScene;uniform sampler2D uVel;uniform float uVignette;uniform float uTime;
        varying vec2 vUv;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+uTime*13.7)*43758.5453);}
        void main(){
          vec2 v = texture2D(uVel, vUv).xy;
          float spd = min(length(v), 1.0);
          vec2 dir = spd > 0.0001 ? normalize(v) : vec2(0.0);
          vec2 uv = vUv - dir * spd * 0.02;

          vec2 d = uv - 0.5;
          float d2 = dot(d, d);
          vec3 col = vec3(0.0);
          vec3 wSum = vec3(0.0);
          for (int k = 0; k < 5; k++) {
            float t = float(k) / 4.0;
            vec2 suv = 0.5 + d * (1.0 + (-0.032 * 1.46) * d2 * t);
            vec3 w = vec3(1.0 - t, 1.0 - abs(t - 0.5) * 2.0, t);
            col += texture2D(uScene, clamp(suv, 0.0, 1.0)).rgb * w;
            wSum += w;
          }
          col /= wSum;
          col += spd * 0.035;
          col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

          float vigMask = mix(1.0, smoothstep(0.85, 0.2, length(vUv - 0.5) * 1.15), uVignette);
          col = mix(vec3(0.055, 0.051, 0.059), col, vigMask);

          float g = hash(vUv * 512.0) - 0.5;
          col = mix(col, col + g * 0.35, 0.152);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    // Global shared time uniform
    const uTime = { value: 0 };

    // Build 4 Scenes & Cameras
    const makeCam = () => {
      const c = new THREE.PerspectiveCamera(35, vw / vh, 0.1, 2200);
      c.filmGauge = 100;
      return c;
    };

    // Scene 1: Vortex
    const scene1 = new THREE.Scene();
    scene1.background = new THREE.Color(0x1d1b1d);
    scene1.fog = new THREE.Fog(0x55525a, 12, 42);
    scene1.add(new THREE.HemisphereLight(0xf4f4f8, 0xc9c8cf, 2.4));
    const s1Dir = new THREE.DirectionalLight(0xffffff, 1.4);
    s1Dir.position.set(0.3, 1, 0.2);
    scene1.add(s1Dir);
    const cam1 = makeCam();
    const ctrl1 = buildCameraController(
      SEC1_DATA.camPath,
      SEC1_DATA.tgtPath,
      SEC1_DATA.camMarker,
      SEC1_DATA.tgtMarker,
      SEC1_DATA.focalLength,
      16,
      false
    );
    ctrl1.zTranslate = 3;

    const snow1 = createSoftParticles({
      count: isPhone ? 1500 : 3000,
      xRange: [-10, 10],
      yRange: [-16, 0],
      zRange: [-10, 10],
      sizeMin: 0.022,
      sizeMax: 0.066,
      opacity: 0.352,
      soft: 0.6,
      fall: 0.6,
      wrap: 16,
    });
    scene1.add(snow1.points);

    // Scene 2: Moon
    const scene2 = new THREE.Scene();
    scene2.fog = new THREE.FogExp2(0x1f1d20, 0.022);
    scene2.add(new THREE.AmbientLight(0xffffff, 0.25));
    const s2Dir = new THREE.DirectionalLight(0xffffff, 2.6);
    s2Dir.position.set(-2, 3, -6);
    scene2.add(s2Dir);
    const cam2 = makeCam();
    const ctrl2 = buildCameraController(
      SEC2_DATA.camPath,
      SEC2_DATA.tgtPath,
      SEC2_DATA.camMarker,
      SEC2_DATA.tgtMarker,
      SEC2_DATA.focalLength,
      9.5,
      false
    );

    const s2DomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
        varying vec3 vDir;
        void main(){
          float y = vDir.y;
          vec3 mid = vec3(0.125,0.118,0.133);
          vec3 top = vec3(0.227,0.216,0.239);
          vec3 bot = vec3(0.059,0.055,0.063);
          vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.8, y)) : mix(mid, bot, smoothstep(0.0, 0.6, -y));
          c += vec3(0.11,0.106,0.122) * pow(max(dot(vDir, normalize(vec3(0.0,0.55,1.0))), 0.0), 3.0);
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    const s2Dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), s2DomeMat);
    scene2.add(s2Dome);

    const shaftsMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
        uniform float uTime;varying vec2 vUv;
        void main(){
          vec2 p = vUv - vec2(0.5, 1.05);
          float a = atan(p.x, -p.y);
          float rays = pow(0.5 + 0.5 * sin(a * 23.0 + uTime * 0.15) * sin(a * 37.0 - uTime * 0.11 + 1.3), 3.0);
          float mask = smoothstep(1.05, 0.1, length(p)) * smoothstep(0.7, 0.0, abs(a));
          gl_FragColor = vec4(vec3(0.85, 0.86, 0.9) * rays * mask * 0.06, 1.0);
        }
      `,
    });
    const shafts = new THREE.Mesh(new THREE.PlaneGeometry(70, 50), shaftsMat);
    shafts.position.set(0, 4, 4);
    scene2.add(shafts);

    const moonGroup = new THREE.Group();
    moonGroup.position.set(0, -4.7923, -17.8219);
    moonGroup.quaternion.set(-0.159, 0, 0, 0.9873);
    moonGroup.scale.setScalar(2.834);
    scene2.add(moonGroup);

    const moonGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
        varying vec2 vUv;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float g = smoothstep(1.0, 0.33, r) * 0.45 + smoothstep(0.5, 0.33, r) * 0.25;
          gl_FragColor = vec4(vec3(0.92, 0.93, 0.96) * g * 0.34, 1.0);
        }
      `,
    });
    const moonGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.3 * 2.834, 2.3 * 2.834), moonGlowMat);
    moonGlow.position.set(0, -4.7923, -17.8219);
    scene2.add(moonGlow);

    const bokeh2 = createSoftParticles({
      count: 100,
      xRange: [-7, 7],
      yRange: [-11, 1],
      zRange: [-26, -12],
      sizeMin: 0.2,
      sizeMax: 0.6,
      opacity: 0.42,
      soft: 0.85,
      fall: 0.35,
      wrap: 7,
    });
    scene2.add(bokeh2.points);

    const dust2 = createSoftParticles({
      count: 1200,
      xRange: [-10, 10],
      yRange: [-12, 3],
      zRange: [-30, -8],
      sizeMin: 0.015,
      sizeMax: 0.04,
      opacity: 0.35,
      soft: 0.5,
      fall: 0.5,
      wrap: 15,
    });
    scene2.add(dust2.points);

    // Scene 3: Frozen Dawn
    const scene3 = new THREE.Scene();
    scene3.add(new THREE.HemisphereLight(0xf2efe9, 0x6a6770, 2.2));
    const s3Dir = new THREE.DirectionalLight(0xfff5e6, 1.5);
    s3Dir.position.set(0, 0.4, 1);
    scene3.add(s3Dir);
    const cam3 = makeCam();
    const ctrl3 = buildCameraController(
      SEC3_DATA.camPath,
      SEC3_DATA.tgtPath,
      SEC3_DATA.camMarker,
      SEC3_DATA.tgtMarker,
      SEC3_DATA.focalLength,
      50,
      true
    );

    const uSun = { value: 0 };
    const iceBox = new THREE.Mesh(
      new THREE.BoxGeometry(600, 300, 600),
      new THREE.MeshBasicMaterial({ color: 0x121113, side: THREE.BackSide })
    );
    iceBox.position.set(0, -150.5, 0);
    scene3.add(iceBox);

    const iceCrystals3 = createSoftParticles({
      count: isPhone ? 2500 : 5000,
      xRange: [-40, 40],
      yRange: [-30, -0.5],
      zRange: [-40, 60],
      sizeMin: 0.02,
      sizeMax: 0.07,
      opacity: 0.5,
      soft: 0.65,
    });
    scene3.add(iceCrystals3.points);

    const snow3 = createSoftParticles({
      count: isPhone ? 1250 : 2500,
      xRange: [-60, 60],
      yRange: [-2, 70],
      zRange: [-40, 80],
      sizeMin: 0.05,
      sizeMax: 0.14,
      opacity: 0.45,
      soft: 0.65,
      fall: 1.2,
      wrap: 40,
    });
    scene3.add(snow3.points);

    const sunBillboardMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime, uSun },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
        uniform float uTime;uniform float uSun;varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          float rays = pow(0.5 + 0.5 * sin(a * 18.0 + uTime * 0.05) * sin(a * 29.0 - uTime * 0.04 + 2.0), 4.0);
          float g = (smoothstep(1.0, 0.0, r) * rays * 0.35 + smoothstep(0.5, 0.0, r) * 0.15) * mix(0.4, 1.0, uSun);
          gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * g * 0.8, 1.0);
        }
      `,
    });
    const sunBillboard = new THREE.Mesh(new THREE.PlaneGeometry(430, 430), sunBillboardMat);
    scene3.add(sunBillboard);

    // Scene 4: Creature & Crystal Pass
    const scene4 = new THREE.Scene();
    scene4.fog = new THREE.Fog(0x2b292c, 6, 60);
    scene4.add(new THREE.HemisphereLight(0xf1f2f6, 0x9d9ba3, 2.5));
    const s4Dir = new THREE.DirectionalLight(0xffffff, 1.6);
    s4Dir.position.set(-0.4, 1, -0.6);
    scene4.add(s4Dir);
    const cam4 = makeCam();
    const ctrl4 = buildCameraController(
      SEC4_DATA.camPath,
      SEC4_DATA.tgtPath,
      SEC4_DATA.camMarker,
      SEC4_DATA.tgtMarker,
      SEC4_DATA.focalLength,
      5,
      true
    );

    const s4DomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
        varying vec3 vDir;
        void main(){
          float y = vDir.y;
          vec3 mid = vec3(0.227,0.216,0.231);
          vec3 top = vec3(0.373,0.357,0.376);
          vec3 bot = vec3(0.110,0.102,0.110);
          vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.8, y)) : mix(mid, bot, smoothstep(0.0, 0.6, -y));
          c += vec3(0.227,0.220,0.235) * pow(max(dot(vDir, normalize(vec3(0.2, 0.35, 1.0))), 0.0), 4.0);
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    const s4Dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), s4DomeMat);
    scene4.add(s4Dome);

    const motes4 = createSoftParticles({
      count: 3000,
      xRange: [-8, 8],
      yRange: [-12, 0],
      zRange: [-6, 62],
      sizeMin: 0.01,
      sizeMax: 0.035,
      opacity: 0.32,
      soft: 0.6,
    });
    scene4.add(motes4.points);

    // 130 wind lines along +Z
    const windPos = new Float32Array(130 * 6);
    for (let i = 0; i < 130; i += 1) {
      const wx = (Math.random() - 0.5) * 16;
      const wy = -12 + Math.random() * 12;
      const wz = -4 + Math.random() * 68;
      const len = 1.5 + Math.random() * 3.5;
      windPos[i * 6] = wx;
      windPos[i * 6 + 1] = wy;
      windPos[i * 6 + 2] = wz;
      windPos[i * 6 + 3] = wx;
      windPos[i * 6 + 4] = wy;
      windPos[i * 6 + 5] = wz + len;
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute("position", new THREE.BufferAttribute(windPos, 3));
    const windMat = new THREE.LineBasicMaterial({
      color: 0xd3d5db,
      transparent: true,
      opacity: 0,
    });
    const windLines = new THREE.LineSegments(windGeo, windMat);
    scene4.add(windLines);

    // Section scroll states
    const secProgress = [0, 0, 0, 0];
    const transProgress = [0, 0, 0];
    const smooth0 = new THREE.Vector2(0, 0);
    const smooth1 = new THREE.Vector2(0, 0);
    const ptrNdc = new THREE.Vector2(0, 0);

    let moonSpin = 0;
    let moonDragVel = 0;
    let lastCamPath2 = 0;
    let moonDragging = false;
    let prevPtrX = 0;
    let prevFluidPtr = { x: 0.5, y: 0.5 };
    let fluidPending = { dx: 0, dy: 0, x: 0.5, y: 0.5, active: false };

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / vw) * 2 - 1;
      const ny = -(e.clientY / vh) * 2 + 1;
      ptrNdc.set(nx, ny);

      const fx = e.clientX / vw;
      const fy = 1 - e.clientY / vh;
      fluidPending = {
        dx: fx - prevFluidPtr.x,
        dy: fy - prevFluidPtr.y,
        x: fx,
        y: fy,
        active: true,
      };
      prevFluidPtr = { x: fx, y: fy };

      if (moonDragging) {
        moonDragVel += (e.clientX - prevPtrX) * 0.0004;
        prevPtrX = e.clientX;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      moonDragging = true;
      prevPtrX = e.clientX;
    };
    const onPointerUp = () => {
      moonDragging = false;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);

    const triggerBackExit = () => {
      if (!onBackRef.current || archiveTriggeredRef.current) return;
      archiveTriggeredRef.current = true;
      toggleSound(false);
      setFadingToArchive(true);
      window.setTimeout(() => {
        onBackRef.current?.();
      }, 480);
    };

    let backOverscroll = 0;

    // Custom Lenis-equivalent inertial wheel smooth scroller
    const maxScroll = () =>
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const onWheel = (e: WheelEvent) => {
      if (scrollLockedRef.current || reduced) return;
      e.preventDefault();
      if (smoothScrollTargetRef.current <= 2 && e.deltaY < 0 && onBackRef.current) {
        backOverscroll += Math.abs(e.deltaY);
        if (backOverscroll > 200) {
          triggerBackExit();
        }
        return;
      }
      backOverscroll = 0;
      smoothScrollTargetRef.current = Math.max(
        0,
        Math.min(maxScroll(), smoothScrollTargetRef.current + e.deltaY)
      );
    };
    window.addEventListener("wheel", onWheel, { passive: false });

    // Load remote textures and 3D bird GLBs with real progress
    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin("anonymous");
    const gltfLoader = new GLTFLoader();
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    let loadedCount = 0;
    const totalAssets = 8;
    const bumpLoad = () => {
      loadedCount += 1;
      if (!alive) return;
      setLoadPct(Math.round((loadedCount / totalAssets) * 100));
    };

    const loadTex = (url: string) =>
      new Promise<THREE.Texture | null>((resolve) => {
        texLoader.load(
          url,
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 4;
            bumpLoad();
            resolve(t);
          },
          undefined,
          () => {
            bumpLoad();
            resolve(null);
          }
        );
      });

    const loadGlb = (url: string) =>
      new Promise<{ geom: THREE.BufferGeometry; map: THREE.Texture | null } | null>(
        (resolve) => {
          gltfLoader.load(
            url,
            (gltf) => {
              let first: THREE.Mesh | null = null;
              gltf.scene.traverse((o) => {
                if (!first && (o as THREE.Mesh).isMesh) first = o as THREE.Mesh;
              });
              bumpLoad();
              if (!first) {
                resolve(null);
                return;
              }
              const mesh = first as THREE.Mesh;
              const mat = mesh.material as THREE.MeshStandardMaterial;
              const isOwl = url === SD_ASSETS.owl;
              resolve({
                geom: prepareBirdGeometry(mesh, isOwl),
                map: mat?.map ?? null,
              });
            },
            undefined,
            () => {
              bumpLoad();
              resolve(null);
            }
          );
        }
      );

    // Dynamic asset references populated after load
    let vortexLoop: THREE.CatmullRomCurve3 | null = null;
    let vortexBirds: THREE.InstancedMesh | null = null;
    const vortexMeta: { u0: number; speed: number; ox: number; oy: number; oz: number; sc: number }[] = [];

    let moonSphere: THREE.Mesh | null = null;
    const moonShoalMeshes: { mesh: THREE.InstancedMesh; path: THREE.CatmullRomCurve3; birds: { offN: number; offB: number; offT: number; jit: number; sc: number }[]; lapDur: number; idx: number }[] = [];

    const dawnFlocks: { mesh: THREE.InstancedMesh; path: THREE.CatmullRomCurve3; lapDur: number; offset: number }[] = [];
    let lakeMesh: THREE.Mesh | null = null;

    let sec4Owls: THREE.InstancedMesh | null = null;
    let sec4OwlsMat: THREE.MeshLambertMaterial | null = null;
    let sec4Buntings: THREE.InstancedMesh | null = null;
    let sec4BuntingsMat: THREE.MeshLambertMaterial | null = null;
    let sec4Geese: THREE.InstancedMesh | null = null;
    let sec4GeeseMat: THREE.MeshLambertMaterial | null = null;
    const sec4Sprites: { sprite: THREE.Sprite; baseY: number; rotVel: number }[] = [];
    let lensSprite: THREE.Sprite | null = null;

    const dummyMat = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();
    const tmpZ = new THREE.Vector3();
    const tmpY = new THREE.Vector3();
    const tmpUp = new THREE.Vector3(0, 1, 0);
    const tmpBasis = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();
    const owlFlipQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

    // UI Timeline helper for standard blocks
    const setBlockVis = (
      el: HTMLDivElement | null,
      camP: number,
      s: number,
      inT: number,
      vis: number,
      outT: number
    ) => {
      if (!el) return;
      let op = 0;
      let y = 0;
      if (camP >= s - inT && camP < s) {
        const t = (camP - (s - inT)) / inT;
        op = t;
        y = (1 - t) * 28;
      } else if (camP >= s && camP <= s + vis) {
        op = 1;
        y = 0;
      } else if (camP > s + vis && camP <= s + vis + outT) {
        const t = (camP - (s + vis)) / outT;
        op = 1 - t;
        y = -t * 18;
      }
      el.style.opacity = op.toFixed(3);
      el.style.visibility = op <= 0.01 ? "hidden" : "visible";
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    };

    const placeCamera = (
      cam: THREE.PerspectiveCamera,
      ctrl: CameraController,
      camP: number,
      timeSec: number
    ) => {
      ctrl.camTl.progress(camP);
      ctrl.tgtTl.progress(camP);

      const aspect = Math.max(vw / Math.max(1, vh), 1);
      cam.fov = (2 * Math.atan(50 / aspect / ctrl.camState.focal) * 180) / Math.PI;
      cam.aspect = vw / Math.max(1, vh);
      cam.updateProjectionMatrix();

      const p = ctrl.camPath.getPointAt(clamp01(ctrl.camState.path));
      const t = ctrl.tgtPath.getPointAt(clamp01(ctrl.camState.tgt));
      cam.position.copy(p);
      cam.lookAt(t);
      cam.translateX(ctrl.xTranslate);
      cam.translateY(ctrl.yTranslate);
      cam.translateZ(ctrl.zTranslate);

      if (!isTouch && !reduced) {
        if (ctrl.useBrownian) {
          const st = timeSec * 0.8;
          const bx = (Math.sin(st * 0.29) + Math.sin(st * 0.1 * 2.1)) * 0.041;
          const by = (Math.cos(st * 0.23) + Math.sin(st * 0.13)) * 0.041;
          const brx = Math.sin(st * 0.19) * 0.023;
          const bry = Math.cos(st * 0.17) * 0.023;
          cam.translateX(bx);
          cam.translateY(by);
          cam.rotateX(brx);
          cam.rotateY(bry);
        }
        cam.translateZ(-ctrl.zOffset);
        cam.rotateX(smooth0.y * 0.024);
        cam.rotateY(-smooth0.x * 0.024);
        cam.rotateZ((smooth0.x - smooth1.x) * -0.05);
        cam.translateZ(ctrl.zOffset);
      }
      cam.updateMatrixWorld();
    };

    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

    // ScrollTrigger Drivers
    const drivers: ScrollTrigger[] = [];

    const setupScrollTriggers = () => {
      const sEls = [sec1Ref.current, sec2Ref.current, sec3Ref.current, sec4Ref.current];
      const uEls = [ui1Ref.current, ui2Ref.current, ui3Ref.current, ui4Ref.current];
      const starts = ["top top", "top top+=35%", "top top+=35%", "top top+=100%"];
      const ends = ["bottom top-=35%", "bottom top-=35%", "bottom top-=120%", "bottom bottom"];

      sEls.forEach((el, idx) => {
        if (!el) return;
        const st = ScrollTrigger.create({
          trigger: el,
          start: starts[idx],
          end: ends[idx],
          scrub: 1.5,
          onUpdate: (self) => {
            secProgress[idx] = self.progress;
            const ui = uEls[idx];
            if (ui) {
              const show =
                idx === 3
                  ? self.progress >= 0.001
                  : self.progress >= 0.001 && self.progress <= 0.999;
              ui.style.visibility = show ? "visible" : "hidden";
              ui.style.opacity = show ? "1" : "0";
            }
          },
        });
        drivers.push(st);
      });

      // Transitions 1->2, 2->3, 3->4
      if (sec1Ref.current && sec2Ref.current) {
        drivers.push(
          ScrollTrigger.create({
            trigger: sec1Ref.current,
            endTrigger: sec2Ref.current,
            start: "bottom top+=75%",
            end: "top top-=75%",
            scrub: 1.5,
            onUpdate: (self) => {
              transProgress[0] = self.progress;
            },
          })
        );
      }
      if (sec2Ref.current && sec3Ref.current) {
        drivers.push(
          ScrollTrigger.create({
            trigger: sec2Ref.current,
            endTrigger: sec3Ref.current,
            start: "bottom top+=75%",
            end: "top top-=75%",
            scrub: 1.5,
            onUpdate: (self) => {
              transProgress[1] = self.progress;
            },
          })
        );
      }
      if (sec3Ref.current && sec4Ref.current) {
        const magTl = gsap.timeline({ paused: true });
        const magState = { p: 0 };
        const landscape = vw >= vh;
        const revealStop = landscape
          ? (vw / Math.max(1, vw) / 2) * 0.78
          : (vw / Math.max(1, vh) / 2) * 0.87;

        magTl.to(magState, { p: revealStop, duration: 0.33, ease: "sine.out" }, 0);
        if (magnifierRef.current) {
          magTl.to(
            magnifierRef.current,
            { autoAlpha: 1, duration: 0.1 },
            0
          );
          magTl.to(
            magnifierRef.current,
            { autoAlpha: 0, scale: 2, duration: 0.15, ease: "sine.in" },
            0.5
          );
        }
        if (magCrossRef.current) {
          magTl.fromTo(
            magCrossRef.current,
            { scale: 0, transformOrigin: "center" },
            { scale: 1, duration: 0.3 },
            0
          );
        }
        if (magR1Ref.current) {
          magTl.fromTo(
            magR1Ref.current,
            { rotate: 33, scale: 0, transformOrigin: "center" },
            { rotate: 0, scale: 1, duration: 0.35 },
            0
          );
        }
        if (magR2Ref.current) {
          magTl.fromTo(
            magR2Ref.current,
            { rotate: -33, scale: 0, transformOrigin: "center" },
            { rotate: 0, scale: 1, duration: 0.35 },
            0.05
          );
        }
        if (magLabelRef.current) {
          magTl.fromTo(
            magLabelRef.current,
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.1 },
            0.2
          );
          magTl.to(magLabelRef.current, { autoAlpha: 0, duration: 0.05 }, 0.5);
        }
        magTl.to(magState, { p: 1, duration: 0.5, ease: "sine.in" }, 0.5);

        drivers.push(
          ScrollTrigger.create({
            trigger: sec3Ref.current,
            endTrigger: sec4Ref.current,
            start: "bottom top+=120%",
            end: "top top-=100%",
            scrub: 1.5,
            onUpdate: (self) => {
              magTl.progress(self.progress);
              transProgress[2] = magState.p;
            },
          })
        );
      }
    };

    const introState = { landingProgress: 0 };

    // Load all 4 textures and 4 GLB models in parallel
    Promise.all([
      loadTex(SD_ASSETS.skyTex),
      loadTex(SD_ASSETS.moonTex),
      loadTex(SD_ASSETS.dawnTex),
      loadTex(SD_ASSETS.crystalTex),
      loadGlb(SD_ASSETS.gooseVortex),
      loadGlb(SD_ASSETS.gooseLow),
      loadGlb(SD_ASSETS.bunting),
      loadGlb(SD_ASSETS.owl),
    ]).then(([skyTex, moonTex, dawnTex, crystalTex, gVortex, gLow, gBunt, gOwl]) => {
      if (!alive) return;

      // Setup Section 1 Sky Disc + Vortex
      if (skyTex) {
        skyTex.wrapS = THREE.MirroredRepeatWrapping;
        skyTex.wrapT = THREE.MirroredRepeatWrapping;
      }
      const skyDiscMat = new THREE.ShaderMaterial({
        fog: false,
        uniforms: { uTex: { value: skyTex }, uTime },
        vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader: `
          uniform sampler2D uTex;uniform float uTime;varying vec2 vUv;
          void main(){
            vec2 c = (vUv - 0.5) / 0.13;
            float r = length(c);
            float a = uTime * 0.01;
            mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
            vec2 suv = (rot * c * 0.42) + 0.5;
            vec3 sky = texture2D(uTex, suv).rgb;
            vec3 col = pow(sky, vec3(1.3)) * 0.8;
            col = mix(col, vec3(0.13, 0.125, 0.135), smoothstep(0.35, 1.25, r) * 0.85);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const skyDisc = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), skyDiscMat);
      skyDisc.rotation.x = Math.PI / 2;
      skyDisc.renderOrder = -1;
      scene1.add(skyDisc);

      if (gVortex) {
        const ringPts: THREE.Vector3[] = [];
        const [cx, cy, cz] = SEC1_DATA.shoalCenter;
        for (let i = 0; i < 8; i += 1) {
          const ang = (i / 8) * Math.PI * 2;
          ringPts.push(new THREE.Vector3(cx + Math.cos(ang) * 4.5, cy, cz + Math.sin(ang) * 4.5));
        }
        vortexLoop = new THREE.CatmullRomCurve3(ringPts, true, "catmullrom", 0.85);
        const vCount = isPhone ? 1000 : 2000;
        const vMat = createBirdMaterial(gVortex.map, 0.16, 13, uTime, 0x2a2a2e);
        vortexBirds = createInstancedBirds(gVortex.geom, vMat, vCount);
        for (let i = 0; i < vCount; i += 1) {
          vortexMeta.push({
            u0: Math.random(),
            speed: Math.max(0.5, Math.min(1, Math.random())),
            ox: (Math.random() - 0.5) * 2,
            oy: (Math.random() - 0.5) * 6,
            oz: (Math.random() - 0.5) * 2,
            sc: (0.3 + Math.random() * 0.7) * 0.78,
          });
        }
        scene1.add(vortexBirds);
      }

      // Setup Section 2 Moon & 3 Shoals
      moonSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.355, 96, 64),
        new THREE.MeshStandardMaterial({
          map: moonTex,
          roughness: 1,
          metalness: 0,
          emissive: 0xffffff,
          emissiveMap: moonTex,
          emissiveIntensity: 0.38,
        })
      );
      moonGroup.add(moonSphere);

      if (gLow) {
        const shoalPaths = [SEC2_DATA.shoal1, SEC2_DATA.shoal2, SEC2_DATA.shoal3];
        shoalPaths.forEach((pts, sIdx) => {
          const curve = new THREE.CatmullRomCurve3(
            pts.map((p) => new THREE.Vector3(...p)),
            false,
            "centripetal"
          );
          const sMat = createBirdMaterial(gLow.map, 0.14, 11, uTime);
          const mesh = createInstancedBirds(gLow.geom.clone(), sMat, 50);
          const birds = Array.from({ length: 50 }, () => ({
            offN: (Math.random() - 0.5) * 1.0,
            offB: (Math.random() - 0.5) * 0.7,
            offT: (Math.random() - 0.5) * 1.2,
            jit: (Math.random() - 0.5) * 0.12,
            sc: 0.22 + Math.random() * 0.12,
          }));
          scene2.add(mesh);
          moonShoalMeshes.push({
            mesh,
            path: curve,
            birds,
            lapDur: 16 + Math.random() * 6,
            idx: sIdx,
          });
        });
      }

      // Setup Section 3 Dawn Dome, Frozen Lake & Flocks
      if (dawnTex) {
        dawnTex.wrapS = THREE.MirroredRepeatWrapping;
      }
      const s3DomeMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uDawn: { value: dawnTex }, uSun },
        vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader: `
          uniform sampler2D uDawn;uniform float uSun;varying vec3 vDir;
          vec3 domeCol(vec3 dir, float sunK) {
            float el = asin(clamp(dir.y, -1.0, 1.0));
            float az = atan(dir.x, dir.z);
            float v = clamp((el - radians(-6.0)) / (radians(28.0) - radians(-6.0)), 0.0, 1.0);
            float u = 0.5 + az / 2.3;
            u = abs(fract(u * 0.5) * 2.0 - 1.0);
            u = 0.15 + u * 0.7;
            vec3 img = texture2D(uDawn, vec2(u, mix(0.6, 0.95, v))).rgb;
            img = mix(img, vec3(0.3, 0.29, 0.31), smoothstep(radians(24.0), radians(55.0), el));
            vec3 sunDir = normalize(vec3(0.0, mix(-0.02, 0.06, uSun), 1.0));
            float s = max(dot(dir, sunDir), 0.0);
            img += vec3(1.0, 0.97, 0.92) * (pow(s, 900.0) * 1.6 * sunK + pow(s, 60.0) * 0.25 + pow(s, 8.0) * 0.1) * mix(0.55, 1.0, uSun);
            return img * mix(0.78, 1.0, uSun);
          }
          void main(){
            gl_FragColor = vec4(domeCol(normalize(vDir), 1.0), 1.0);
          }
        `,
      });
      scene3.add(new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 24), s3DomeMat));

      const lakeMat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uDawn: { value: dawnTex }, uSky: { value: skyTex }, uSun },
        vertexShader: `varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.0);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `
          uniform sampler2D uDawn;uniform sampler2D uSky;uniform float uSun;varying vec3 vWorld;
          vec3 domeCol(vec3 dir) {
            float el = asin(clamp(dir.y, -1.0, 1.0));
            float az = atan(dir.x, dir.z);
            float v = clamp((el - radians(-6.0)) / (radians(28.0) - radians(-6.0)), 0.0, 1.0);
            float u = 0.5 + az / 2.3;
            u = abs(fract(u * 0.5) * 2.0 - 1.0);
            u = 0.15 + u * 0.7;
            vec3 img = texture2D(uDawn, vec2(u, mix(0.6, 0.95, v))).rgb;
            return img * mix(0.78, 1.0, uSun);
          }
          void main(){
            float n1 = texture2D(uSky, vWorld.xz * 0.004).r;
            float n2 = texture2D(uSky, vWorld.xz * 0.021 + 0.3).r;
            float n3 = texture2D(uSky, vWorld.xz * 0.09).r;
            vec3 base = mix(vec3(0.43,0.43,0.46), vec3(0.78,0.78,0.8), n1 * 0.6 + n2 * 0.4);
            float cracks = smoothstep(0.02, 0.0, abs(n2 - 0.52)) * 0.5 + smoothstep(0.015, 0.0, abs(n3 - 0.5)) * 0.25;
            base = mix(base, vec3(0.93, 0.94, 0.96), cracks);
            vec3 V = normalize(cameraPosition - vWorld);
            float dist = length(cameraPosition - vWorld);
            if (cameraPosition.y >= 0.0) {
              vec3 refl = domeCol(normalize(reflect(-V, vec3(0.0, 1.0, 0.0)) + vec3((n2 - 0.5) * 0.06, 0.0, (n3 - 0.5) * 0.06)));
              float fres = 0.25 + 0.75 * pow(1.0 - max(V.y, 0.0), 5.0);
              vec3 col = mix(base, refl, fres * 0.8);
              col = mix(col, domeCol(normalize(vec3(-V.x, -0.02, -V.z))), smoothstep(250.0, 1400.0, dist));
              gl_FragColor = vec4(col, 1.0);
            } else {
              float up = pow(max(-V.y, 0.0), 1.2);
              vec3 col = mix(vec3(0.16,0.155,0.165), vec3(0.72,0.72,0.75) * (0.7 + 0.5 * n2), up);
              col = mix(col, vec3(0.92,0.93,0.95), cracks * 0.6);
              col = mix(col, vec3(0.12,0.115,0.125), smoothstep(10.0, 120.0, dist));
              gl_FragColor = vec4(col, 1.0);
            }
          }
        `,
      });
      lakeMesh = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), lakeMat);
      lakeMesh.rotation.x = -Math.PI / 2;
      scene3.add(lakeMesh);

      if (gLow) {
        [SEC3_DATA.flock1, SEC3_DATA.flock2].forEach((pts, idx) => {
          const path = new THREE.CatmullRomCurve3(
            pts.map((p) => new THREE.Vector3(...p)),
            true,
            "centripetal"
          );
          const fMat = createBirdMaterial(gLow.map, 0.14, 10, uTime);
          const mesh = createInstancedBirds(gLow.geom.clone(), fMat, 11);
          scene3.add(mesh);
          dawnFlocks.push({
            mesh,
            path,
            lapDur: idx === 0 ? 55 : 70,
            offset: idx === 1 ? 0.5 : 0,
          });
        });
      }

      // Setup Section 4 Clouds, Crystal Sprites & Staggered Bird Groups
      const cloudMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: { uSky: { value: skyTex }, uTime },
        vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader: `
          uniform sampler2D uSky;uniform float uTime;varying vec3 vDir;
          void main(){
            vec2 uv = vDir.xz / (abs(vDir.y) + 0.35) * 0.35 + 0.5 + vec2(uTime * 0.002, 0.0);
            vec3 col = texture2D(uSky, uv).rgb * 0.62;
            float a = smoothstep(-0.05, 0.25, vDir.y) * 0.55 + smoothstep(0.05, -0.35, vDir.y) * 0.25;
            gl_FragColor = vec4(col, a);
          }
        `,
      });
      scene4.add(new THREE.Mesh(new THREE.SphereGeometry(800, 32, 24), cloudMat));

      if (crystalTex) {
        const makeCrystalMat = (quad: number) => {
          const t = crystalTex.clone();
          t.needsUpdate = true;
          t.repeat.set(0.5, 0.5);
          t.offset.set((quad % 2) * 0.5, Math.floor(quad / 2) * 0.5);
          return new THREE.SpriteMaterial({
            map: t,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
        };

        const heroCrystal = new THREE.Sprite(makeCrystalMat(0));
        heroCrystal.position.set(0, -6, 39.6839);
        heroCrystal.scale.set(2.6, 2.6, 1);
        scene4.add(heroCrystal);
        sec4Sprites.push({ sprite: heroCrystal, baseY: -6, rotVel: 0.08 });

        for (let i = 0; i < 46; i += 1) {
          const z = 30 + Math.random() * 50;
          const ang = Math.random() * Math.PI * 2;
          const rad = (0.9 + Math.random() * 3.6) * ((z - 22) / 25);
          const sp = new THREE.Sprite(makeCrystalMat(i % 4));
          const y = -6 + Math.sin(ang) * rad * 0.7;
          sp.position.set(Math.cos(ang) * rad, y, z);
          const sc = 0.2 + Math.random() * 0.55;
          sp.scale.set(sc, sc, 1);
          scene4.add(sp);
          sec4Sprites.push({
            sprite: sp,
            baseY: y,
            rotVel: (Math.random() - 0.5) * 0.3,
          });
        }

        lensSprite = new THREE.Sprite(makeCrystalMat(1));
        const hh = (9 * 50) / Math.max(vw / Math.max(1, vh), 1) / 80;
        const hw = hh * (vw / Math.max(1, vh));
        lensSprite.position.set(-(0.25 * 2 - 1) * hw, -6 + (0.25 * 2 - 1) * hh, 55.14 - 9);
        lensSprite.scale.set(1.9, 1.9, 1);
        scene4.add(lensSprite);
      }

      const placeExported = (
        mesh: THREE.InstancedMesh,
        list: ExportedInstance[],
        extraScale: number,
        flipY: boolean,
        tSec: number,
        glide: number
      ) => {
        for (let i = 0; i < list.length; i += 1) {
          const [x, y, z, qx, qy, qz, qw, sc] = list[i];
          tmpPos.set(x, y, z);
          tmpQuat.set(qx, qy, qz, qw);
          if (flipY) tmpQuat.multiply(owlFlipQ);
          const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(tmpQuat);
          tmpPos.addScaledVector(forward, Math.sin(tSec * 0.35 + i * 1.7) * glide);
          tmpPos.y += Math.sin(tSec * 0.6 + i * 3.4) * glide * 0.4;
          tmpScale.setScalar(sc * extraScale);
          dummyMat.compose(tmpPos, tmpQuat, tmpScale);
          mesh.setMatrixAt(i, dummyMat);
        }
        mesh.instanceMatrix.needsUpdate = true;
      };

      if (gOwl) {
        sec4OwlsMat = createBirdMaterial(gOwl.map, 0.035, 2.2, uTime);
        sec4Owls = createInstancedBirds(gOwl.geom, sec4OwlsMat, SEC4_DATA.owls.length);
        placeExported(sec4Owls, SEC4_DATA.owls, 14, true, 0, 0.25);
        scene4.add(sec4Owls);
      }
      if (gBunt) {
        sec4BuntingsMat = createBirdMaterial(gBunt.map, 0.2, 24, uTime);
        sec4Buntings = createInstancedBirds(gBunt.geom, sec4BuntingsMat, SEC4_DATA.buntings.length);
        placeExported(sec4Buntings, SEC4_DATA.buntings, 1.7, true, 0, 0.12);
        scene4.add(sec4Buntings);
      }
      if (gLow) {
        sec4GeeseMat = createBirdMaterial(gLow.map, 0.13, 10, uTime);
        sec4Geese = createInstancedBirds(gLow.geom.clone(), sec4GeeseMat, SEC4_DATA.geese.length);
        placeExported(sec4Geese, SEC4_DATA.geese, 0.33, false, 0, 0.2);
        scene4.add(sec4Geese);
      }

      setupScrollTriggers();
      setLoaderDone(true);

      if (initialScrollRatio > 0) {
        const startY = Math.round(maxScroll() * initialScrollRatio);
        window.scrollTo(0, startY);
        smoothScrollTargetRef.current = startY;
        smoothScrollCurrentRef.current = startY;
        scrollLockedRef.current = false;
        ctrl1.zTranslate = 0;
        introState.landingProgress = 0.5;
        ScrollTrigger.update();
      } else if (reduced) {
        ctrl1.zTranslate = 0;
        introState.landingProgress = 0.5;
        scrollLockedRef.current = false;
      } else {
        gsap.to(ctrl1, { zTranslate: 0, duration: 3, ease: "expo.out" });
        gsap.to(introState, {
          landingProgress: 0.5,
          duration: 2.5,
          delay: 0.5,
          ease: "expo.out",
        });
        window.setTimeout(() => {
          if (alive) scrollLockedRef.current = false;
        }, 2000);
        if (scrollPromptRef.current) {
          gsap.fromTo(
            scrollPromptRef.current,
            { y: "4rem", autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 1.5, delay: 3, ease: "expo.out" }
          );
        }
      }

      // Main GSAP Ticker Loop
      gsap.ticker.lagSmoothing(0);
      let lastTick = performance.now();

      const onTick = (timeSec: number) => {
        if (!alive) return;
        const now = performance.now();
        const dtMs = Math.min(50, now - lastTick);
        lastTick = now;
        const dt = dtMs * 0.001;
        uTime.value = timeSec;

        // Smooth wheel interpolation
        if (!scrollLockedRef.current && Math.abs(smoothScrollTargetRef.current - smoothScrollCurrentRef.current) > 0.2) {
          smoothScrollCurrentRef.current +=
            (smoothScrollTargetRef.current - smoothScrollCurrentRef.current) *
            (1 - Math.exp(-dt * 4.5));
          window.scrollTo(0, smoothScrollCurrentRef.current);
          ScrollTrigger.update();
        }

        // Pointer parallax smoothing
        const f0 = Math.min(1, 0.032 * (dtMs / 16));
        const f1 = Math.min(1, 0.025 * (dtMs / 16));
        smooth0.lerp(ptrNdc, f0);
        smooth1.lerp(ptrNdc, f1);

        // Update Fluid Pass
        if (fluidPending.active) {
          fluidPending.active = false;
          splatMat.uniforms.uVel.value = velA.texture;
          splatMat.uniforms.uPoint.value.set(fluidPending.x, fluidPending.y);
          splatMat.uniforms.uForce.value.set(
            fluidPending.dx * 500,
            fluidPending.dy * 500
          );
          quadMesh.material = splatMat;
          renderer.setRenderTarget(velB);
          renderer.render(quadScene, quadCam);
          [velA, velB] = [velB, velA];
        }
        advectMat.uniforms.uVel.value = velA.texture;
        advectMat.uniforms.uDt.value = dt;
        quadMesh.material = advectMat;
        renderer.setRenderTarget(velB);
        renderer.render(quadScene, quadCam);
        [velA, velB] = [velB, velA];

        divMat.uniforms.uVel.value = velA.texture;
        quadMesh.material = divMat;
        renderer.setRenderTarget(divRT);
        renderer.render(quadScene, quadCam);

        for (let i = 0; i < 12; i += 1) {
          jacobiMat.uniforms.uPress.value = pressA.texture;
          jacobiMat.uniforms.uDiv.value = divRT.texture;
          quadMesh.material = jacobiMat;
          renderer.setRenderTarget(pressB);
          renderer.render(quadScene, quadCam);
          [pressA, pressB] = [pressB, pressA];
        }

        const camP1 = secProgress[0] * 0.6;
        const camP2 = secProgress[1] * 0.82;
        const camP3 = secProgress[2] * 1.0;
        const camP4 = secProgress[3] * 0.99;

        // UI scroll choreography
        if (secProgress[0] < 0.01) {
          setBlockVis(blkLandingRef.current, introState.landingProgress, 0.5, 0.5, 0.5, 0.5);
        } else {
          setBlockVis(blkLandingRef.current, camP1, 0, 0.1, 0.15, 0.12);
        }
        setBlockVis(blkIntroRef.current, camP1, 0.3686, 0.14, 0.12, 0.12);
        if (scrollPromptRef.current && secProgress[0] > 0.2) {
          scrollPromptRef.current.style.opacity = String(
            Math.max(0, 1 - (secProgress[0] - 0.2) * 4)
          );
        }

        setBlockVis(blkProjRef.current, camP2, 0.0818, 0.05, 0.08, 0.06);
        setBlockVis(blkFlyRef.current, camP2, 0.7162, 0.1, 0.08, 0.06);

        setBlockVis(blkIceCapRef.current, camP3, 0.2892, 0.16, 0.16, 0.2);
        setBlockVis(blkIceStdRef.current, camP3, 0.8273, 0.1, 0.08, 0.08);

        setBlockVis(blkFormRef.current, camP4, 0.6809, 0.05, 0.08, 0.05);
        if (blkCloseRef.current) {
          const cOp = clamp01((camP4 - 0.86) / 0.06);
          blkCloseRef.current.style.opacity = cOp.toFixed(3);
          blkCloseRef.current.style.visibility = cOp > 0.01 ? "visible" : "hidden";
        }

        // Smoothly fade out to the Scientific Archive once visitor reaches end of Section 4
        if (secProgress[3] >= 0.985 && !archiveTriggeredRef.current) {
          triggerSmoothExitToArchive();
        }

        // Determine active transitions vs single scene
        const t12 = transProgress[0];
        const t23 = transProgress[1];
        const t34 = transProgress[2];

        const need1 = t12 < 0.999 && secProgress[1] < 0.1;
        const need2 = (t12 > 0.001 && t23 < 0.999) || (secProgress[1] > 0 && t23 <= 0.001);
        const need3 = (t23 > 0.001 && t34 < 0.999) || (secProgress[2] > 0 && t34 <= 0.001);
        const need4 = t34 > 0.001 || secProgress[3] > 0;

        // Animate Scene 1
        if (need1) {
          placeCamera(cam1, ctrl1, camP1, timeSec);
          snow1.uniforms.uTime.value = timeSec;
          snow1.uniforms.uVH.value = vh * dpr;
          if (vortexBirds && vortexLoop) {
            for (let i = 0; i < vortexMeta.length; i += 1) {
              const m = vortexMeta[i];
              const u = (m.u0 + timeSec * 0.1 * m.speed) % 1;
              vortexLoop.getPointAt(u, tmpPos);
              vortexLoop.getTangentAt(u, tmpTan);
              tmpZ.crossVectors(tmpTan, tmpUp).normalize();
              tmpY.crossVectors(tmpZ, tmpTan).normalize();
              tmpPos.addScaledVector(tmpZ, m.ox);
              tmpPos.y += m.oy;
              tmpPos.addScaledVector(tmpTan, m.oz);
              tmpBasis.makeBasis(tmpTan, tmpY, tmpZ);
              tmpQuat.setFromRotationMatrix(tmpBasis);
              tmpScale.setScalar(m.sc);
              dummyMat.compose(tmpPos, tmpQuat, tmpScale);
              vortexBirds.setMatrixAt(i, dummyMat);
            }
            vortexBirds.instanceMatrix.needsUpdate = true;
          }
        }

        // Animate Scene 2
        if (need2) {
          ctrl2.zTranslate = 2.5 * (1 - clamp01(secProgress[1] / 0.3));
          placeCamera(cam2, ctrl2, camP2, timeSec);
          s2Dome.position.copy(cam2.position);
          moonGlow.lookAt(cam2.position);

          const dCam = Math.abs(camP2 - lastCamPath2);
          lastCamPath2 = camP2;
          moonSpin +=
            1e-4 * Math.PI * 2 * Math.min(1 + dCam * 3000, 13.043) * (dtMs / 16) +
            moonDragVel;
          moonDragVel *= 0.92;
          if (moonSphere) moonSphere.rotation.y = moonSpin;

          bokeh2.uniforms.uTime.value = timeSec;
          bokeh2.uniforms.uVH.value = vh * dpr;
          dust2.uniforms.uTime.value = timeSec;
          dust2.uniforms.uVH.value = vh * dpr;

          for (const sh of moonShoalMeshes) {
            const baseU = (timeSec / sh.lapDur + sh.idx * 0.33) % 1;
            for (let i = 0; i < sh.birds.length; i += 1) {
              const b = sh.birds[i];
              const u = clamp01(baseU + b.jit);
              sh.path.getPointAt(u, tmpPos);
              sh.path.getTangentAt(u, tmpTan);
              tmpZ.crossVectors(tmpTan, tmpUp).normalize();
              tmpY.crossVectors(tmpZ, tmpTan).normalize();
              tmpPos.addScaledVector(tmpZ, b.offN);
              tmpPos.addScaledVector(tmpY, b.offB);
              tmpPos.addScaledVector(tmpTan, b.offT);
              const edgeFade = Math.min(1, u / 0.08) * Math.min(1, (1 - u) / 0.08);
              tmpBasis.makeBasis(tmpTan, tmpY, tmpZ);
              tmpQuat.setFromRotationMatrix(tmpBasis);
              tmpScale.setScalar(b.sc * edgeFade);
              dummyMat.compose(tmpPos, tmpQuat, tmpScale);
              sh.mesh.setMatrixAt(i, dummyMat);
            }
            sh.mesh.instanceMatrix.needsUpdate = true;
          }
        }

        // Animate Scene 3
        if (need3) {
          uSun.value = clamp01(camP3 / 0.7);
          placeCamera(cam3, ctrl3, camP3, timeSec);
          const aboveIce = cam3.position.y >= 0;
          snow3.points.visible = cam3.position.y >= -2;
          sunBillboard.visible = aboveIce;
          if (aboveIce) {
            const sDir = new THREE.Vector3(0, -0.02 + 0.08 * uSun.value, 1).normalize();
            sunBillboard.position.copy(cam3.position).addScaledVector(sDir, 1400);
            sunBillboard.lookAt(cam3.position);
          }
          iceCrystals3.uniforms.uTime.value = timeSec;
          iceCrystals3.uniforms.uVH.value = vh * dpr;
          snow3.uniforms.uTime.value = timeSec;
          snow3.uniforms.uVH.value = vh * dpr;

          for (const fl of dawnFlocks) {
            const baseU = (timeSec / fl.lapDur + fl.offset) % 1;
            for (let i = 0; i < 11; i += 1) {
              const rank = Math.ceil(i / 2);
              const side = i === 0 ? 0 : i % 2 === 1 ? 1 : -1;
              const u = (((baseU - rank * 0.015) % 1) + 1) % 1;
              fl.path.getPointAt(u, tmpPos);
              fl.path.getTangentAt(u, tmpTan);
              tmpZ.crossVectors(tmpTan, tmpUp).normalize();
              tmpY.crossVectors(tmpZ, tmpTan).normalize();
              tmpPos.addScaledVector(tmpTan, -rank * 1.5);
              tmpPos.addScaledVector(tmpZ, side * rank * 1.6);
              tmpBasis.makeBasis(tmpTan, tmpY, tmpZ);
              tmpQuat.setFromRotationMatrix(tmpBasis);
              tmpScale.setScalar(1.55);
              dummyMat.compose(tmpPos, tmpQuat, tmpScale);
              fl.mesh.setMatrixAt(i, dummyMat);
            }
            fl.mesh.instanceMatrix.needsUpdate = true;
          }
        }

        // Animate Scene 4
        if (need4) {
          placeCamera(cam4, ctrl4, camP4, timeSec);
          s4Dome.position.copy(cam4.position);
          motes4.uniforms.uTime.value = timeSec;
          motes4.uniforms.uVH.value = vh * dpr;

          const rPart = Math.sin(clamp01((camP4 - 0.37) / 0.08) * (Math.PI / 2));
          const rBunt = Math.sin(clamp01((camP4 - 0.42) / 0.08) * (Math.PI / 2));
          const rGeese = Math.sin(clamp01((camP4 - 0.62) / 0.08) * (Math.PI / 2));
          const rOwls = Math.sin(clamp01((camP4 - 0.78) / 0.08) * (Math.PI / 2));

          motes4.uniforms.uOpacity.value = 0.32 * rPart;
          windMat.opacity = 0.12 * rPart;
          windLines.position.z = -((timeSec * 0.8) % 8);

          for (const sp of sec4Sprites) {
            sp.sprite.material.rotation += sp.rotVel * dt;
            sp.sprite.position.y = sp.baseY + Math.sin(timeSec * 0.4 + sp.baseY) * 0.1;
          }

          if (sec4Buntings && sec4BuntingsMat) {
            sec4BuntingsMat.opacity = rBunt;
            sec4BuntingsMat.depthWrite = rBunt > 0.98;
            placeExported(sec4Buntings, SEC4_DATA.buntings, 1.7, true, timeSec, 0.12);
          }
          if (sec4Geese && sec4GeeseMat) {
            sec4GeeseMat.opacity = rGeese;
            sec4GeeseMat.depthWrite = rGeese > 0.98;
            placeExported(sec4Geese, SEC4_DATA.geese, 0.33, false, timeSec, 0.2);
          }
          if (sec4Owls && sec4OwlsMat) {
            sec4OwlsMat.opacity = rOwls;
            sec4OwlsMat.depthWrite = rOwls > 0.98;
            placeExported(sec4Owls, SEC4_DATA.owls, 14, true, timeSec, 0.25);
          }
        }

        // Render active scene or mid-transition pair + final post-processing pass
        let sourceTex: THREE.Texture = rtA.texture;
        let vig = 0.2;

        if (t12 > 0.001 && t12 < 0.999) {
          renderer.setRenderTarget(rtA);
          renderer.render(scene1, cam1);
          renderer.setRenderTarget(rtB);
          renderer.render(scene2, cam2);
          circleTransMat.uniforms.uFrom.value = rtA.texture;
          circleTransMat.uniforms.uTo.value = rtB.texture;
          circleTransMat.uniforms.uProgress.value = t12;
          quadMesh.material = circleTransMat;
          renderer.setRenderTarget(rtComp);
          renderer.render(quadScene, quadCam);
          sourceTex = rtComp.texture;
          vig = 0.2 * t12;
        } else if (t23 > 0.001 && t23 < 0.999) {
          renderer.setRenderTarget(rtA);
          renderer.render(scene2, cam2);
          renderer.setRenderTarget(rtB);
          renderer.render(scene3, cam3);
          wipeTransMat.uniforms.uFrom.value = rtA.texture;
          wipeTransMat.uniforms.uTo.value = rtB.texture;
          wipeTransMat.uniforms.uProgress.value = t23;
          quadMesh.material = wipeTransMat;
          renderer.setRenderTarget(rtComp);
          renderer.render(quadScene, quadCam);
          sourceTex = rtComp.texture;
          vig = 0.2 + 0.25 * t23;
        } else if (t34 > 0.001 && t34 < 0.999) {
          renderer.setRenderTarget(rtA);
          renderer.render(scene3, cam3);
          renderer.setRenderTarget(rtB);
          renderer.render(scene4, cam4);
          magTransMat.uniforms.uFrom.value = rtA.texture;
          magTransMat.uniforms.uTo.value = rtB.texture;
          magTransMat.uniforms.uProgress.value = t34;
          magTransMat.uniforms.uTime.value = timeSec;
          quadMesh.material = magTransMat;
          renderer.setRenderTarget(rtComp);
          renderer.render(quadScene, quadCam);
          sourceTex = rtComp.texture;
          vig = 0.45 + 0.1 * t34;
        } else if (need4) {
          renderer.setRenderTarget(rtA);
          renderer.render(scene4, cam4);
          sourceTex = rtA.texture;
          vig = 0.55;
        } else if (need3) {
          renderer.setRenderTarget(rtA);
          renderer.render(scene3, cam3);
          sourceTex = rtA.texture;
          vig = 0.45;
        } else if (need2) {
          renderer.setRenderTarget(rtA);
          renderer.render(scene2, cam2);
          sourceTex = rtA.texture;
          vig = 0.2;
        } else {
          renderer.setRenderTarget(rtA);
          renderer.render(scene1, cam1);
          sourceTex = rtA.texture;
          vig = 0.15;
        }

        finalMat.uniforms.uScene.value = sourceTex;
        finalMat.uniforms.uVel.value = velA.texture;
        finalMat.uniforms.uVignette.value = vig;
        finalMat.uniforms.uTime.value = timeSec;
        quadMesh.material = finalMat;
        renderer.setRenderTarget(null);
        renderer.render(quadScene, quadCam);
      };

      gsap.ticker.add(onTick);

      const onResize = () => {
        vw = window.innerWidth;
        vh = window.innerHeight;
        renderer.setSize(vw, vh, false);
        rtA.setSize(vw * dpr, vh * dpr);
        rtB.setSize(vw * dpr, vh * dpr);
        rtComp.setSize(vw * dpr, vh * dpr);
        circleTransMat.uniforms.uAspect.value = vw / vh;
        magTransMat.uniforms.uAspect.value = vw / vh;
        splatMat.uniforms.uAspect.value = vw / vh;
      };
      window.addEventListener("resize", onResize);

      return () => {
        gsap.ticker.remove(onTick);
        window.removeEventListener("resize", onResize);
      };
    });

    return () => {
      alive = false;
      for (const st of drivers) st.kill();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("wheel", onWheel);
      rtA.dispose();
      rtB.dispose();
      rtComp.dispose();
      velA.dispose();
      velB.dispose();
      divRT.dispose();
      pressA.dispose();
      pressB.dispose();
      quadGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      unlockUnsubRef.current?.();
      unlockUnsubRef.current = null;
      if (windAudioRef.current) {
        try {
          windAudioRef.current.src.stop();
          windAudioRef.current.lfo.stop();
          windAudioRef.current.gain.disconnect();
        } catch {
          // Ignore
        }
        windAudioRef.current = null;
      }
    };
  }, []);

  const dashOffset = 301.6 * (1 - loadPct / 100);

  return (
    <div ref={rootRef} className="sd-root">
      {/* Loader */}
      {!loaderDone && (
        <div
          className="sd-loader"
          onClick={() => toggleSound(true)}
          role="button"
          tabIndex={0}
          aria-label="Enable audio while loading"
        >
          <div className="sd-loader-ring">
            <svg viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="48"
                fill="none"
                stroke="rgba(238,239,242,0.18)"
                strokeWidth="1"
              />
              <circle
                cx="50"
                cy="50"
                r="48"
                fill="none"
                stroke="#eeeff2"
                strokeWidth="1"
                strokeDasharray="301.6"
                strokeDashoffset={dashOffset}
                style={{ transition: "stroke-dashoffset 0.3s ease-out" }}
              />
            </svg>
            <span className="sd-loader-pct">{loadPct}%</span>
          </div>
          <p className="sd-loader-audio">Click anywhere to enable audio</p>
        </div>
      )}

      {/* Fixed WebGL Canvas */}
      <div className="sd-canvas-wrap" ref={canvasHostRef} aria-hidden="true" />

      {/* Minimal Section Heading */}
      {loaderDone && (
        <header
          className={`pointer-events-none fixed left-6 top-[80px] z-20 transition-opacity duration-500 md:left-7 md:top-6 ${
            fadingToArchive ? "opacity-0" : "opacity-100"
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#141316]/60">
            2126 · Living Earth
          </p>
          <h1
            className="mt-1 font-display text-lg font-medium tracking-[-0.01em] text-[#141316]/90 sm:text-xl"
            style={{
              textShadow:
                "0 0 22px rgba(238, 239, 242, 0.85), 0 0 10px rgba(238, 239, 242, 0.65)",
            }}
          >
            Discoveries from 2126
          </h1>
        </header>
      )}

      {/* Minimal Bottom-Left Back Control */}
      {onBack && (
        <button
          type="button"
          onClick={() => {
            if (archiveTriggeredRef.current) return;
            archiveTriggeredRef.current = true;
            toggleSound(false);
            setFadingToArchive(true);
            window.setTimeout(onBack, 480);
          }}
          className="fixed bottom-6 left-7 z-30 cursor-pointer border-0 border-b border-[#141316]/35 bg-transparent pb-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#141316]/75 transition-colors hover:border-[#141316] hover:text-[#141316]"
        >
          ← Back
        </button>
      )}

      {/* Minimal Bottom-Right Sound Toggle Only (no left navbar/logo clutter) */}
      <button
        type="button"
        className="sd-sound-btn"
        data-on={soundOn}
        aria-label={soundOn ? "Mute wind audio" : "Enable wind audio"}
        onClick={() => toggleSound()}
      >
        <span />
        <span />
        <span />
        <span />
      </button>

      {/* Smooth Fade Curtain Into Record Archive */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-50 bg-[#0e0d0f] transition-opacity duration-1000 ease-in-out ${
          fadingToArchive ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Scroll Prompt */}
      <div ref={scrollPromptRef} className="sd-scroll-prompt">
        <span>Scroll to explore</span>
        <div className="sd-scroll-line" />
      </div>

      {/* Fixed UI Layer 1 */}
      <div
        ref={ui1Ref}
        className="sd-ui-layer"
        style={{ visibility: "visible", opacity: 1 }}
      >
        <div
          ref={blkLandingRef}
          className="sd-block"
          style={{ alignItems: "flex-end", paddingBottom: "20vh", textAlign: "center" }}
        >
          <div className="sd-block-inner">
            <p className="sd-kicker">2126 Discovery · Living Earth</p>
            <h2 className="sd-h2" style={{ fontSize: "5rem" }}>
              Ten thousand miles
              <br />
              on living currents
            </h2>
          </div>
        </div>

        <div
          ref={blkIntroRef}
          className="sd-block"
          style={{ alignItems: "flex-end", paddingBottom: "20vh", textAlign: "center", opacity: 0, visibility: "hidden" }}
        >
          <div className="sd-block-inner" style={{ maxWidth: "52rem" }}>
            <h2 className="sd-h2" style={{ fontSize: "3rem" }}>
              Between 2040 and 2126, Earth’s sky corridors reopened — and
              flocks returned in numbers vast enough to turn the clouds silver.
            </h2>
          </div>
        </div>
      </div>

      {/* Fixed UI Layer 2 */}
      <div ref={ui2Ref} className="sd-ui-layer">
        <div ref={blkProjRef} className="sd-block" style={{ textAlign: "center" }}>
          <div className="sd-block-inner">
            <p className="sd-kicker">Orbital Relay · 2095</p>
            <h2 className="sd-h2">
              Mare Tranquillitatis
              <br />
              Foundries
            </h2>
            <p className="sd-p" style={{ marginInline: "auto" }}>
              Heavy industry left the biosphere for lunar orbit, letting the
              planet cool and restore its great seasonal migrations.
            </p>
          </div>
        </div>

        <div
          ref={blkFlyRef}
          className="sd-block"
          style={{ justifyContent: "flex-start", paddingLeft: "9vw" }}
        >
          <div className="sd-block-inner">
            <h2 className="sd-h2">
              Three planetary
              <br />
              flyways restored
            </h2>
            <p className="sd-p">
              Autonomous atmospheric beacons tracked every corridor from the
              Arctic coast to the southern wetlands across a hundred years.
            </p>
          </div>
        </div>
      </div>

      {/* Fixed UI Layer 3 */}
      <div ref={ui3Ref} className="sd-ui-layer">
        <div
          ref={blkIceCapRef}
          className="sd-block"
          style={{ alignItems: "flex-start", paddingTop: "22vh", textAlign: "center" }}
        >
          <div className="sd-block-inner">
            <h2 className="sd-h2">
              What the ice
              <br />
              remembers
            </h2>
          </div>
        </div>

        <div
          ref={blkIceStdRef}
          className="sd-block"
          style={{ justifyContent: "flex-end", paddingRight: "10vw" }}
        >
          <div className="sd-block-inner">
            <h2 className="sd-h2">
              It starts with
              <br />
              ice crystals
            </h2>
            <p className="sd-p">
              Each winter the lake freezes in thin strata. The crystals preserve
              every atmospheric recovery signature between 2026 and 2126.
            </p>
          </div>
        </div>

        {/* 200x Magnifier */}
        <div ref={magnifierRef} className="sd-magnifier">
          <div className="sd-magnifier-ring-wrap">
            <svg viewBox="0 0 300 300" className="h-full w-full" fill="none" stroke="#141316">
              <g ref={magCrossRef}>
                <line x1="150" y1="118" x2="150" y2="132" strokeWidth="1" />
                <line x1="150" y1="168" x2="150" y2="182" strokeWidth="1" />
                <line x1="118" y1="150" x2="132" y2="150" strokeWidth="1" />
                <line x1="168" y1="150" x2="182" y2="150" strokeWidth="1" />
              </g>
              <circle
                ref={magR1Ref}
                cx="150"
                cy="150"
                r="149"
                strokeWidth="1"
                strokeDasharray="460 20 2 20"
              />
              <circle
                ref={magR2Ref}
                cx="150"
                cy="150"
                r="138"
                strokeWidth="0.7"
                opacity="0.6"
                strokeDasharray="2 6"
              />
            </svg>
            <div ref={magLabelRef} className="sd-magnifier-label">
              <span className="h-[0.45rem] w-[0.45rem] rounded-full bg-[#141316]" />
              <span>
                Ice crystals{" "}
                <span className="opacity-60">200x zoom</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Fixed UI Layer 4 */}
      <div ref={ui4Ref} className="sd-ui-layer">
        <div
          ref={blkFormRef}
          className="sd-block"
          style={{ justifyContent: "flex-end", paddingRight: "9vw" }}
        >
          <div className="sd-block-inner">
            <h2 className="sd-h2">
              Life returned in
              <br />
              perfect formation
            </h2>
            <p className="sd-p">
              Flying in a V saves each bird energy. They take turns at the
              front, crossing ten thousand miles of quiet sky.
            </p>
          </div>
        </div>

        <div
          ref={blkCloseRef}
          className="sd-block"
          style={{ alignItems: "flex-end", paddingBottom: "14vh", textAlign: "center" }}
        >
          <div className="sd-block-inner">
            <h2 className="sd-h2">
              Entering the 2126
              <br />
              Archive
            </h2>
          </div>
        </div>
      </div>

      {/* 2600vh Scroll Sections */}
      <div ref={sec1Ref} id="sky" style={{ height: "300vh" }} />
      <div ref={sec2Ref} id="birds" style={{ height: "700vh" }} />
      <div ref={sec3Ref} style={{ height: "600vh" }} />
      <div ref={sec4Ref} id="journey" style={{ height: "1000vh" }} />
    </div>
  );
}
