"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  ARCHIVE_PRINTS,
  GALLERY_COMPLEMENT_IMAGES,
  type ArchivePrint,
} from "@/lib/silk-archive-data";
import { StationExitSequence } from "@/scenes/StationExitSequence";
import "@/styles/silk-archive.css";

interface SilkArchiveSceneProps {
  visitorName?: string;
  onBackToEnvoy?: () => void;
  onReplaySequence?: () => void;
}

type ViewMode = "gallery" | "print" | "station";

interface FocusPose {
  slotIndex: number;
  printIndex: number;
  wall: "outer" | "inner";
  theta: number;
  camTheta: number;
  camR: number;
  camY: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

const R_OUTER = 18;
const R_INNER = 12.2;
const CORRIDOR_H = 6.2;
const R_WALK = (R_OUTER + R_INNER) * 0.5;
const WALK_Y = 1.92;
const PW = 1.36;
const PH = (1.36 * 763) / 567;
const PY = 1.95;

// Finite walk spanning all 9 curated records without infinite looping
const MIN_TH = 0.14;
const MAX_TH = 1.94;

function createPlaqueTexture(print: ArchivePrint): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const displayFont =
      typeof document !== "undefined"
        ? getComputedStyle(document.documentElement)
            .getPropertyValue("--font-space-grotesk")
            .trim() || '"Space Grotesk", sans-serif'
        : '"Space Grotesk", sans-serif';
    const serifFont =
      typeof document !== "undefined"
        ? getComputedStyle(document.documentElement)
            .getPropertyValue("--font-opening-serif")
            .trim() || '"Cormorant Garamond", Georgia, serif'
        : '"Cormorant Garamond", Georgia, serif';

