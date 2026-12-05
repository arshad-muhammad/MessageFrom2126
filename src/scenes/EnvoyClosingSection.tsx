"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { prefersReducedMotion } from "@/animations/scroll";
import {
  ENVOY_BUST_FRAGMENT_SHADER,
  ENVOY_BUST_VERTEX_SHADER,
  ENVOY_DUST_COUNT,
  loadEnvoyDotData,
  pickEnvoyFemaleVoice,
} from "@/lib/envoy-dots";

interface EnvoyClosingSectionProps {
  visitorName?: string;
  variant?: "bridge" | "closing";
}

export function EnvoyClosingSection({
  visitorName = "Researcher",
  variant = "closing",
}: EnvoyClosingSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);

  const [inView, setInView] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [captionText, setCaptionText] = useState("");
  const [glitchActive, setGlitchActive] = useState(false);

  const glitchRef = useRef(0);
  const speechSessionRef = useRef(0);
  const spokeOnceRef = useRef(false);

  const speechLines = useMemo(
    () =>
      variant === "bridge"
        ? [
            `Now, ${visitorName}, you have seen our sky discoveries and all the images sent back from 2126.`,
            "With everything we preserved, here is what your generation can start building in 2026.",
          ]
        : [
            `So now, ${visitorName}, you have seen every discovery we sent back across the century.`,
            "Shift computing to optical hardware, restore the oceans before altering the sky, and measure every plan a hundred years forward.",
            "That is everything from us. Now go make a better world.",
          ],
    [variant, visitorName]
  );

  const speakLine = useCallback(
    (line: string, onDone?: () => void) => {
      setCaptionText(line);
      if (
        voiceMuted ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        if (onDone) window.setTimeout(onDone, 2600);
        return;
      }

      const synth = window.speechSynthesis;
      const utt = new SpeechSynthesisUtterance(line);
      const voice = pickEnvoyFemaleVoice();
      if (voice) utt.voice = voice;
      utt.rate = 0.96;
      utt.pitch = 1.08;
      utt.volume = 1;
      if (onDone) {
        utt.onend = () => onDone();
        utt.onerror = () => onDone();
      }
      synth.speak(utt);
    },
    [voiceMuted]
  );

  const speakClosingSpeech = useCallback(() => {
    const session = ++speechSessionRef.current;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    const step = (idx: number) => {
      if (speechSessionRef.current !== session || idx >= speechLines.length) {
        return;
      }
      if (idx === 1) {
        glitchRef.current = 0.7;
        setGlitchActive(true);
        window.setTimeout(() => {
          glitchRef.current = 0;
          setGlitchActive(false);
        }, 200);
      }
      speakLine(speechLines[idx], () => {
        if (speechSessionRef.current !== session) return;
        window.setTimeout(() => step(idx + 1), 320);
      });
    };

    step(0);
  }, [speechLines, speakLine]);

  // Observe when section enters or leaves viewport so speech never collides
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (visible) {
          setInView(true);
        } else {
          speechSessionRef.current += 1;
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
          }
        }
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Trigger closing speech once dots assemble in view
  useEffect(() => {
    if (!inView || spokeOnceRef.current) return;
    spokeOnceRef.current = true;
    const timer = window.setTimeout(() => {
      speakClosingSpeech();
    }, 1150);
    return () => {
      window.clearTimeout(timer);
    };
  }, [inView, speakClosingSpeech]);

  // Stop speech cleanly if section unmounts
  useEffect(() => {
    const sessionAtMount = speechSessionRef;
    return () => {
      sessionAtMount.current += 1;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Render the 66,000-dot bust inside section
  useEffect(() => {
    const container = canvasHostRef.current;
    const sectionEl = sectionRef.current;
    if (!container || !sectionEl) return;

    let alive = true;
    const reduced = prefersReducedMotion();
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    const uRingCenter = new THREE.Vector3();

    const updateSize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.set(0, -0.06, 5.75 / Math.max(0.65, Math.min(1, camera.aspect)));
      camera.lookAt(0, -0.12, 0);
      camera.updateProjectionMatrix();
      uRingCenter.set(0, 0.05, 0);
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

    // Dust particles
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
    window.addEventListener("pointermove", onPointerMove);

    let visibleFlag = false;
    let assembleProgress = reduced ? 1 : 0;
    const io = new IntersectionObserver(
      (entries) => {
        visibleFlag = entries.some((e) => e.isIntersecting);
      },
      { rootMargin: "20% 0px" }
    );
    io.observe(sectionEl);

    let rafId = 0;
    let lastMs = performance.now();
    const startMs = lastMs;

    const animate = (nowMs: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      const t = reduced ? 0 : (nowMs - startMs) / 1000;

      if (visibleFlag && assembleProgress < 1) {
        assembleProgress = Math.min(1, assembleProgress + dt / 2.2);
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
          lightTarget.set(1.6 * Math.sin(0.45 * t), 0.5 + 0.7 * Math.cos(0.33 * t), 2.6);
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
        rafId = requestAnimationFrame(animate);
      } catch {
        // Ignore GLB network failures gracefully
      }
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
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
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Closing message from 2126"
      className={`relative min-h-screen w-full overflow-hidden bg-black text-[#f0e5c8] ${
        glitchActive ? "ex-glitch-active" : ""
      }`}
    >
      {/* Top transition gradient from deep slate Section 3 (#0f131b) in closing mode */}
      {variant === "closing" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-40 bg-gradient-to-b from-[#0f131b] via-[#0f131b]/55 to-transparent"
        />
      )}

      {/* Bottom seamless fade melting bust shoulders cleanly into next section */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-56 bg-gradient-to-t ${
          variant === "bridge"
            ? "from-[#08090c] via-black/80 to-transparent"
            : "from-black via-black/80 to-transparent"
        }`}
      />

      {/* Three.js 66,000-Dot Envoy Canvas */}
      <div
        ref={canvasHostRef}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
      />

      {/* Quiet Replay / Mute Voice Control */}
      <button
        type="button"
        onClick={() => {
          const next = !voiceMuted;
          setVoiceMuted(next);
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            if (next) {
              speechSessionRef.current += 1;
              window.speechSynthesis.cancel();
            } else {
              speakClosingSpeech();
            }
          }
        }}
        style={{ fontFamily: "var(--font-mono), ui-monospace, monospace" }}
        className="absolute right-8 top-8 z-20 cursor-pointer border-0 border-b border-[#f0e5c8]/35 bg-transparent pb-0.5 text-[11px] uppercase tracking-[0.14em] text-[#f0e5c8]/70 transition-colors hover:border-[#f0e5c8] hover:text-[#f0e5c8]"
      >
        {voiceMuted ? "Voice Muted" : "Replay Voice"}
      </button>

      {/* Left & Right Framing Copy matching Section Typography */}
      <div className="pointer-events-none relative z-20 flex min-h-screen flex-col justify-between px-7 py-24 sm:px-14">
        <div className="my-auto flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-xs">
            <h2
              style={{
                fontFamily: "var(--font-display), system-ui, sans-serif",
              }}
              className="text-4xl font-semibold tracking-tight text-[#f0e5c8] sm:text-5xl"
            >
              {variant === "bridge" ? "What Starts in 2026" : "Until 2126"}
            </h2>
          </div>

          <p
            style={{
              fontFamily: "var(--font-opening-serif), Georgia, serif",
            }}
            className="text-right text-xl italic text-[#f0e5c8]/75 sm:text-2xl"
          >
            {variant === "bridge"
              ? "Scroll to continue ↓"
              : `Make a better world, ${visitorName}.`}
          </p>
        </div>

        {captionText && (
          <p
            style={{
              fontFamily: "var(--font-opening-serif), Georgia, serif",
              textShadow: "0 2px 18px rgba(0, 0, 0, 0.95)",
            }}
            className="relative z-30 mx-auto max-w-2xl pb-4 text-center text-lg leading-relaxed text-[#f0e5c8]/95 sm:text-2xl"
          >
            “{captionText}”
          </p>
        )}
      </div>
    </section>
  );
}
