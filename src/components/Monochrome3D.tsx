"use client";

import React, { useEffect, useRef } from "react";
import {
  createBox,
  drawShadedBox,
  project,
  rotatePoint,
} from "@/lib/canvas3d";
import { RazorbillLogo } from "./RazorbillLogo";
export { StackLayers3D } from "./StackLayersCarousel";

/**
 * Interactive 3D Monochrome Studio Camera & Optical Aperture Lens.
 * Features a depth-shaded camera body, pentaprism viewfinder, top dials,
 * telescoping lens barrel with knurled rings, and a 6-blade mechanical iris.
 */
export function HeroVaultMonolith3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.18, y: -0.1 });
  const shutterPulseRef = useRef(0);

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
      canvas.height = Math.max(320, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const cameraBody = createBox(-98, 98, -48, 56, -24, 34);
    const prismHouse = createBox(-42, 42, -74, -48, -16, 26);
    const gripBlock = createBox(-98, -74, -44, 54, -32, -24);
    const shutterDial = createBox(56, 80, -60, -48, -10, 14);
    const modeDial = createBox(-82, -54, -58, -48, -8, 18);

    const drawLensRing = (
      radius: number,
      zFront: number,
      zBack: number,
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      zoom: number,
      fillDark: string,
      strokeColor: string,
      ticks = 0
    ) => {
      const segs = 36;
      const frontPts = [];
      const backPts = [];
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        const x = Math.cos(theta) * radius;
        const y = Math.sin(theta) * radius + 4;
        frontPts.push(project(rotatePoint({ x, y, z: zFront }, rx, ry), cx, cy, 460, zoom));
        backPts.push(project(rotatePoint({ x, y, z: zBack }, rx, ry), cx, cy, 460, zoom));
      }

      // Cylinder side wall
      for (let i = 0; i < segs; i++) {
        ctx.beginPath();
        ctx.moveTo(backPts[i].x, backPts[i].y);
        ctx.lineTo(backPts[i + 1].x, backPts[i + 1].y);
        ctx.lineTo(frontPts[i + 1].x, frontPts[i + 1].y);
        ctx.lineTo(frontPts[i].x, frontPts[i].y);
        ctx.closePath();
        ctx.fillStyle = fillDark;
        ctx.fill();
      }

      if (ticks > 0) {
        const step = Math.max(1, Math.floor(segs / ticks));
        for (let i = 0; i < segs; i += step) {
          ctx.beginPath();
          ctx.moveTo(backPts[i].x, backPts[i].y);
          ctx.lineTo(frontPts[i].x, frontPts[i].y);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      // Front rim
      ctx.beginPath();
      frontPts.forEach((p, i) =>
        i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)
      );
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    };

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 440;
      const h = rect.height || 460;
      const cx = w / 2;
      const cy = h / 2 + 4;
      const zoom = Math.min(3.85, Math.max(2.05, Math.min(w / 140, h / 118)));

      ctx.clearRect(0, 0, w, h);

      if (!prefersReducedMotion) {
        clock += 0.014;
      }
      if (shutterPulseRef.current > 0.005) {
        shutterPulseRef.current *= 0.9;
      } else {
        shutterPulseRef.current = 0;
      }

      // Gentle 3/4 camera sweep so the lens always faces forward
      const rx = -0.18 + Math.cos(clock * 0.7) * 0.06 + pointerRef.current.y * 0.35;
      const ry = Math.sin(clock * 0.65) * 0.28 + pointerRef.current.x * 0.55;

      // Viewfinder corner framing brackets
      const padX = 28;
      const padY = 48;
      const bLen = 14;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1;
      [
        [padX, padY + bLen, padX, padY, padX + bLen, padY],
        [w - padX - bLen, padY, w - padX, padY, w - padX, padY + bLen],
        [padX, h - padY - bLen, padX, h - padY, padX + bLen, h - padY],
        [w - padX - bLen, h - padY, w - padX, h - padY, w - padX, h - padY - bLen],
      ].forEach(([x1, y1, x2, y2, x3, y3]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.stroke();
      });

      // 1. Camera Body & Top Hardware
      drawShadedBox(ctx, cameraBody, cx, cy, rx, ry, zoom, 0.65, 24);
      drawShadedBox(ctx, prismHouse, cx, cy, rx, ry, zoom, 0.7, 30);
      drawShadedBox(ctx, gripBlock, cx, cy, rx, ry, zoom, 0.4, 18);
      drawShadedBox(ctx, modeDial, cx, cy, rx, ry, zoom, 0.55, 34);
      drawShadedBox(ctx, shutterDial, cx, cy, rx, ry, zoom, 0.8, 42);

      // Shutter button silver cap dot
      const shutterTop = project(
        rotatePoint({ x: 68, y: -62, z: 2 }, rx, ry),
        cx,
        cy,
        460,
        zoom
      );
      ctx.beginPath();
      ctx.arc(shutterTop.x, shutterTop.y, 4.8 * zoom * 0.7, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fill();

      // 2. Telescoping Multi-Stage Lens Barrel
      drawLensRing(52, -44, -24, cx, cy, rx, ry, zoom, "rgba(24,24,27,0.95)", "rgba(255,255,255,0.5)", 18);
      drawLensRing(45, -72, -44, cx, cy, rx, ry, zoom, "rgba(18,18,21,0.98)", "rgba(255,255,255,0.7)", 24);
      drawLensRing(39, -94, -72, cx, cy, rx, ry, zoom, "rgba(9,9,11,0.98)", "rgba(255,255,255,0.88)", 0);

      // 3. Dark Glass Element Disc
      const glassSegs = 36;
      const glassPts = [];
      for (let i = 0; i <= glassSegs; i++) {
        const t = (i / glassSegs) * Math.PI * 2;
        glassPts.push(
          project(
            rotatePoint(
              { x: Math.cos(t) * 34, y: Math.sin(t) * 34 + 4, z: -92 },
              rx,
              ry
            ),
            cx,
            cy,
            460,
            zoom
          )
        );
      }
      ctx.beginPath();
      glassPts.forEach((p, i) =>
        i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)
      );
      ctx.closePath();
      ctx.fillStyle = "rgba(6, 6, 8, 0.96)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // 4. Mechanical 6-Blade Optical Aperture Iris inside Lens
      const irisBreath =
        0.48 +
        Math.sin(clock * 1.4) * 0.1 -
        shutterPulseRef.current * 0.32;
      const outerR = 30;
      const innerR = Math.max(5, outerR * irisBreath);
      const blades = 6;
      for (let b = 0; b < blades; b++) {
        const a1 = (b / blades) * Math.PI * 2 + clock * 0.15;
        const a2 = ((b + 1) / blades) * Math.PI * 2 + clock * 0.15;
        const aInner = a1 + 0.45;

        const pA = project(
          rotatePoint(
            { x: Math.cos(a1) * outerR, y: Math.sin(a1) * outerR + 4, z: -90 },
            rx,
            ry
          ),
          cx,
          cy,
          460,
          zoom
        );
        const pB = project(
          rotatePoint(
            { x: Math.cos(a2) * outerR, y: Math.sin(a2) * outerR + 4, z: -90 },
            rx,
            ry
          ),
          cx,
          cy,
          460,
          zoom
        );
        const pC = project(
          rotatePoint(
            {
              x: Math.cos(aInner) * innerR,
              y: Math.sin(aInner) * innerR + 4,
              z: -90,
            },
            rx,
            ry
          ),
          cx,
          cy,
          460,
          zoom
        );

        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.lineTo(pC.x, pC.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(39, 39, 42, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.48)";
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }

      // 5. Crisp Optical Glass Reflection Arc
      const glintPts = [];
      for (let i = 0; i <= 10; i++) {
        const t = -2.35 + (i / 10) * 0.95;
        glintPts.push(
          project(
            rotatePoint(
              { x: Math.cos(t) * 23, y: Math.sin(t) * 23 + 4, z: -94 },
              rx,
              ry
            ),
            cx,
            cy,
            460,
            zoom
          )
        );
      }
      ctx.beginPath();
      glintPts.forEach((p, i) =>
        i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)
      );
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    if (prefersReducedMotion) {
      render();
    } else {
      rafId = requestAnimationFrame(render);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      className="relative h-[400px] w-full overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian bg-arch-grid-dark shadow-monolith sm:h-[460px]"
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: (e.clientX - rect.left) / rect.width - 0.5,
          y: (e.clientY - rect.top) / rect.height - 0.5,
        };
      }}
      onClick={() => {
        shutterPulseRef.current = 1;
      }}
    >
      <div className="pointer-events-none absolute left-5 right-5 top-4 flex items-center justify-between text-xs text-zinc-400">
        <span className="font-medium text-zinc-300">
          Studio Camera · Private Photo Vault
        </span>
        <RazorbillLogo
          surface="dark"
          variant="mark"
          className="h-5 w-auto opacity-90"
          alt="Razorbill White Mark"
        />
      </div>
      <canvas
        ref={canvasRef}
        aria-label="Interactive 3D studio camera and aperture lens"
        className="h-full w-full cursor-pointer"
      />
      <div className="pointer-events-none absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-zinc-400">
        <span>Click lens to pulse aperture</span>
        <span>Fast Client Delivery</span>
      </div>
    </div>
  );
}

