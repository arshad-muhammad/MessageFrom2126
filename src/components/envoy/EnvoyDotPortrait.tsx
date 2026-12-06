"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { prefersReducedMotion } from "@/animations/scroll";
import {
  ENVOY_BUST_FRAGMENT_SHADER,
  ENVOY_BUST_VERTEX_SHADER,
  ENVOY_DUST_COUNT,
  loadEnvoyDotData,
} from "@/lib/envoy-dots";

interface EnvoyDotPortraitProps {
  className?: string;
  cameraY?: number;
  lookAtY?: number;
  distanceFactor?: number;
  glitchLevel?: number;
  onReady?: () => void;
}

export function EnvoyDotPortrait({
  className = "",
  cameraY = -0.05,
  lookAtY = -0.1,
  distanceFactor = 5.4,
  glitchLevel = 0,
  onReady,
}: EnvoyDotPortraitProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const glitchRef = useRef(glitchLevel);
  const onReadyRef = useRef(onReady);
  glitchRef.current = glitchLevel;
  onReadyRef.current = onReady;

  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let alive = true;
    const reduced = prefersReducedMotion();

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: true,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    const uRingCenter = new THREE.Vector3(0, 0.05, 0);

    const updateSize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.position.set(
        0,
        cameraY,
        distanceFactor / Math.max(0.68, Math.min(1.15, camera.aspect))
      );
      camera.lookAt(0, lookAtY, 0);
      camera.updateProjectionMatrix();
    };
    updateSize();

    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    // Cursor light dot
    const lightGeom = new THREE.BufferGeometry();
    lightGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3)
    );
    const lightUniforms = {
      uPos: { value: new THREE.Vector3(-1.4, 1.2, 1.6) },
      uSize: { value: 18 * dpr },
      uOn: { value: 0 },
    };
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

    // Floating dust particles
    const dustPos = new Float32Array(ENVOY_DUST_COUNT * 3);
    const dustRand = new Float32Array(ENVOY_DUST_COUNT);
    for (let i = 0; i < ENVOY_DUST_COUNT; i += 1) {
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
      uOn: { value: 1 },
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
    const headCur = new THREE.Vector2(0, 0);
    const headTarget = new THREE.Vector2(0, 0);
    const lightCur = new THREE.Vector3(-1.4, 1.2, 1.6);
    const lightTarget = new THREE.Vector3(-1.4, 1.2, 1.6);

    let hasPointer = false;
    const ndc = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const lightPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.6);
    const planeHit = new THREE.Vector3();

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(lightPlane, planeHit)) {
        lightTarget.copy(planeHit);
        headTarget.set(0.42 * planeHit.x, 0.16 * planeHit.y);
      }
      hasPointer = true;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let assembleProgress = reduced ? 1 : 0;
    let rafId = 0;
    let lastMs = performance.now();
    const startMs = lastMs;

    const animate = (nowMs: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      const t = reduced ? 0 : (nowMs - startMs) / 1000;

      if (assembleProgress < 1) {
        assembleProgress = Math.min(1, assembleProgress + dt / 1.45);
      }

      if (bustUniforms) {
        bustUniforms.uAssemble.value = assembleProgress;
        bustUniforms.uTime.value = t;
        bustUniforms.uGlitch.value = glitchRef.current;

        const cycle = t % 4.5;
        if (!reduced && cycle <= 0.9) {
          const gf = cycle / 0.9;
          bustUniforms.uGlint.value =
            minNonBustX - 0.15 + gf * (maxNonBustX - minNonBustX + 0.3);
        } else {
          bustUniforms.uGlint.value = -9;
        }

        if (!hasPointer) {
          lightTarget.set(
            1.6 * Math.sin(0.45 * t),
            0.5 + 0.7 * Math.cos(0.33 * t),
            2.6
          );
          headTarget.set(0.28 * Math.sin(0.45 * t), 0.1 * Math.cos(0.33 * t));
        }

        lightCur.lerp(lightTarget, 1 - Math.exp(-dt * 4));
        headCur.lerp(headTarget, 1 - Math.exp(-dt * 3));

        lightUniforms.uOn.value = Math.min(1, assembleProgress * 1.4);
        lightUniforms.uPos.value.copy(lightCur);
        bustUniforms.uLight.value.copy(lightCur);
        bustUniforms.uHead.value.set(headCur.x, -headCur.y);
      }

      dustUniforms.uTime.value = t;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    (async () => {
      try {
        const dots = await loadEnvoyDotData();
        if (!alive) return;

        minNonBustX = dots.minNonBustX;
        maxNonBustX = dots.maxNonBustX;

        const geom = new THREE.BufferGeometry();
        geom.setAttribute("position", new THREE.BufferAttribute(dots.positions, 3));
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
          uRingRadius: { value: 0.9 },
          uInk: { value: new THREE.Color("#c9d4b8") },
          uBlue: { value: new THREE.Color("#7fa8a3") },
          uCream: { value: new THREE.Color("#f0e5c8") },
        };

        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: bustUniforms,
          vertexShader: ENVOY_BUST_VERTEX_SHADER,
          fragmentShader: ENVOY_BUST_FRAGMENT_SHADER,
        });

        bustPoints = new THREE.Points(geom, mat);
        bustPoints.frustumCulled = false;
        scene.add(bustPoints);
        setLoaded(true);
        onReadyRef.current?.();
        rafId = requestAnimationFrame(animate);
      } catch {
        // Ignore network/GLB failure gracefully
      }
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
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
  }, [cameraY, distanceFactor, lookAtY]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`relative h-full w-full transition-opacity duration-700 ${
        loaded ? "opacity-100" : "opacity-0"
      } ${className}`}
    />
  );
}
