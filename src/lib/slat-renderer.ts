export interface SlatLayerConfig {
  gamma?: number;
  blackPoint?: number;
  whitePoint?: number;
  threshold?: number;
  xSquares?: number;
  ySquares?: number;
  minSquareWidth?: number; // fraction e.g. -0.02
  maxSquareWidth?: number; // fraction e.g. 1.02
  x?: number; // percentage of canvas width (e.g. 0..100 or negative)
  y?: number; // percentage of canvas height
  width?: number; // percentage of canvas width
  height?: number; // percentage of canvas height OR vw-scaled if heightMode === 'vw'
  heightMode?: "pct" | "vw";
  bgOpacity?: number;
  fillOpacity?: number;
}

export interface SlatLayer {
  id: string;
  source: HTMLCanvasElement | HTMLImageElement;
  dynamic?: boolean; // true if canvas animates per frame
  flipX?: boolean;
  flipY?: boolean;
  cut?: number;
  fade?: number;
  config: SlatLayerConfig;
}

export interface SlatCanvasController {
  updateLayers: (updater: (layers: SlatLayer[]) => void) => void;
  setColors: (bgHex: string, fillHex: string) => void;
  destroy: () => void;
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

const VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec2 v_uv;

  uniform sampler2D u_tex;
  uniform vec2 u_res;
  uniform vec2 u_texel;
  uniform vec4 u_rect; // x, glY_bottom, w, h in GL pixels
  uniform vec2 u_grid; // xSquares, ySquares
  uniform vec4 u_levels; // gamma, blackPoint, whitePoint, threshold
  uniform vec2 u_barRange; // minW, maxW
  uniform vec3 u_bg;
  uniform vec3 u_fill;
  uniform vec2 u_opacities; // bgOpacity, fillOpacity
  uniform vec2 u_flip; // flipX, flipY (0 or 1)
  uniform vec2 u_edge; // cut, fade

  bool isHidden(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return true;
    vec4 s = texture2D(u_tex, uv);
    if (s.a < 0.01) return true;
    if (s.r < u_edge.x && s.g < u_edge.x && s.b < u_edge.x) return true;
    return false;
  }

  void main() {
    vec2 px = vec2(v_uv.x * u_res.x, v_uv.y * u_res.y);

    if (px.x < u_rect.x || px.x > u_rect.x + u_rect.z || px.y < u_rect.y || px.y > u_rect.y + u_rect.w) {
      discard;
    }

    // Local 0..1 coordinates inside layer (y=0 at top of layer, y=1 at bottom)
    vec2 lc = vec2(
      (px.x - u_rect.x) / u_rect.z,
      1.0 - (px.y - u_rect.y) / u_rect.w
    );

    vec2 ci = floor(lc * u_grid);
    vec2 cellLocal = fract(lc * u_grid);
    vec2 cc0 = (ci + 0.5) / u_grid;

    vec2 sampleUv = vec2(
      u_flip.x > 0.5 ? 1.0 - cc0.x : cc0.x,
      u_flip.y > 0.5 ? cc0.y : 1.0 - cc0.y
    );

    if (isHidden(sampleUv)) {
      if (u_opacities.x > 0.001) {
        gl_FragColor = vec4(u_bg, u_opacities.x);
      } else {
        discard;
      }
      return;
    }

    // Neighbor erosion pass (8 neighbors)
    if (u_edge.x > 0.0) {
      for (int ox = -1; ox <= 1; ox++) {
        for (int oy = -1; oy <= 1; oy++) {
          if (ox == 0 && oy == 0) continue;
          if (isHidden(sampleUv + vec2(float(ox), float(oy)) * u_texel)) {
            if (u_opacities.x > 0.001) {
              gl_FragColor = vec4(u_bg, u_opacities.x);
            } else {
              discard;
            }
            return;
          }
        }
      }
    }

    vec4 texCol = texture2D(u_tex, sampleUv);
    vec3 rgb = pow(max(texCol.rgb, vec3(0.0001)), vec3(u_levels.x));

    float denom = u_levels.z - u_levels.y;
    if (abs(denom) < 0.001) denom = 0.001;
    rgb = clamp((rgb * 255.0 - u_levels.y) / denom, 0.0, 1.0);

    float br = ((rgb.r + rgb.g + rgb.b) / 3.0) * texCol.a;

    if (u_edge.y > 0.001) {
      br = mix(br, 1.0, 1.0 - smoothstep(0.0, u_edge.y, 1.0 - lc.y));
    }

    if (br > u_levels.w / 255.0) {
      if (u_opacities.x > 0.001) {
        gl_FragColor = vec4(u_bg, u_opacities.x);
      } else {
        discard;
      }
      return;
    }

    float lw = (1.0 - br) * (u_barRange.y - u_barRange.x) + u_barRange.x;
    if (abs(cellLocal.x - 0.5) < lw * 0.5) {
      gl_FragColor = vec4(u_fill, u_opacities.y);
    } else if (u_opacities.x > 0.001) {
      gl_FragColor = vec4(u_bg, u_opacities.x);
    } else {
      discard;
    }
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  src: string
): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  return shader;
}