/**
 * Isometric 3D Multi-Tenant Storage Monoliths for System 3 Core
 */
export function TenantMatrix3D({
  tenants,
}: {
  tenants: Array<{
    id: string;
    studio_name: string;
    storage_used_gb: number;
    storage_quota_gb: number;
    status: string;
  }>;
}) {
  const items = tenants.slice(0, 5);
  return (
    <div className="rounded-xl border border-zinc-800 bg-obsidian p-6 text-white bg-arch-grid-dark">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <RazorbillLogo
            surface="dark"
            variant="mark"
            className="h-6 w-auto opacity-90"
            alt="Razorbill Partition Core"
          />
          <div>
            <p className="text-xs text-zinc-400">Studio Storage Footprint</p>
            <h3 className="text-sm font-semibold text-white">
              Separate Storage Space per Studio
            </h3>
          </div>
        </div>
        <span className="rounded-full border border-zinc-700 bg-charcoal px-3 py-1 text-xs text-zinc-300">
          {items.length} Studios
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-5">
        {items.map((t) => {
          const pct = Math.min(
            100,
            Math.max(
              8,
              Math.round(
                (Number(t.storage_used_gb) / Math.max(1, Number(t.storage_quota_gb))) *
                  100
              )
            )
          );
          const barHeight = Math.max(36, Math.round((pct / 100) * 110));
          return (
            <div
              key={t.id}
              className="flex flex-col items-center rounded-lg border border-zinc-800 bg-charcoal/70 p-3"
            >
              <div className="flex h-[126px] w-full items-end justify-center pb-2">
                <svg viewBox="0 0 80 130" className="h-[120px] w-[74px]">
                  <polygon
                    points="40,8 70,22 70,110 40,124 10,110 10,22"
                    fill="none"
                    stroke="rgba(161,161,170,0.28)"
                    strokeDasharray="3 3"
                  />
                  {(() => {
                    const topY = 112 - barHeight;
                    const midY = topY + 12;
                    return (
                      <g>
                        <polygon
                          points={`14,${midY} 40,${midY + 12} 40,122 14,110`}
                          fill={t.status === "SUSPENDED" ? "#3F3F46" : "#D4D4D8"}
                          stroke="#09090B"
                          strokeWidth="1"
                        />
                        <polygon
                          points={`40,${midY + 12} 66,${midY} 66,110 40,122`}
                          fill={t.status === "SUSPENDED" ? "#27272A" : "#71717A"}
                          stroke="#09090B"
                          strokeWidth="1"
                        />
                        <polygon
                          points={`40,${topY} 66,${midY} 40,${midY + 12} 14,${midY}`}
                          fill="#FFFFFF"
                          stroke="#09090B"
                          strokeWidth="1"
                        />
                      </g>
                    );
                  })()}
                </svg>
              </div>
              <p className="w-full truncate text-center text-xs font-medium text-white">
                {t.studio_name}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
                {pct}% · {Math.round(Number(t.storage_used_gb))} GB
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