    ctx.fillStyle = "#ecebe4";
    ctx.font = `600 40px ${displayFont}, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(print.title.toUpperCase(), canvas.width / 2, 74);

    ctx.fillStyle = "rgba(236, 235, 228, 0.58)";
    ctx.font = `italic 400 26px ${serifFont}, Georgia, serif`;
    ctx.fillText(`${print.artist} · ${print.year}`, canvas.width / 2, 126);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCoverTextureFromUrl(
  url: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 1038;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#11151d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;

  if (typeof window !== "undefined") {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!ctx || !img.naturalWidth || !img.naturalHeight) return;
      const cw = canvas.width;
      const ch = canvas.height;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const scale = Math.max(cw / iw, ch / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const ox = (cw - dw) * 0.5;
      const oy = (ch - dh) * 0.5;
      ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(img, ox, oy, dw, dh);
      tex.needsUpdate = true;
    };
    img.src = encodeURI(url);
  }

  return tex;
}

function GalleryImageBox({
  imageUrl,
  alt,
  className = "",
  style,
}: {
  imageUrl: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={className}
      style={{
        overflow: "hidden",
        backgroundColor: "#11151d",
        ...style,
      }}
    >
      <img
        src={encodeURI(imageUrl)}
        alt={alt}
        loading="eager"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
        }}
      />
    </div>
  );
}

export function SilkArchiveScene({
  visitorName = "Researcher",
  onBackToEnvoy,
  onReplaySequence,
}: SilkArchiveSceneProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("gallery");
  const [exitingToStation, setExitingToStation] = useState(false);
  const [selectedPrint, setSelectedPrint] = useState<ArchivePrint>(ARCHIVE_PRINTS[0]);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string>(
    ARCHIVE_PRINTS[0].imageUrl
  );
  const [detailReady, setDetailReady] = useState(false);
  const [walkProgress, setWalkProgress] = useState(0);

  const [veilVisible, setVeilVisible] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredPrint, setHoveredPrint] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [activeCorridorPrint, setActiveCorridorPrint] = useState<ArchivePrint>(
    ARCHIVE_PRINTS[0]
  );

  const galleryRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flyerRef = useRef<HTMLDivElement>(null);
  const pageArtRef = useRef<HTMLDivElement>(null);
  const pageScrollRef = useRef<HTMLElement>(null);
  const exitTriggeredRef = useRef(false);
  const startAtEndRef = useRef(false);

  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;

  const relatedPrints = useMemo(() => {
    const idx = ARCHIVE_PRINTS.findIndex((p) => p.id === selectedPrint.id);
    return [1, 2, 3, 4].map(
      (offset) => ARCHIVE_PRINTS[(idx + offset) % ARCHIVE_PRINTS.length]
    );
  }, [selectedPrint.id]);

  const triggerExitToStation = useCallback(() => {
    if (exitTriggeredRef.current) return;
    exitTriggeredRef.current = true;
    setExitingToStation(true);
    window.setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "auto" });
      setViewMode("station");
      setExitingToStation(false);
      exitTriggeredRef.current = false;
    }, 520);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && viewMode === "print") {
        setViewMode("gallery");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode]);

  const openPrintDossier = useCallback(
    (print: ArchivePrint, sourceRect?: DOMRect | null, imageUrlOverride?: string) => {
      const chosenImg = imageUrlOverride || print.imageUrl;
      setSelectedPrint(print);
      setSelectedImageUrl(chosenImg);
      setDetailReady(false);
      setViewMode("print");
      setHoveredPrint(null);
      pageScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });

      window.setTimeout(() => {
        setDetailReady(true);
      }, 280);

      if (sourceRect && flyerRef.current) {
        window.requestAnimationFrame(() => {
          if (!pageArtRef.current || !flyerRef.current) return;
          const destRect = pageArtRef.current.getBoundingClientRect();
          const flyer = flyerRef.current;

          flyer.style.display = "block";
          flyer.style.backgroundImage = `url("${encodeURI(chosenImg)}")`;
          flyer.style.backgroundSize = "cover";
          flyer.style.backgroundPosition = "center";
          flyer.style.backgroundRepeat = "no-repeat";

          const anim = flyer.animate(
            [
              {
                left: `${sourceRect.left}px`,
                top: `${sourceRect.top}px`,
                width: `${sourceRect.width}px`,
                height: `${sourceRect.height}px`,
                opacity: 1,
              },
              {
                left: `${destRect.left}px`,
                top: `${destRect.top}px`,
                width: `${destRect.width}px`,
                height: `${destRect.height}px`,
                opacity: 1,
              },
            ],
            {
              duration: 300,
              easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
              fill: "forwards",
            }
          );

          anim.onfinish = () => {
            flyer.style.display = "none";
          };
        });
      }
    },
    []
  );

  const isStationView = viewMode === "station";

  useEffect(() => {
    if (isStationView) return;
    const canvas = canvasRef.current;
    const container = galleryRef.current;
    if (!canvas || !container) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x08090c);
    scene.fog = new THREE.Fog(0x08090c, 10, 38);

    const camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );

    const ambientLight = new THREE.AmbientLight(0xdde3e0, 1.35);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xfff5e4, 0.7);
    dirLight.position.set(4, 12, 6);
    scene.add(dirLight);

    const floorGeo = new THREE.CircleGeometry(R_OUTER + 4, 160);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x050608,
      roughness: 0.92,
      metalness: 0.06,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const ceilGeo = new THREE.RingGeometry(R_INNER - 0.5, R_OUTER + 0.5, 160);
    const ceilMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d12,
      side: THREE.DoubleSide,
    });
    const ceiling = new THREE.Mesh(ceilGeo, ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = CORRIDOR_H;
    scene.add(ceiling);

    const outerGeo = new THREE.CylinderGeometry(R_OUTER, R_OUTER, CORRIDOR_H, 160, 1, true);
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0x08090c,
      roughness: 0.94,
      side: THREE.BackSide,
    });
    const outerWall = new THREE.Mesh(outerGeo, outerMat);
    outerWall.position.y = CORRIDOR_H * 0.5;
    scene.add(outerWall);

    const innerGeo = new THREE.CylinderGeometry(R_INNER, R_INNER, CORRIDOR_H, 160, 1, true);
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0x08090c,
      roughness: 0.94,
      side: THREE.FrontSide,
    });
    const innerWall = new THREE.Mesh(innerGeo, innerMat);
    innerWall.position.y = CORRIDOR_H * 0.5;
    scene.add(innerWall);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const outerTextures = ARCHIVE_PRINTS.map((p) =>
      createCoverTextureFromUrl(p.imageUrl, maxAniso)
    );
    const innerTextures = GALLERY_COMPLEMENT_IMAGES.map((url) =>
      createCoverTextureFromUrl(url, maxAniso)
    );

    const haloGeo = new THREE.PlaneGeometry(PW + 0.36, PH + 0.36);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x9bb7ad,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    });
    const shadowGeo = new THREE.PlaneGeometry(PW + 0.16, PH + 0.16);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const frameGeo = new THREE.BoxGeometry(PW + 0.1, PH + 0.1, 0.05);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x181c24,
      roughness: 0.35,
      metalness: 0.32,
    });
    const matGeo = new THREE.PlaneGeometry(PW + 0.035, PH + 0.035);
    const matMaterial = new THREE.MeshBasicMaterial({ color: 0x11151d });
    const artGeo = new THREE.PlaneGeometry(PW, PH);
    const plaqueGeo = new THREE.PlaneGeometry(PW * 0.88, PW * 0.88 * (200 / 640));

    const plaqueTextures: THREE.CanvasTexture[] = ARCHIVE_PRINTS.map((p) =>
      createPlaqueTexture(p)
    );
    const plaqueMaterials: THREE.MeshBasicMaterial[] = plaqueTextures.map(
      (tex) =>
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
    );

    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(() => {
        ARCHIVE_PRINTS.forEach((p, idx) => {
          const fresh = createPlaqueTexture(p);
          const old = plaqueMaterials[idx].map;
          plaqueMaterials[idx].map = fresh;
          plaqueMaterials[idx].needsUpdate = true;
          old?.dispose();
        });
      });
    }

    const interactiveMeshes: THREE.Mesh[] = [];
    const slots: FocusPose[] = [];

    const addPrintSlot = (
      wall: "outer" | "inner",
      theta: number,
      printIndex: number,
      texture: THREE.CanvasTexture,
      imageUrl: string
    ) => {
      const slotIndex = slots.length;
      const rPos = wall === "outer" ? R_OUTER - 0.07 : R_INNER + 0.07;
      const x = rPos * Math.sin(theta);
      const z = rPos * Math.cos(theta);

      const grp = new THREE.Group();
      grp.position.set(x, PY, z);
      if (wall === "outer") {
        grp.lookAt(0, PY, 0);
      } else {
        grp.lookAt(2 * x, PY, 2 * z);
      }

      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.z = 0.002;
      grp.add(halo);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(0.03, -0.04, 0.005);
      grp.add(shadow);

      const frameMesh = new THREE.Mesh(frameGeo, frameMat);
      frameMesh.position.z = 0.015;
      grp.add(frameMesh);

      const matMesh = new THREE.Mesh(matGeo, matMaterial);
      matMesh.position.z = 0.041;
      grp.add(matMesh);

      const artMat = new THREE.MeshBasicMaterial({
        map: texture,
      });
      const artMesh = new THREE.Mesh(artGeo, artMat);
      artMesh.position.z = 0.044;
      artMesh.userData = { slotIndex, printIndex, wall, theta, imageUrl };
      grp.add(artMesh);

      const plaque = new THREE.Mesh(plaqueGeo, plaqueMaterials[printIndex]);
      plaque.position.set(0, -PH * 0.5 - 0.25, 0.02);
      grp.add(plaque);

      scene.add(grp);
      interactiveMeshes.push(artMesh);

      slots.push({
        slotIndex,
        printIndex,
        wall,
        theta,
        camTheta: theta,
        camR: wall === "outer" ? R_OUTER - 2.45 : R_INNER + 2.45,
        camY: PY - 0.04,
        lookX: x,
        lookY: PY,
        lookZ: z,
      });
    };

    // Finite arc gallery: 9 primary plates on outer wall + all remaining 10 gallery images along inner wall
    for (let s = 0; s < 9; s++) {
      const th = 0.34 + (s / 8) * 1.72;
      addPrintSlot("outer", th, s, outerTextures[s], ARCHIVE_PRINTS[s].imageUrl);
    }
    for (let k = 0; k < GALLERY_COMPLEMENT_IMAGES.length; k++) {
      const th = 0.38 + (k / (GALLERY_COMPLEMENT_IMAGES.length - 1)) * 1.66;
      const pIdx = (k + 4) % 9;
      addPrintSlot(
        "inner",
        th,
        pIdx,
        innerTextures[k],
        GALLERY_COMPLEMENT_IMAGES[k]
      );
    }

    const initialAngle = startAtEndRef.current ? MAX_TH - 0.12 : MIN_TH;
    startAtEndRef.current = false;

    let currentTh = initialAngle;
    let targetTh = initialAngle;
    let endOverscroll = 0;
    let startOverscroll = 0;
    let introElapsed = 0;
    const introDuration = 1.25;

    const currentLookAt = new THREE.Vector3();
    let pointerDown = false;
    let dragDist = 0;
    let lastPtrX = 0;
    let lastPtrY = 0;
    const pointerNdc = new THREE.Vector2(-9, -9);
    let pointerClientX = 0;
    let pointerClientY = 0;

    const raycaster = new THREE.Raycaster();

    const projectMeshScreenRect = (mesh: THREE.Mesh): DOMRect => {
      const box = new THREE.Box3().setFromObject(mesh);
      const pts = [
        new THREE.Vector3(box.min.x, box.min.y, box.min.z),
        new THREE.Vector3(box.max.x, box.min.y, box.min.z),
        new THREE.Vector3(box.min.x, box.max.y, box.min.z),
        new THREE.Vector3(box.max.x, box.max.y, box.min.z),
        new THREE.Vector3(box.min.x, box.min.y, box.max.z),
        new THREE.Vector3(box.max.x, box.min.y, box.max.z),
        new THREE.Vector3(box.min.x, box.max.y, box.max.z),
        new THREE.Vector3(box.max.x, box.max.y, box.max.z),
      ];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of pts) {
        p.project(camera);
        const sx = (p.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-p.y * 0.5 + 0.5) * window.innerHeight;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      return new DOMRect(minX, minY, Math.max(40, maxX - minX), Math.max(54, maxY - minY));
    };

    const advanceGallery = (delta: number) => {
      if (targetTh >= MAX_TH - 0.01 && delta > 0) {
        endOverscroll += delta;
        startOverscroll = 0;
        if (endOverscroll > 0.22) {
          triggerExitToStation();
        }
      } else if (targetTh <= MIN_TH + 0.01 && delta < 0 && onBackToEnvoy) {
        startOverscroll += Math.abs(delta);
        endOverscroll = 0;
        if (startOverscroll > 0.28) {
          startOverscroll = 0;
          onBackToEnvoy();
        }
      } else {
        endOverscroll = Math.max(0, endOverscroll - Math.abs(delta));
        startOverscroll = Math.max(0, startOverscroll - Math.abs(delta));
        targetTh = THREE.MathUtils.clamp(targetTh + delta, MIN_TH, MAX_TH);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (viewModeRef.current !== "gallery") return;
      e.preventDefault();
      advanceGallery((e.deltaY + e.deltaX) * 0.00055);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (viewModeRef.current !== "gallery") return;
      pointerDown = true;
      dragDist = 0;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      setIsDragging(true);
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerClientX = e.clientX;
      pointerClientY = e.clientY;
      pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;

      if (!pointerDown || viewModeRef.current !== "gallery") return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      dragDist += Math.hypot(dx, dy);

      advanceGallery(-dx * 0.0022 - dy * 0.0008);
    };

    const onPointerUp = () => {
      if (!pointerDown) return;
      pointerDown = false;
      setIsDragging(false);

      if (dragDist < 7 && viewModeRef.current === "gallery") {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits.length > 0 && hits[0].distance < 21) {
          const hitMesh = hits[0].object as THREE.Mesh;
          const { printIndex, imageUrl } = hitMesh.userData as {
            printIndex: number;
            imageUrl?: string;
          };
          const rect = projectMeshScreenRect(hitMesh);
          openPrintDossier(ARCHIVE_PRINTS[printIndex], rect, imageUrl);
        }
      }
    };

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    };

    container.addEventListener("wheel", onWheel, { passive: false });
    container.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("resize", onResize);

    const veilTimer = window.setTimeout(() => setVeilVisible(false), 140);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (introElapsed < introDuration) {
        introElapsed = Math.min(introDuration, introElapsed + dt);
      }

      const smooth = 1 - Math.exp(-dt / 0.34);
      currentTh += (targetTh - currentTh) * smooth;

      const prog = THREE.MathUtils.clamp(
        (currentTh - MIN_TH) / (MAX_TH - MIN_TH),
        0,
        1
      );
      setWalkProgress(prog);

      const introT = 1 - Math.pow(1 - introElapsed / introDuration, 3);
      const lookTh = currentTh + 0.4;

      camera.position.set(
        R_WALK * Math.sin(currentTh),
        WALK_Y + (1 - introT) * 0.14,
        R_WALK * Math.cos(currentTh)
      );
      currentLookAt.set(
        R_WALK * Math.sin(lookTh),
        WALK_Y - 0.03,
        R_WALK * Math.cos(lookTh)
      );
      camera.lookAt(currentLookAt);

      let bestIdx = 0;
      let bestAngle = Infinity;
      for (const s of slots) {
        const diff = Math.abs(lookTh - s.theta);
        if (diff < bestAngle) {
          bestAngle = diff;
          bestIdx = s.printIndex;
        }
      }
      const cand = ARCHIVE_PRINTS[bestIdx];
      setActiveCorridorPrint((prev) => (prev.id === cand.id ? prev : cand));

      if (viewModeRef.current === "gallery" && !pointerDown) {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits.length > 0 && hits[0].distance < 21) {
          setHoveredPrint({ x: pointerClientX, y: pointerClientY });
        } else {
          setHoveredPrint(null);
        }
      } else {
        setHoveredPrint(null);
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(veilTimer);
      container.removeEventListener("wheel", onWheel);
      container.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);

      floorGeo.dispose();
      floorMat.dispose();
      ceilGeo.dispose();
      ceilMat.dispose();
      outerGeo.dispose();
      outerMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      frameGeo.dispose();
      frameMat.dispose();
      matGeo.dispose();
      matMaterial.dispose();
      artGeo.dispose();
      plaqueGeo.dispose();
      outerTextures.forEach((t) => t.dispose());
      innerTextures.forEach((t) => t.dispose());
      plaqueMaterials.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
      renderer.dispose();
    };
  }, [isStationView, onBackToEnvoy, openPrintDossier, triggerExitToStation]);

  if (isStationView) {
    return (
      <StationExitSequence
        visitorName={visitorName}
        onReenterArchive={() => {
          startAtEndRef.current = true;
          setVeilVisible(true);
          setViewMode("gallery");
        }}
        onBackToHorizon={onBackToEnvoy}
        onReplaySequence={onReplaySequence}
      />
    );
  }

  return (
    <div className="sa-root" role="region" aria-label="2126 Archive Gallery">
      <div
        ref={galleryRef}
        className="sa-gallery"
        data-dragging={isDragging}
        data-hover={hoveredPrint !== null}
        style={{
          opacity: exitingToStation ? 0 : 1,
          transform: exitingToStation ? "scale(1.03)" : "scale(1)",
          visibility: viewMode === "gallery" ? "visible" : "hidden",
          pointerEvents: viewMode === "gallery" ? "auto" : "none",
        }}
      >
        <canvas ref={canvasRef} />
        <div className="sa-veil" style={{ opacity: veilVisible ? 1 : 0 }} />
      </div>

      {viewMode === "gallery" && hoveredPrint && !exitingToStation && (
        <div
          className="sa-open-pill"
          style={{
            left: `${hoveredPrint.x}px`,
            top: `${Math.max(48, hoveredPrint.y - 24)}px`,
          }}
        >
          View
        </div>
      )}

      {/* Minimal Museum Header */}
      <header
        className="sa-section-head"
        data-hidden={viewMode !== "gallery" || exitingToStation}
      >
        <span className="sa-section-kicker">2126 Visual Archive</span>
        <h1 className="sa-section-title">Images from 2126</h1>
      </header>

      {/* Minimal Museum HUD */}
      <div className="sa-hud" data-hidden={viewMode !== "gallery" || exitingToStation}>
        <div className="sa-hud-left">
          <span className="sa-hud-index">
            0{activeCorridorPrint.id + 1} / 09 · {activeCorridorPrint.year}
          </span>
          <h2 className="sa-hud-title">{activeCorridorPrint.title}</h2>
        </div>

        <div className="sa-hud-center">
          <div className="sa-progress-track">
            <div
              className="sa-progress-fill"
              style={{ width: `${Math.max(6, walkProgress * 100)}%` }}
            />
          </div>
          <span className="sa-hud-cue">
            {walkProgress > 0.92
              ? "Keep scrolling to exit gallery"
              : "Scroll to walk"}
          </span>
        </div>

        <div className="sa-hud-right">
          {onBackToEnvoy && (
            <button
              type="button"
              className="sa-quiet-btn"
              onClick={onBackToEnvoy}
            >
              ← Back
            </button>
          )}
          <button
            type="button"
            className="sa-quiet-btn"
            onClick={() => openPrintDossier(activeCorridorPrint)}
          >
            Read study
          </button>
          {walkProgress > 0.85 && (
            <button
              type="button"
              className="sa-quiet-btn"
              onClick={triggerExitToStation}
            >
              Continue →
            </button>
          )}
        </div>
      </div>

      {/* Scientific Dossier Detail View */}
      {viewMode === "print" && (
        <article
          ref={pageScrollRef}
          className="sa-page"
          aria-label={selectedPrint.title}
        >
          <div className="sa-page-topbar">
            <div className="sa-page-topbar-inner">
              <button
                type="button"
                className="sa-back-btn"
                onClick={() => setViewMode("gallery")}
              >
                <span>← Back to gallery</span>
              </button>
              <span className="sa-topbar-meta">
                PLATE 0{selectedPrint.id + 1} / 09 · {selectedPrint.year}
              </span>
            </div>
          </div>

          <div className="sa-page-wrap">
            <div className="sa-page-left">
              <div ref={pageArtRef} className="sa-page-art-frame">
                <GalleryImageBox
                  imageUrl={selectedImageUrl}
                  alt={selectedPrint.title}
                  className="sa-page-art"
                />
              </div>
              <div className="sa-page-meta">
                <span>{selectedPrint.category}</span>
                <span>STATION 09 ARCHIVE</span>
              </div>
            </div>

            <div
              className="sa-page-right"
              style={{
                opacity: detailReady ? 1 : 0,
                transform: detailReady ? "translateY(0)" : "translateY(12px)",
                transition:
                  "opacity 0.5s ease, transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1)",
              }}
            >
              <div className="sa-page-kicker">
                {selectedPrint.category} {"//"} {selectedPrint.discipline}
              </div>
              <h1 className="sa-page-title">{selectedPrint.title}</h1>
              <p className="sa-page-artist">
                {selectedPrint.artist} · {selectedPrint.year}
              </p>
              <p className="sa-page-desc">{selectedPrint.description}</p>

              <div className="sa-sci-table">
                {selectedPrint.metrics.map((m) => (
                  <div key={m.label} className="sa-sci-row">
                    <span className="sa-sci-row-k">{m.label}</span>
                    <span className="sa-sci-row-v">{m.value}</span>
                  </div>
                ))}
              </div>

              <div className="sa-study-section">
                <h2 className="sa-study-heading">&gt; Method &amp; Record</h2>
                <p className="sa-study-body">{selectedPrint.methodology}</p>
                {selectedPrint.fullText.map((para, i) => (
                  <p key={i} className="sa-study-body">
                    {para}
                  </p>
                ))}
              </div>

              <div className="sa-epoch-lines">
                <div>
                  <span
                    className="sa-mono"
                    style={{
                      fontSize: "10px",
                      letterSpacing: "0.14em",
                      color: "var(--ink-60)",
                    }}
                  >
                    2026 BASELINE —{" "}
                  </span>
                  {selectedPrint.baseline2026}
                </div>
                <div>
                  <span
                    className="sa-mono"
                    style={{
                      fontSize: "10px",
                      letterSpacing: "0.14em",
                      color: "var(--accent)",
                    }}
                  >
                    2126 REALITY —{" "}
                  </span>
                  {selectedPrint.reality2126}
                </div>
              </div>
            </div>
          </div>

          <div className="sa-band">
            <div className="sa-band-inner">
              <div className="sa-band-head-row">
                <h2 className="sa-band-head">&gt; More in the archive</h2>
                <button
                  type="button"
                  className="sa-back-btn"
                  onClick={triggerExitToStation}
                >
                  Continue to 2026 →
                </button>
              </div>
              <div className="sa-band-row">
                {relatedPrints.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    className="sa-card"
                    onClick={(e) =>
                      openPrintDossier(
                        rel,
                        e.currentTarget
                          .querySelector(".sa-card-img")
                          ?.getBoundingClientRect()
                      )
                    }
                  >
                    <GalleryImageBox
                      imageUrl={rel.imageUrl}
                      alt={rel.title}
                      className="sa-card-img"
                    />
                    <div
                      className="sa-cond"
                      style={{
                        fontSize: "15px",
                        fontWeight: 500,
                        marginTop: "10px",
                        textTransform: "uppercase",
                        letterSpacing: "0.02em",
                      }}
                    >
                      {rel.title}
                    </div>
                    <div
                      className="sa-mono"
                      style={{
                        fontSize: "10px",
                        letterSpacing: "0.14em",
                        color: "var(--accent)",
                        marginTop: "4px",
                      }}
                    >
                      {rel.year} · {rel.category}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </article>
      )}

      <div
        ref={flyerRef}
        style={{
          position: "fixed",
          display: "none",
          zIndex: 50,
          pointerEvents: "none",
          boxShadow: "0 18px 46px rgba(0, 0, 0, 0.7)",
        }}
      />
    </div>
  );
}