function downscaleSourceToGrid(
  source: HTMLCanvasElement | HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  tw: number,
  th: number
) {
  const sw =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const sh =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  if (sw === 0 || sh === 0) return;

  targetCanvas.width = tw;
  targetCanvas.height = th;
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, tw, th);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, sw, sh, 0, 0, tw, th);
}

/**
 * WebGL Slat Canvas Renderer ported faithfully from the Savarra specification.
 * Redraws procedural artwork and telemetry layers as rows of vertical bars
 * whose width tracks local brightness, tweenable live with GSAP ScrollTrigger.
 */
export function createSlatCanvas(
  canvas: HTMLCanvasElement,
  initialLayers: SlatLayer[],
  options: { bg: string; fill: string }
): SlatCanvasController {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
  });

  if (!gl) {
    return {
      updateLayers: () => {},
      setColors: () => {},
      destroy: () => {},
    };
  }

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const prog = gl.createProgram()!;
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );

  const posLoc = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "u_res");
  const uTexel = gl.getUniformLocation(prog, "u_texel");
  const uRect = gl.getUniformLocation(prog, "u_rect");
  const uGrid = gl.getUniformLocation(prog, "u_grid");
  const uLevels = gl.getUniformLocation(prog, "u_levels");
  const uBarRange = gl.getUniformLocation(prog, "u_barRange");
  const uBg = gl.getUniformLocation(prog, "u_bg");
  const uFill = gl.getUniformLocation(prog, "u_fill");
  const uOpacities = gl.getUniformLocation(prog, "u_opacities");
  const uFlip = gl.getUniformLocation(prog, "u_flip");
  const uEdge = gl.getUniformLocation(prog, "u_edge");

  let bgRgb = hexToRgb01(options.bg);
  let fillRgb = hexToRgb01(options.fill);

  const layers = initialLayers;
  const layerResources = layers.map((layer) => {
    const tex = gl.createTexture()!;
    const gridW = Math.max(12, Math.round((layer.config.xSquares ?? 100) * 3));
    const gridH = Math.max(12, Math.round((layer.config.ySquares ?? 100) * 3));
    const scratch = document.createElement("canvas");
    downscaleSourceToGrid(layer.source, scratch, gridW, gridH);

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratch);

    return { tex, scratch, gridW, gridH };
  });

  let cssW = canvas.clientWidth || window.innerWidth;
  let cssH = canvas.clientHeight || window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let inViewport = true;
  let rafId = 0;

  const resize = () => {
    cssW = Math.max(1, canvas.clientWidth);
    cssH = Math.max(1, canvas.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const io = new IntersectionObserver(
    (entries) => {
      inViewport = entries.some((e) => e.isIntersecting);
    },
    { rootMargin: "20% 0px 20% 0px" }
  );
  io.observe(canvas);

  const renderFrame = () => {
    if (inViewport && canvas.width > 0 && canvas.height > 0) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform3f(uBg, bgRgb[0], bgRgb[1], bgRgb[2]);
      gl.uniform3f(uFill, fillRgb[0], fillRgb[1], fillRgb[2]);

      layers.forEach((layer, i) => {
        const res = layerResources[i];
        const cfg = layer.config;
        const xg = cfg.xSquares ?? 100;
        const yg = cfg.ySquares ?? 100;

        if (layer.dynamic) {
          downscaleSourceToGrid(layer.source, res.scratch, res.gridW, res.gridH);
          gl.bindTexture(gl.TEXTURE_2D, res.tex);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            res.scratch
          );
        } else {
          gl.bindTexture(gl.TEXTURE_2D, res.tex);
        }

        const rx = ((cfg.x ?? 0) / 100) * canvas.width;
        const ryTop = ((cfg.y ?? 0) / 100) * canvas.height;
        const rw = ((cfg.width ?? 100) / 100) * canvas.width;
        const rh =
          cfg.heightMode === "vw"
            ? ((cfg.height ?? 40) / 100) * canvas.width
            : ((cfg.height ?? 100) / 100) * canvas.height;
        const glY = canvas.height - ryTop - rh;

        gl.uniform2f(uTexel, 1 / res.gridW, 1 / res.gridH);
        gl.uniform4f(uRect, rx, glY, rw, rh);
        gl.uniform2f(uGrid, xg, yg);
        gl.uniform4f(
          uLevels,
          cfg.gamma ?? 1,
          cfg.blackPoint ?? 0,
          cfg.whitePoint ?? 255,
          cfg.threshold ?? 255
        );
        gl.uniform2f(uBarRange, cfg.minSquareWidth ?? -0.02, cfg.maxSquareWidth ?? 1.02);
        gl.uniform2f(uOpacities, cfg.bgOpacity ?? 1, cfg.fillOpacity ?? 1);
        gl.uniform2f(uFlip, layer.flipX ? 1 : 0, layer.flipY ? 1 : 0);
        gl.uniform2f(uEdge, layer.cut ?? 0.03, layer.fade ?? 0);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
    }
    rafId = requestAnimationFrame(renderFrame);
  };

  rafId = requestAnimationFrame(renderFrame);

  return {
    updateLayers: (updater) => updater(layers),
    setColors: (bgHex, fillHex) => {
      bgRgb = hexToRgb01(bgHex);
      fillRgb = hexToRgb01(fillHex);
    },
    destroy: () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      layerResources.forEach((r) => gl.deleteTexture(r.tex));
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}

// =========================================================================
// 2026 Implementation Action Cards & Procedural Botanical / Observatory Art
// =========================================================================

export interface Action2026Card {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  horizon: string;
  metricsSummary: string;
  summary: string;
  steps2026: string[];
  outcome2126: string;
}

export const ACTION_2026_ITEMS: Action2026Card[] = [
  {
    id: "photonic",
    code: "01 · Integrated Photonics",
    title: "Zero-Joule Optical Mesh",
    subtitle: "Replacing copper data-center interconnects with ambient optical lattices",
    horizon: "2026 — 2041",
    metricsSummary: "0.3% power draw · Zero evaporative cooling",
    summary:
      "Computing does not have to exhaust river basins. Co-packaged optical waveguides run dense matrix operations at room temperature using a fraction of 2026 electricity.",
    steps2026: [
      "Adopt optical chip-to-chip interconnects in new regional compute clusters.",
      "Eliminate freshwater evaporative towers near drought-stressed watersheds.",
      "Standardize open foundry kits for silicon-nitride photonics.",
    ],
    outcome2126:
      "Regional compute cities run at 0.3% of 2026 energy demand with zero freshwater withdrawal.",
  },
  {
    id: "kelp",
    code: "02 · Marine Restoration",
    title: "Deep-Shelf Kelp Corridors",
    subtitle: "Biological ocean carbon drawdown instead of upper-atmosphere aerosols",
    horizon: "2026 — 2074",
    metricsSummary: "11.4 Gt CO₂ / year · +0.18 pH recovery",
    summary:
      "Rather than spraying reflective sulfur across the upper sky, automated macroalgae uplift corridors along cold shelves heal ocean acidification safely.",
    steps2026: [
      "Deploy modular deep-water kelp frames along cold continental upwellings.",
      "Sink harvested mineralized biomass safely below the 180-meter thermocline.",
      "Expand open coastal carbonate monitoring buoys.",
    ],
    outcome2126:
      "Forty continental corridors stabilize coastal ecosystems and draw down gigatons of excess carbon annually.",
  },
  {
    id: "accord",
    code: "03 · Public Solvency",
    title: "The Century Accord",
    subtitle: "Auditing municipal land, water, and energy infrastructure on a 100-year ledger",
    horizon: "2026 — 2062",
    metricsSummary: "100-year horizon · Zero future discounting",
    summary:
      "Technical tools fail without long-horizon accounting. Binding soil and aquifer solvency rules ensure decisions made today do not bankrupt generations in 2126.",
    steps2026: [
      "Require 100-year aquifer and topsoil balance checks on public energy charters.",
      "Publish open local atmospheric and water telemetry alongside fiscal budgets.",
      "Empower independent long-term citizen review panels.",
    ],
    outcome2126:
      "Public infrastructure compounds urban topsoil by 1.9% per year and cools summer cities by 6.4 °C.",
  },
];

/**
 * Generates an organic multi-branched acacia / observatory botanical silhouette
 * on black for WebGL Slat rendering in Prologue & Section 3.
 */
export function createBotanicalCanopyCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 960;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 720, 960);

  const drawBranch = (
    x: number,
    y: number,
    len: number,
    angle: number,
    depth: number,
    thickness: number
  ) => {
    if (depth <= 0) return;
    const x2 = x + Math.cos(angle) * len;
    const y2 = y + Math.sin(angle) * len;

    ctx.strokeStyle = `rgba(255,255,255,${0.55 + depth * 0.06})`;
    ctx.lineWidth = thickness;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (x2 - x) * 0.45, y - 10, x2, y2);
    ctx.stroke();

    if (depth <= 3) {
      const grad = ctx.createRadialGradient(x2, y2, 4, x2, y2, 74);
      grad.addColorStop(0, "rgba(255,255,255,0.68)");
      grad.addColorStop(0.6, "rgba(180,180,180,0.22)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x2, y2, 78, 28, angle * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    drawBranch(x2, y2, len * 0.72, angle - 0.36, depth - 1, thickness * 0.68);
    drawBranch(x2, y2, len * 0.7, angle + 0.31, depth - 1, thickness * 0.68);
  };

  drawBranch(360, 930, 220, -Math.PI / 2, 6, 18);
  return canvas;
}

/**
 * Generates an observatory dish + mountain horizon ridge silhouette on black.
 */
export function createObservatoryHorizonCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 960, 540);

  // Soft distant plateau ridge
  ctx.beginPath();
  ctx.moveTo(0, 540);
  for (let x = 0; x <= 960; x += 12) {
    const h =
      350 -
      Math.sin(x * 0.008) * 34 -
      Math.cos(x * 0.021) * 18 -
      Math.exp(-Math.pow((x - 620) / 140, 2)) * 55;
    ctx.lineTo(x, h);
  }
  ctx.lineTo(960, 540);
  ctx.closePath();
  const rGrad = ctx.createLinearGradient(0, 260, 0, 540);
  rGrad.addColorStop(0, "rgba(235,235,235,0.55)");
  rGrad.addColorStop(1, "rgba(90,90,90,0.18)");
  ctx.fillStyle = rGrad;
  ctx.fill();

  // Parabolic Array 04 Dish
  ctx.save();
  ctx.translate(310, 325);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, 92, 34, 0, 0, Math.PI);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(0, -78);
  ctx.lineTo(40, 0);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  return canvas;
}

