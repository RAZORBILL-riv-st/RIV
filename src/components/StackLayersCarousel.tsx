"use client";

import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Globe,
  HardDrive,
  Lock,
  Users,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import {
  createBox,
  drawPolyline3D,
  drawShadedBox,
  project,
  rotatePoint,
  type Point3D,
} from "@/lib/canvas3d";
import { RazorbillLogo } from "./RazorbillLogo";

type LayerId = "brand" | "access" | "team" | "vault";

interface LayerSlide {
  id: LayerId;
  step: string;
  label: string;
  title: string;
  sub: string;
  objectCaption: string;
  highlights: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const LAYERS: LayerSlide[] = [
  {
    id: "brand",
    step: "01",
    label: "STUDIO WEBSITE",
    title: "1. Your Own Studio Website",
    sub: "Clients visit your domain and see your brand, your colors, and your gallery style—never Razorbill's.",
    objectCaption: "3D Interactive Object · Custom Browser & Floating Gallery Cards",
    highlights: ["Custom Domain", "Your Brand Identity", "Curated Client Portals"],
    icon: Globe,
  },
  {
    id: "access",
    step: "02",
    label: "PRIVATE ACCESS",
    title: "2. Private Link Protection",
    sub: "Only invited clients and approved team members can open albums, with temporary links that expire automatically.",
    objectCaption: "3D Interactive Object · Encrypted Padlock & Expiring Token Rings",
    highlights: ["Signed Expiring URLs", "Zero Public Indexing", "Client Pin Gates"],
    icon: Lock,
  },
  {
    id: "team",
    step: "03",
    label: "STUDIO DATA",
    title: "3. Organized Studio Records",
    sub: "Every studio has its own separate space for albums, photographer roles, and client permissions.",
    objectCaption: "3D Interactive Object · Isolated Studio Core & Role Nodes",
    highlights: ["Tenant Isolation", "Photographer & Editor Roles", "Clean Audit Trail"],
    icon: Users,
  },
  {
    id: "vault",
    step: "04",
    label: "CLOUD VAULT",
    title: "4. Secure Cloud Photo Vault",
    sub: "Your full-resolution photos stay safely stored in private cloud vaults and load fast anywhere in the world.",
    objectCaption: "3D Interactive Object · Multi-Bay Cloud Vault & Edge Sync",
    highlights: ["Private S3 Storage", "Automated Snapshots", "Global Edge Delivery"],
    icon: HardDrive,
  },
];

function drawWebsiteScene(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  zoom: number,
  clock: number,
  pulse: number
) {
  const browserBody = createBox(-106, 106, -68, 68, 10, 26);
  const topBar = createBox(-98, 98, -60, -42, -2, 10);
  const cardLeft = createBox(-90, -34, -28, 48, -22 - pulse * 10, -10 - pulse * 10);
  const cardCenter = createBox(-26, 30, -34, 52, -40 - pulse * 16, -26 - pulse * 16);
  const cardRight = createBox(38, 90, -24, 48, -56 - pulse * 12, -44 - pulse * 12);

  drawShadedBox(ctx, browserBody, cx, cy, rx, ry, zoom, 0.55, 22);
  drawShadedBox(ctx, topBar, cx, cy, rx, ry, zoom, 0.72, 34);

  // Browser window traffic dots in top-left of address bar
  [-86, -76, -66].forEach((dotX, idx) => {
    const p = project(rotatePoint({ x: dotX, y: -51, z: -3 }, rx, ry), cx, cy, 460, zoom);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2 * zoom, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.45 + idx * 0.18})`;
    ctx.fill();
  });

  // Floating depth gallery cards hovering in front of the browser viewport
  const bob1 = Math.sin(clock * 1.4) * 3;
  const bob2 = Math.sin(clock * 1.4 + 1.2) * 3.5;
  const bob3 = Math.sin(clock * 1.4 + 2.4) * 3;

  const shiftBoxY = (box: ReturnType<typeof createBox>, dy: number) => ({
    ...box,
    verts: box.verts.map((v) => ({ ...v, y: v.y + dy })),
  });

  drawShadedBox(ctx, shiftBoxY(cardLeft, bob1), cx, cy, rx, ry, zoom, 0.65, 28);
  drawShadedBox(ctx, shiftBoxY(cardCenter, bob2), cx, cy, rx, ry, zoom, 0.85, 40);
  drawShadedBox(ctx, shiftBoxY(cardRight, bob3), cx, cy, rx, ry, zoom, 0.75, 32);

  // Minimalist inner horizon framing inside the center featured gallery card
  drawPolyline3D(
    ctx,
    [
      { x: -18, y: -22 + bob2, z: -42 - pulse * 16 },
      { x: 22, y: -22 + bob2, z: -42 - pulse * 16 },
      { x: 22, y: 24 + bob2, z: -42 - pulse * 16 },
      { x: -18, y: 24 + bob2, z: -42 - pulse * 16 },
    ],
    cx,
    cy,
    rx,
    ry,
    zoom,
    "rgba(255, 255, 255, 0.45)",
    1.1,
    true
  );
}

function drawAccessScene(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  zoom: number,
  clock: number,
  pulse: number
) {
  const shackleLift = pulse * 12;
  const lockBody = createBox(-52, 52, -10, 66, -22, 22);
  const collar = createBox(-44, 44, -20, -10, -18, 18);

  // 3D arched shackle (front & back loop for depth)
  const archSegs = 24;
  const buildArch = (zOff: number): Point3D[] => {
    const pts: Point3D[] = [];
    for (let i = 0; i <= archSegs; i++) {
      const a = Math.PI + (i / archSegs) * Math.PI;
      pts.push({
        x: Math.cos(a) * 32,
        y: Math.sin(a) * 38 - 20 - shackleLift,
        z: zOff,
      });
    }
    return pts;
  };
  drawPolyline3D(ctx, buildArch(6), cx, cy, rx, ry, zoom, "rgba(255,255,255,0.35)", 3);
  drawPolyline3D(ctx, buildArch(-6), cx, cy, rx, ry, zoom, "rgba(255,255,255,0.82)", 3);

  // Outer & inner tilted orbiting token rings
  const ringSegs = 40;
  const buildRing = (radius: number, tiltA: number, tiltB: number, spin: number): Point3D[] => {
    const pts: Point3D[] = [];
    for (let i = 0; i <= ringSegs; i++) {
      const t = (i / ringSegs) * Math.PI * 2 + spin;
      const base = { x: Math.cos(t) * radius, y: Math.sin(t) * radius, z: 0 };
      pts.push(rotatePoint(base, tiltA, tiltB));
    }
    return pts;
  };

  drawPolyline3D(
    ctx,
    buildRing(94 + pulse * 8, 1.05, 0.35, clock * 0.6),
    cx,
    cy,
    rx,
    ry,
    zoom,
    "rgba(255, 255, 255, 0.32)",
    1.15,
    true
  );
  drawPolyline3D(
    ctx,
    buildRing(108 + pulse * 10, -0.95, -0.45, -clock * 0.45),
    cx,
    cy,
    rx,
    ry,
    zoom,
    "rgba(255, 255, 255, 0.22)",
    1.0,
    true
  );

  drawShadedBox(ctx, lockBody, cx, cy, rx, ry, zoom, 0.78, 30);
  drawShadedBox(ctx, collar, cx, cy, rx, ry, zoom, 0.85, 40);

  // Keyhole core & glowing verification node on front face
  const keyhole = project(rotatePoint({ x: 0, y: 22, z: -24 }, rx, ry), cx, cy, 460, zoom);
  ctx.beginPath();
  ctx.arc(keyhole.x, keyhole.y, (7 + pulse * 2.5) * zoom, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.fill();
}

function drawTeamScene(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  zoom: number,
  clock: number,
  pulse: number
) {
  // Base isolated studio record plates
  const basePlate = createBox(-92, 92, 54, 66, -68, 68);
  const midPlate = createBox(-68, 68, 34, 46, -50, 50);
  const coreCube = createBox(-28, 28, -28, 28, -28, 28);

  drawShadedBox(ctx, basePlate, cx, cy, rx, ry, zoom, 0.4, 18);
  drawShadedBox(ctx, midPlate, cx, cy, rx, ry, zoom, 0.55, 26);

  // Orbiting 3D role nodes (Photographer, Editor, Producer)
  const orbitRadius = 86 + pulse * 8;
  const nodeOffsets = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  const nodeCenters: Point3D[] = nodeOffsets.map((offset, idx) => {
    const angle = offset + clock * 0.5;
    return {
      x: Math.cos(angle) * orbitRadius,
      y: -26 + Math.sin(clock * 1.4 + idx) * 8,
      z: Math.sin(angle) * orbitRadius,
    };
  });

  // Perspective connection beams from core to role nodes
  nodeCenters.forEach((center, idx) => {
    drawPolyline3D(
      ctx,
      [{ x: 0, y: 0, z: 0 }, center],
      cx,
      cy,
      rx,
      ry,
      zoom,
      idx === 0 ? "rgba(255, 255, 255, 0.72)" : "rgba(255, 255, 255, 0.34)",
      idx === 0 ? 1.5 : 1.05
    );
  });

  drawShadedBox(ctx, coreCube, cx, cy, rx, ry, zoom, 0.85, 40);

  nodeCenters.forEach((c, idx) => {
    const s = idx === 0 ? 17 : 14;
    const nodeBox = createBox(c.x - s, c.x + s, c.y - s, c.y + s, c.z - s, c.z + s);
    drawShadedBox(ctx, nodeBox, cx, cy, rx, ry, zoom, idx === 0 ? 0.9 : 0.6, idx === 0 ? 46 : 28);
  });
}

function drawVaultScene(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  zoom: number,
  clock: number,
  pulse: number
) {
  const outerChassis = createBox(-58, 58, -70, 74, -30, 30);
  const shieldLeft = createBox(-72, -58, -56, 62, -20, 20);
  const shieldRight = createBox(58, 72, -56, 62, -20, 20);

  drawShadedBox(ctx, outerChassis, cx, cy, rx, ry, zoom, 0.68, 22);
  drawShadedBox(ctx, shieldLeft, cx, cy, rx, ry, zoom, 0.45, 16);
  drawShadedBox(ctx, shieldRight, cx, cy, rx, ry, zoom, 0.45, 16);

  // 4 stacked storage drive trays protruding slightly from the vault front
  const bayYs = [-50, -20, 10, 40];
  bayYs.forEach((yTop, idx) => {
    const tray = createBox(-46, 46, yTop, yTop + 20, -38 - pulse * 6, -24);
    const activeGlow = Math.sin(clock * 2.2 - idx * 0.9) > 0.2 || pulse > 0.2;
    drawShadedBox(ctx, tray, cx, cy, rx, ry, zoom, activeGlow ? 0.85 : 0.45, activeGlow ? 38 : 24);

    // Status LED dot on each drive bay
    const led = project(
      rotatePoint({ x: -34, y: yTop + 10, z: -40 - pulse * 6 }, rx, ry),
      cx,
      cy,
      460,
      zoom
    );
    ctx.beginPath();
    ctx.arc(led.x, led.y, 2.4 * zoom, 0, Math.PI * 2);
    ctx.fillStyle = activeGlow ? "rgba(255, 255, 255, 0.95)" : "rgba(161, 161, 170, 0.45)";
    ctx.fill();
  });

  // Floating cloud-edge data packets orbiting above the vault tower
  [0, 1, 2].forEach((idx) => {
    const a = (idx * Math.PI * 2) / 3 + clock * 0.7;
    const px = Math.cos(a) * 56;
    const py = -90 + Math.sin(clock * 1.8 + idx) * 5;
    const pz = Math.sin(a) * 32;
    drawPolyline3D(
      ctx,
      [{ x: px, y: py + 8, z: pz }, { x: px * 0.45, y: -70, z: pz * 0.45 }],
      cx,
      cy,
      rx,
      ry,
      zoom,
      "rgba(255, 255, 255, 0.28)",
      1
    );
    const packet = createBox(px - 8, px + 8, py - 8, py + 8, pz - 8, pz + 8);
    drawShadedBox(ctx, packet, cx, cy, rx, ry, zoom, 0.85, 42);
  });
}

function LayerScene3D({
  sceneId,
  active,
}: {
  sceneId: LayerId;
  active: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.14, y: -0.08 });
  const pulseRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let clock = 0;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(300, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const drawFrame = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 520;
      const h = rect.height || 420;
      const cx = w / 2;
      const cy = h / 2 + 8;
      const zoom = Math.min(2.15, Math.max(1.2, Math.min(w / 255, h / 210)));

      ctx.clearRect(0, 0, w, h);

      if (!prefersReducedMotion && active) {
        clock += 0.016;
      }
      if (pulseRef.current > 0.01) {
        pulseRef.current *= 0.91;
      } else {
        pulseRef.current = 0;
      }

      const rx = -0.22 + Math.cos(clock * 0.65) * 0.06 + pointerRef.current.y * 0.4;
      const ry = Math.sin(clock * 0.55) * 0.3 + pointerRef.current.x * 0.65;

      if (sceneId === "brand") {
        drawWebsiteScene(ctx, cx, cy, rx, ry, zoom, clock, pulseRef.current);
      } else if (sceneId === "access") {
        drawAccessScene(ctx, cx, cy, rx, ry, zoom, clock, pulseRef.current);
      } else if (sceneId === "team") {
        drawTeamScene(ctx, cx, cy, rx, ry, zoom, clock, pulseRef.current);
      } else {
        drawVaultScene(ctx, cx, cy, rx, ry, zoom, clock, pulseRef.current);
      }

      if (active && !prefersReducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    if (active && !prefersReducedMotion) {
      rafId = requestAnimationFrame(drawFrame);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active, sceneId]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={LAYERS.find((l) => l.id === sceneId)?.objectCaption}
      className="h-full w-full cursor-pointer"
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: (e.clientX - rect.left) / rect.width - 0.5,
          y: (e.clientY - rect.top) / rect.height - 0.5,
        };
      }}
      onClick={() => {
        pulseRef.current = 1;
      }}
    />
  );
}

/**
 * Instagram-Web-inspired 4-slide interactive showcase with topic-specific 3D objects.
 */
export function StackLayers3D() {
  const [activeLayer, setActiveLayer] = useState(0);
  const swipeStartX = useRef<number | null>(null);
  const current = LAYERS[activeLayer];

  const goPrev = () => setActiveLayer((prev) => Math.max(0, prev - 1));
  const goNext = () =>
    setActiveLayer((prev) => Math.min(LAYERS.length - 1, prev + 1));

  return (
    <section
      aria-roledescription="carousel"
      aria-label="How Razorbill Works interactive 3D slides"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") goPrev();
        else if (e.key === "ArrowRight") goNext();
      }}
      className="grid overflow-hidden rounded-2xl border border-hairline bg-white shadow-monolith focus:outline-none focus-visible:ring-2 focus-visible:ring-obsidian lg:grid-cols-12"
    >
      {/* Left: Windows Instagram Web Carousel Stage */}
      <div
        className="relative h-[380px] overflow-hidden bg-obsidian bg-arch-grid-dark select-none sm:h-[460px] lg:col-span-7 lg:h-full lg:min-h-[500px]"
        onPointerDown={(e) => {
          swipeStartX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (swipeStartX.current === null) return;
          const dx = e.clientX - swipeStartX.current;
          swipeStartX.current = null;
          if (dx > 52) goPrev();
          else if (dx < -52) goNext();
        }}
      >
        {/* Top IG-style Story/Carousel Segmented Progress Bars */}
        <div className="absolute left-4 right-4 top-3.5 z-20 flex items-center gap-1.5">
          {LAYERS.map((layer, idx) => (
            <button
              key={layer.id}
              type="button"
              aria-label={`Jump to slide ${idx + 1}: ${layer.title}`}
              onClick={() => setActiveLayer(idx)}
              className="group py-1 flex-1"
            >
              <span
                className={`block h-[3px] w-full rounded-full transition-opacity duration-300 ${
                  idx <= activeLayer
                    ? "bg-white opacity-100"
                    : "bg-white/30 opacity-70 group-hover:opacity-100"
                }`}
              />
            </button>
          ))}
        </div>

        {/* Top Header Pills (Topic Badge + IG Counter 1/4) */}
        <div className="pointer-events-none absolute left-4 right-4 top-8 z-20 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[11px] font-medium tracking-wider text-zinc-200 backdrop-blur-md">
            {current.step} · {current.label}
          </span>
          <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white tabular-nums backdrop-blur-md">
            {activeLayer + 1} / {LAYERS.length}
          </span>
        </div>

        {/* Sliding Horizontal Track */}
        <div
          className="flex h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{ transform: `translateX(-${activeLayer * 100}%)` }}
        >
          {LAYERS.map((layer, idx) => (
            <div key={layer.id} className="relative h-full w-full shrink-0">
              <LayerScene3D sceneId={layer.id} active={activeLayer === idx} />
            </div>
          ))}
        </div>

        {/* Floating IG-Web Left / Right Circular Carousel Chevrons */}
        {activeLayer > 0 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous slide"
            className="absolute left-3.5 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-obsidian shadow-lg backdrop-blur transition hover:scale-105 hover:bg-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {activeLayer < LAYERS.length - 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next slide"
            className="absolute right-3.5 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-obsidian shadow-lg backdrop-blur transition hover:scale-105 hover:bg-white"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        {/* Bottom IG Pagination Dots & Interactive Hint */}
        <div className="pointer-events-none absolute bottom-3.5 left-4 right-4 z-20 flex items-center justify-between">
          <span className="hidden text-[11px] text-zinc-400 sm:inline">
            Move cursor to orbit · Click 3D object to pulse
          </span>
          <div className="pointer-events-auto mx-auto flex items-center gap-1.5 sm:mx-0">
            {LAYERS.map((layer, idx) => {
              const isCurrent = idx === activeLayer;
              return (
                <button
                  key={layer.id}
                  type="button"
                  aria-label={`Select slide ${idx + 1}`}
                  aria-current={isCurrent ? "true" : undefined}
                  onClick={() => setActiveLayer(idx)}
                  className={`h-2 w-2 rounded-full transition duration-300 ${
                    isCurrent
                      ? "scale-125 bg-white opacity-100"
                      : "scale-90 bg-white opacity-40 hover:opacity-75"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Instagram Web Post Sidebar & Slide Topics */}
      <div className="flex flex-col justify-between border-t border-hairline bg-white lg:col-span-5 lg:border-l lg:border-t-0">
        {/* IG-style Post Header */}
        <div className="flex items-center justify-between border-b border-hairline px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-obsidian">
              <RazorbillLogo
                surface="dark"
                variant="mark"
                className="h-4 w-auto"
                alt="Razorbill Emblem"
              />
            </div>
            <div>
              <div className="flex items-center gap-1 text-xs font-semibold text-obsidian">
                <span>razorbill.vault</span>
                <BadgeCheck className="h-3.5 w-3.5 text-obsidian" />
              </div>
              <p className="text-[11px] text-slate">
                Architecture Slides · 4 Topics
              </p>
            </div>
          </div>
          <span className="rounded-full border border-hairline bg-paper px-2.5 py-1 text-[11px] font-medium text-ash">
            Layer {current.step}
          </span>
        </div>

        {/* Active Slide Caption + Key Highlights */}
        <div className="flex-1 space-y-5 p-5 sm:p-6" aria-live="polite">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-obsidian">
              {current.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ash">
              {current.sub}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {current.highlights.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-hairline bg-alabaster px-2.5 py-1 text-[11px] font-medium text-obsidian"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Clickable Slide Selector List */}
          <div className="space-y-1.5 border-t border-hairline pt-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate">
              All Slides
            </p>
            {LAYERS.map((layer, idx) => {
              const Icon = layer.icon;
              const active = idx === activeLayer;
              return (
                <button
                  key={layer.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveLayer(idx)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    active
                      ? "border-obsidian bg-obsidian text-white shadow-card"
                      : "border-transparent bg-paper text-obsidian hover:border-hairline"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-white" : "text-slate"
                      }`}
                    />
                    <span className="truncate text-xs font-semibold">
                      {layer.title}
                    </span>
                  </div>
                  <span
                    className={`ml-2 text-[11px] tabular-nums ${
                      active ? "text-zinc-300" : "text-slate"
                    }`}
                  >
                    {layer.step}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom IG-style Step Controls */}
        <div className="flex items-center justify-between border-t border-hairline bg-paper px-5 py-3">
          <button
            type="button"
            onClick={goPrev}
            disabled={activeLayer === 0}
            className="inline-flex items-center gap-1 rounded-full border border-hairline bg-white px-3.5 py-1.5 text-xs font-medium text-obsidian transition hover:border-obsidian disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <span className="text-xs font-medium text-ash tabular-nums">
            Slide {activeLayer + 1} of {LAYERS.length}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={activeLayer === LAYERS.length - 1}
            className="inline-flex items-center gap-1 rounded-full bg-obsidian px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-charcoal disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
