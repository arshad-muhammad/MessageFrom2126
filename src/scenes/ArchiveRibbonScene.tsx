"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  ARCHIVE_RIBBON_COPY,
  ARCHIVE_RIBBON_WORKS,
} from "@/lib/archive-ribbon";
import "@/styles/archive-ribbon.css";

interface GridRect {
  x: number;
  y: number;
  w: number;
  h: number;
  vw: number;
  vh: number;
  c: number;
  r: number;
}

interface RibbonCard {
  i: number;
  title: string;
  href: string;
  v: HTMLVideoElement;
  tex: THREE.VideoTexture | null;
  geo: THREE.PlaneGeometry;
  mat: THREE.ShaderMaterial | null;
  mesh: THREE.Mesh | null;
  visible: boolean;
  rect: GridRect | null;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const out = (t: number) => 1 - (1 - t) ** 3;
const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function ArchiveRibbonScene({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const router = useRouter();

  const trackRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const l1Ref = useRef<HTMLDivElement | null>(null);
  const l2Ref = useRef<HTMLDivElement | null>(null);
  const capRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const crossRef = useRef<HTMLDivElement | null>(null);
  const ruleRef = useRef<HTMLDivElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);
  const pagerRef = useRef<HTMLDivElement | null>(null);
  const nameRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = canvasHostRef.current;
    const stage = stageRef.current;
    const track = trackRef.current;
    if (!host || !stage || !track) return;

    // Create a fresh canvas element per mount so React StrictMode never reuses a lost WebGL context
    const canvas = document.createElement("canvas");
    canvas.id = "gl";
    host.appendChild(canvas);

    // Probe WebGL silently first so Three.js never emits console.error when WebGL is disabled
    const gl =
      (canvas.getContext("webgl2", {
        antialias: true,
        alpha: true,
        powerPreference: "default",
      }) as WebGL2RenderingContext | null) ||
      (canvas.getContext("webgl", {
        antialias: true,
        alpha: true,
        powerPreference: "default",
      }) as WebGLRenderingContext | null);

    let renderer: THREE.WebGLRenderer | null = null;
    let ctx2d: CanvasRenderingContext2D | null = null;

    if (gl) {
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          context: gl,
          antialias: true,
          alpha: true,
        });
        renderer.setClearColor(0, 0);
        renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      } catch {
        renderer = null;
      }
    }

    if (!renderer) {
      // Replace canvas with a clean 2D canvas when WebGL is unavailable/disabled
      const fallbackCanvas = document.createElement("canvas");
      fallbackCanvas.id = "gl";
      host.replaceChild(fallbackCanvas, canvas);
      ctx2d = fallbackCanvas.getContext("2d");
    }

    const activeCanvas = (host.firstElementChild as HTMLCanvasElement) ?? canvas;

    const scene = new THREE.Scene();
    const FOV = 35;
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

    let path: THREE.CatmullRomCurve3;
    let PATH_L = 1;
    const SAMPLES = 1200;
    const pathP: THREE.Vector3[] = [];
    const pathT: THREE.Vector3[] = [];
    const PH0 = -1.5;
    const PH1 = Math.PI * 2 + 1.35;

    function buildPath() {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        const ph = mix(PH0, PH1, t);
        const cs = Math.cos(ph);
        const u = 2 * t - 1;
        const depth = cs > 0 ? 7.6 + 16.4 * cs ** 0.9 : 7.6 + 2.2 * cs;
        const edge =
          0.84 + 0.5 * span(0.14 - t, 0, 0.14) + 0.8 * span(t, 0.84, 1);
        pts.push(
          new THREE.Vector3(
            edge * Math.sin(ph) * depth * 0.561,
            0.5 * Math.sign(u) * Math.abs(u) ** 1.4 * depth * 0.63,
            -depth
          )
        );
      }
      path = new THREE.CatmullRomCurve3(pts, false, "centripetal");
      path.arcLengthDivisions = 1500;
      PATH_L = path.getLength();
      pathP.length = 0;
      pathT.length = 0;
      for (let i = 0; i <= SAMPLES; i++) {
        const u = i / SAMPLES;
        pathP.push(path.getPointAt(u));
        pathT.push(path.getTangentAt(u));
      }
    }

    const at = (s: number, outPos: THREE.Vector3, outTan: THREE.Vector3) => {
      const f = clamp(s / PATH_L) * SAMPLES;
      const i = Math.min(SAMPLES - 1, Math.floor(f));
      const k = f - i;
      outPos.lerpVectors(pathP[i], pathP[i + 1], k);
      outTan.lerpVectors(pathT[i], pathT[i + 1], k).normalize();
    };

    const CARD_W = 2.1;
    const CARD_H = 1.32;
    const GAP = 0.03;
    const STEP = CARD_W + GAP;
    const NX = 28;
    const NY = 3;

    const vs = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
    const fs = `uniform sampler2D map;uniform vec2 cover;uniform float aspect,ready,radius;varying vec2 vUv;
void main(){
  vec2 q=(abs(vUv-.5)-.5)*vec2(aspect,1.)+radius;
  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
  float px=fwidth(d),a=1.-smoothstep(-px,px,d);
  if(a<.01)discard;
  vec2 uv=vUv;if(!gl_FrontFacing)uv.x=1.-uv.x;
  vec3 c=mix(vec3(.075),texture2D(map,(uv-.5)*cover+.5).rgb,ready);
  float edge=smoothstep(-.012-px,-.012,d);
  gl_FragColor=vec4(mix(c,vec3(1.),edge*.1),a);
}`;

    const cards: RibbonCard[] = ARCHIVE_RIBBON_WORKS.map((item, i) => {
      const v = document.createElement("video");
      Object.assign(v, {
        crossOrigin: "anonymous",
        muted: true,
        loop: true,
        playsInline: true,
        preload: embedded ? "metadata" : "auto",
        src: item.src,
      });
      v.setAttribute("playsinline", "");

      const geo = new THREE.PlaneGeometry(1, 1, NX, NY);
      let tex: THREE.VideoTexture | null = null;
      let mat: THREE.ShaderMaterial | null = null;
      let mesh: THREE.Mesh | null = null;

      if (renderer) {
        tex = new THREE.VideoTexture(v);
        tex.colorSpace = THREE.NoColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;

        mat = new THREE.ShaderMaterial({
          vertexShader: vs,
          fragmentShader: fs,
          transparent: true,
          side: THREE.DoubleSide,
          uniforms: {
            map: { value: tex },
            cover: { value: new THREE.Vector2(1, 1) },
            aspect: { value: CARD_W / CARD_H },
            ready: { value: 0 },
            radius: { value: 0.018 },
          },
        });
        mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        scene.add(mesh);

        v.addEventListener("loadeddata", () => {
          if (mat && v.videoWidth > 0 && v.videoHeight > 0) {
            const va = v.videoWidth / v.videoHeight;
            const ca = CARD_W / CARD_H;
            mat.uniforms.cover.value.set(
              va > ca ? ca / va : 1,
              va > ca ? 1 : va / ca
            );
            mat.uniforms.ready.value = 1;
          }
        });
      }

      return {
        i,
        title: item.title,
        href: item.href,
        v,
        tex,
        geo,
        mat,
        mesh,
        visible: false,
        rect: null,
      };
    });

    const GZ = 8;
    let W = 1;
    let H = 1;
    let asp = 1;
    let cols = 3;
    let rows = 2;
    let tanH = 0.3153;

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      asp = W / H;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (renderer) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(W, H, false);
      } else {
        activeCanvas.width = Math.max(1, Math.round(W * dpr));
        activeCanvas.height = Math.max(1, Math.round(H * dpr));
        if (ctx2d) {
          ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }

      camera.aspect = asp;
      camera.fov =
        asp < 16 / 9 ? (Math.atan(0.561 / asp) * 360) / Math.PI : FOV;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      tanH = Math.tan((camera.fov * Math.PI) / 360);
      cols = asp < 0.9 ? 2 : 3;
      rows = asp < 0.9 ? 3 : 2;
    }

    window.addEventListener("resize", resize);
    resize();
    buildPath();

    function grid(i: number): GridRect {
      const vh = 2 * GZ * tanH;
      const vw = vh * asp;
      const gw = vw * (cols === 3 ? 0.74 : 0.88);
      const gap = gw * 0.017;
      const cw = (gw - gap * (cols - 1)) / cols;
      const ch = cw / (CARD_W / CARD_H);
      const gh = ch * rows + gap * 1.6 * (rows - 1);
      const c = i % cols;
      const r = Math.floor(i / cols);
      return {
        x: -gw / 2 + cw / 2 + c * (cw + gap),
        y: gh / 2 - ch / 2 - r * (ch + gap * 1.6),
        w: cw,
        h: ch,
        vw,
        vh,
        c,
        r,
      };
    }

    let target = 0;
    let p = 0;
    let hoveredCard: RibbonCard | null = null;
    let videosWarmed = !embedded;

    const readScroll = () => {
      const rect = track.getBoundingClientRect();
      const scrollable = track.offsetHeight - window.innerHeight;
      target = scrollable > 0 ? clamp(-rect.top / scrollable) : 0;

      if (!videosWarmed && rect.top < window.innerHeight * 2.5) {
        videosWarmed = true;
        for (const c of cards) {
          c.v.preload = "auto";
        }
      }
    };
    window.addEventListener("scroll", readScroll, { passive: true });
    readScroll();

    const op = new THREE.Vector3();
    const ot = new THREE.Vector3();
    const up = new THREE.Vector3();
    const Y = new THREE.Vector3(0, 1, 0);
    const vp = new THREE.Vector3();

    function poseRibbon(c: RibbonCard, head: number) {
      const pos = c.geo.attributes.position;
      const centre = head - c.i * STEP;
      for (let iy = 0; iy <= NY; iy++) {
        for (let ix = 0; ix <= NX; ix++) {
          const k = iy * (NX + 1) + ix;
          const lu = ix / NX - 0.5;
          const lv = 0.5 - iy / NY;
          at(centre + lu * CARD_W, op, ot);
          up.copy(Y).addScaledVector(ot, -Y.dot(ot)).normalize();
          vp.copy(op).addScaledVector(up, lv * CARD_H);
          pos.setXYZ(k, vp.x, vp.y, vp.z);
        }
      }
      pos.needsUpdate = true;
    }

    function poseGrid(c: RibbonCard, q: number) {
      const g = grid(c.i);
      const pos = c.geo.attributes.position;
      const dx = (g.c - (cols - 1) / 2) * 1.2;
      const dy = g.r < rows / 2 ? 1 : -1;
      const ox = dx * g.vw * 0.62 * (1 - q);
      const oy = dy * g.vh * (g.c === 1 ? 0.95 : 0.34) * (1 - q);
      const tilt = (1 - q) * 0.22 * (g.c - 1 || 0.5) * dy;
      const cs = Math.cos(tilt);
      const sn = Math.sin(tilt);

      for (let iy = 0; iy <= NY; iy++) {
        for (let ix = 0; ix <= NX; ix++) {
          const k = iy * (NX + 1) + ix;
          const x = (ix / NX - 0.5) * g.w;
          const y = (0.5 - iy / NY) * g.h;
          pos.setXYZ(
            k,
            g.x + ox + x * cs - y * sn,
            g.y + oy + x * sn + y * cs,
            -GZ - (1 - q) * 0.6 * Math.sin((ix / NX) * Math.PI)
          );
        }
      }
      pos.needsUpdate = true;
      c.rect = g;
    }

    const projTmp = new THREE.Vector3();
    function render2DFallback() {
      if (!ctx2d) return;
      ctx2d.clearRect(0, 0, W, H);
      camera.updateMatrixWorld();

      const drawList: {
        card: RibbonCard;
        depth: number;
        cx: number;
        cy: number;
        w: number;
        h: number;
      }[] = [];

      for (const c of cards) {
        if (!c.visible) continue;
        const pos = c.geo.attributes.position;
        const leftIdx = Math.floor(NY / 2) * (NX + 1);
        const midIdx = leftIdx + Math.floor(NX / 2);
        const rightIdx = leftIdx + NX;
        const topIdx = Math.floor(NX / 2);
        const botIdx = NY * (NX + 1) + Math.floor(NX / 2);

        const projectIdx = (idx: number) => {
          projTmp.set(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
          const z = projTmp.z;
          projTmp.project(camera);
          return {
            sx: (projTmp.x + 1) * 0.5 * W,
            sy: (1 - projTmp.y) * 0.5 * H,
            z,
          };
        };

        const mid = projectIdx(midIdx);
        const left = projectIdx(leftIdx);
        const right = projectIdx(rightIdx);
        const top = projectIdx(topIdx);
        const bot = projectIdx(botIdx);

        const cardW = Math.max(8, Math.hypot(right.sx - left.sx, right.sy - left.sy));
        const cardH = Math.max(5, Math.hypot(bot.sx - top.sx, bot.sy - top.sy));

        drawList.push({
          card: c,
          depth: mid.z,
          cx: mid.sx,
          cy: mid.sy,
          w: cardW,
          h: cardH,
        });
      }

      drawList.sort((a, b) => a.depth - b.depth);

      for (const item of drawList) {
        const x = item.cx - item.w * 0.5;
        const y = item.cy - item.h * 0.5;
        const radius = Math.max(2, item.h * 0.018);

        ctx2d.save();
        drawRoundedRectPath(ctx2d, x, y, item.w, item.h, radius);
        ctx2d.clip();

        const vid = item.card.v;
        if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          const va = vid.videoWidth / vid.videoHeight;
          const ca = item.w / item.h;
          const dw = va > ca ? item.h * va : item.w;
          const dh = va > ca ? item.h : item.w / va;
          ctx2d.drawImage(
            vid,
            item.cx - dw * 0.5,
            item.cy - dh * 0.5,
            dw,
            dh
          );
        } else {
          ctx2d.fillStyle = "#131314";
          ctx2d.fillRect(x, y, item.w, item.h);
        }

        ctx2d.strokeStyle = "rgba(217, 222, 218, 0.14)";
        ctx2d.lineWidth = 1;
        drawRoundedRectPath(ctx2d, x, y, item.w, item.h, radius);
        ctx2d.stroke();
        ctx2d.restore();
      }
    }

    const RIB_A = 0.14;
    const RIB_B = 0.63;

    function render() {
      const pp = p;
      const rise = 1 - out(span(pp, 0, 0.12));
      const run = mix(-50, 76, span(pp, 0, 0.58));

      if (l1Ref.current) {
        l1Ref.current.style.transform = `translate3d(${run}vw,${rise * 34}vh,0)`;
      }
      if (l2Ref.current) {
        l2Ref.current.style.transform = `translate3d(${-run}vw,${rise * 34}vh,0)`;
      }
      if (capRef.current) {
        const capA = 1 - span(pp, 0.52, 0.57);
        capRef.current.style.opacity = String(capA);
        capRef.current.style.transform = `translate(-50%,calc(-50% + ${rise * 34}vh))`;
      }

      const intro = String(1 - span(pp, 0, 0.05));
      for (const ref of [hintRef, pagerRef, crossRef, glowRef]) {
        if (ref.current) ref.current.style.opacity = intro;
      }

      if (ruleRef.current) {
        ruleRef.current.style.transform = `scaleX(${ease(span(pp, 0.72, 0.86))})`;
        ruleRef.current.style.top = "50%";
      }

      const pr = span(pp, RIB_A, RIB_B);
      const head = mix(0, PATH_L + cards.length * STEP, pr);

      for (const c of cards) {
        const s = head - c.i * STEP;
        const end = PATH_L - CARD_W;
        if (s < end) {
          c.visible = s > CARD_W;
          c.rect = null;
          if (c.visible) poseRibbon(c, head);
        } else if (c.i < cols * rows) {
          const st = mix(
            RIB_A,
            RIB_B,
            (end + c.i * STEP) / (PATH_L + cards.length * STEP)
          );
          const q = out(span(pp, st, st + 0.13));
          c.visible = q > 0.001;
          if (c.visible) poseGrid(c, q);
        } else {
          c.visible = false;
          c.rect = null;
        }
        if (c.mesh) {
          c.mesh.visible = c.visible;
        }
      }

      if (renderer) {
        renderer.render(scene, camera);
      } else {
        render2DFallback();
      }
    }

    const hitTest = (clientX: number, clientY: number): RibbonCard | null => {
      if (p <= 0.86) return null;
      const nx = clientX / W - 0.5;
      const ny = 0.5 - clientY / H;
      for (const c of cards) {
        const g = c.rect;
        if (!g) continue;
        const x = nx * g.vw;
        const y = ny * g.vh;
        if (
          Math.abs(x - g.x) < g.w / 2 &&
          Math.abs(y - g.y) < g.h / 2
        ) {
          return c;
        }
      }
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const hit = hitTest(e.clientX, e.clientY);
      hoveredCard = hit;
      const nameEl = nameRef.current;
      if (nameEl) {
        nameEl.style.opacity = hit ? "1" : "0";
        if (hit) {
          nameEl.textContent = hit.title;
          nameEl.style.transform = `translate(${e.clientX + 14}px,${e.clientY + 16}px)`;
        }
      }
      stage.style.cursor = hit ? "pointer" : "default";
    };

    const handleClick = (e: MouseEvent) => {
      const hit = hitTest(e.clientX, e.clientY);
      if (hit) {
        router.push(hit.href);
      } else if (hoveredCard && p > 0.86) {
        router.push(hoveredCard.href);
      }
    };

    stage.addEventListener("pointermove", handlePointerMove);
    stage.addEventListener("click", handleClick);

    let rafId = 0;
    let alive = true;

    const loop = () => {
      if (!alive) return;
      p += (target - p) * 0.09;
      if (Math.abs(target - p) < 0.00005) p = target;

      for (const c of cards) {
        if (c.visible && c.v.paused) {
          c.v.play().catch(() => {});
        } else if (!c.visible && !c.v.paused) {
          c.v.pause();
        }
      }

      render();
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", readScroll);
      stage.removeEventListener("pointermove", handlePointerMove);
      stage.removeEventListener("click", handleClick);

      for (const c of cards) {
        c.v.pause();
        c.v.removeAttribute("src");
        c.v.load();
        c.tex?.dispose();
        c.geo.dispose();
        c.mat?.dispose();
      }
      renderer?.dispose();
      if (activeCanvas.parentNode === host) {
        host.removeChild(activeCanvas);
      }
    };
  }, [embedded, router]);

  const scrollStep = (dir: -1 | 1) => {
    window.scrollBy({
      top: dir * window.innerHeight * 1.15,
      behavior: "smooth",
    });
  };

  return (
    <div
      className={`archive-ribbon-root ${
        embedded ? "relative z-10 -mt-[100dvh]" : "relative"
      }`}
    >
      <div id="track" ref={trackRef}>
        <div className="stage" id="stage" ref={stageRef}>
          <h1 aria-label={ARCHIVE_RIBBON_COPY.ariaHeadline}>
            <div className="hl" id="l1" ref={l1Ref} aria-hidden="true">
              <span>{ARCHIVE_RIBBON_COPY.headlineLine1}</span>
            </div>
            <div className="hl" id="l2" ref={l2Ref} aria-hidden="true">
              <span>{ARCHIVE_RIBBON_COPY.headlineLine2}</span>
            </div>
          </h1>

          <div id="cap" ref={capRef}>
            {ARCHIVE_RIBBON_COPY.caption}
          </div>
          <div id="glow" ref={glowRef} />
          {!embedded && (
            <div id="cross" ref={crossRef}>
              <i>+</i>
            </div>
          )}
          <div id="rule" ref={ruleRef} />

          <div
            ref={canvasHostRef}
            className="pointer-events-none absolute inset-0"
          />

          {!embedded && (
            <>
              <div id="hint" ref={hintRef}>
                {ARCHIVE_RIBBON_COPY.hint}
              </div>

              <header className="top">
                <Link href="/" className="logo">
                  <svg viewBox="0 0 22 18" aria-hidden="true">
                    <path d="M11 0l11 18h-6.200L11 9.600 6.200 18H0z" />
                  </svg>
                  {ARCHIVE_RIBBON_COPY.brand}
                </Link>
                <div id="pager" ref={pagerRef}>
                  <button
                    type="button"
                    aria-label="Scroll backward"
                    onClick={() => scrollStep(-1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll forward"
                    onClick={() => scrollStep(1)}
                  >
                    →
                  </button>
                </div>
              </header>

              <footer className="bot">
                <p>{ARCHIVE_RIBBON_COPY.footerDescription}</p>
              </footer>
            </>
          )}

          <div id="name" ref={nameRef} />
        </div>
      </div>
    </div>
  );
}