/**
 * Animated flock of birds / light-wing atmospheric probes drawn on black canvas
 * every frame so the WebGL Slat renderer turns wingbeats into live vertical bars.
 */
export function createAnimatedFlockCanvas(): {
  canvas: HTMLCanvasElement;
  step: (tSec: number) => void;
} {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 480;
  const ctx = canvas.getContext("2d")!;

  const birds = [
    { bx: 120, by: 200, s: 1.0, ph: 0.2 },
    { bx: 185, by: 165, s: 0.85, ph: 1.4 },
    { bx: 240, by: 225, s: 1.05, ph: 2.3 },
    { bx: 300, by: 185, s: 0.78, ph: 3.1 },
    { bx: 350, by: 245, s: 0.9, ph: 4.4 },
    { bx: 205, by: 270, s: 0.72, ph: 5.2 },
  ];

  const step = (tSec: number) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, 480, 480);

    ctx.strokeStyle = "#ffffff";
    ctx.lineCap = "round";

    for (const b of birds) {
      const flap = Math.sin(tSec * 5.2 + b.ph);
      const bobY = b.by + Math.cos(tSec * 2.1 + b.ph) * 8;
      const span = 34 * b.s;
      const tipY = bobY - flap * 16 * b.s;

      ctx.lineWidth = 4.2 * b.s;
      ctx.beginPath();
      ctx.moveTo(b.bx - span, tipY);
      ctx.quadraticCurveTo(b.bx - span * 0.45, bobY - 8 * flap, b.bx, bobY);
      ctx.quadraticCurveTo(b.bx + span * 0.45, bobY - 8 * flap, b.bx + span, tipY);
      ctx.stroke();
    }
  };

  step(0);
  return { canvas, step };
}

/**
 * Exact 600x200 Savarra multi-harmonic seeded wavy vertical band gradient.
 */
export function createBandWaveCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 200;
  const ctx = canvas.getContext("2d")!;

  let seed = 11;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 600; i++) {
    const rand = nextRand();
    const lift = 0.5 + 0.3 * Math.sin((i / 600) * Math.PI * 2.2 + 1.3) + rand * 0.12;
    const stopY = Math.max(0.08, Math.min(0.92, 0.6 - lift * 0.4));

    const grad = ctx.createLinearGradient(0, 0, 0, 200);
    grad.addColorStop(0, "rgb(4,4,4)");
    grad.addColorStop(stopY, "rgb(60,60,60)");
    grad.addColorStop(1, "rgb(255,255,255)");
    ctx.fillStyle = grad;
    ctx.fillRect(i, 0, 1, 200);
  }

  return canvas;
}

/**
 * Generates a 2048x2048 2x2 sheet for the three 2026 Implementation Cards
 * (TL Photonic Mesh, TR Coastal Kelp, BL Century Accord).
 */
export function createActionCardsSheet(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1600;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#080b10";
  ctx.fillRect(0, 0, 1600, 1600);

  const quadrants = [
    { x: 0, y: 0, bg0: "#0d161d", bg1: "#172b35", accent: "#8fd3b6", idx: 0 },
    { x: 800, y: 0, bg0: "#0d1a16", bg1: "#18332a", accent: "#a8e6cf", idx: 1 },
    { x: 0, y: 800, bg0: "#14121b", bg1: "#252031", accent: "#d8b896", idx: 2 },
  ];

  quadrants.forEach((q) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(q.x, q.y, 800, 800);
    ctx.clip();

    const g = ctx.createLinearGradient(q.x, q.y, q.x + 800, q.y + 800);
    g.addColorStop(0, q.bg0);
    g.addColorStop(1, q.bg1);
    ctx.fillStyle = g;
    ctx.fillRect(q.x, q.y, 800, 800);

    const cx = q.x + 400;
    const cy = q.y + 390;

    if (q.idx === 0) {
      // Optical waveguides grid
      ctx.strokeStyle = `${q.accent}55`;
      ctx.lineWidth = 2.5;
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(q.x + 80, cy + i * 44);
        ctx.bezierCurveTo(cx - 80, cy + i * 16, cx + 80, cy - i * 16, q.x + 720, cy + i * 44);
        ctx.stroke();
      }
      ctx.fillStyle = `${q.accent}28`;
      ctx.beginPath();
      ctx.arc(cx, cy, 130, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = q.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (q.idx === 1) {
      // Kelp sea shelf ascending ribbons
      for (let k = -4; k <= 4; k++) {
        ctx.beginPath();
        const bx = cx + k * 54;
        ctx.moveTo(bx, q.y + 760);
        for (let yy = 0; yy <= 560; yy += 14) {
          ctx.lineTo(bx + Math.sin(yy * 0.025 + k) * 32, q.y + 760 - yy);
        }
        ctx.strokeStyle = k === 0 ? q.accent : `${q.accent}66`;
        ctx.lineWidth = k === 0 ? 5 : 2.5;
        ctx.stroke();
      }
    } else {
      // 100-Year Meridian Treaty compass
      ctx.strokeStyle = `${q.accent}aa`;
      ctx.lineWidth = 2.5;
      for (let r = 70; r <= 230; r += 40) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx - 250, cy);
      ctx.lineTo(cx + 250, cy);
      ctx.moveTo(cx, cy - 250);
      ctx.lineTo(cx, cy + 250);
      ctx.strokeStyle = "#ecebe4";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  });

  return canvas.toDataURL("image/png");
}
