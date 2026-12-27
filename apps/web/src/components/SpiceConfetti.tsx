"use client";

import React, { useEffect, useRef } from "react";

/**
 * Lightweight 60fps Canvas celebration burst:
 * Saffron petals, golden 4-point sparkles, emerald cardamom dots & chili rose sparks.
 * Triggers whenever `burstKey` increments (order placed, delivered, dish tossed in group feast).
 */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rot: number;
  vRot: number;
  shape: "petal" | "star" | "dot";
}

const PALETTE = [
  "#F97316", // Saffron orange
  "#FB923C", // Marigold
  "#FBBF24", // Golden turmeric
  "#10B981", // Cardamom emerald
  "#F43F5E", // Chili rose
  "#FDE68A", // Warm champagne gold
];

export function SpiceConfetti({
  burstKey,
  originX = 0.5,
  originY = 0.42,
}: {
  burstKey: number;
  originX?: number;
  originY?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!burstKey || typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = w * originX;
    const cy = h * originY;
    const shapes: Particle["shape"][] = ["petal", "star", "dot", "petal"];

    const particles: Particle[] = Array.from({ length: 58 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 58 + (Math.random() - 0.5) * 0.4;
      const speed = 3.2 + Math.random() * 8.2;
      return {
        x: cx + (Math.random() - 0.5) * 28,
        y: cy + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.6 - Math.random() * 2.5,
        size: 4.5 + Math.random() * 6.5,
        color: PALETTE[i % PALETTE.length],
        alpha: 1,
        life: 0,
        maxLife: 62 + Math.random() * 44,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        shape: shapes[i % shapes.length],
      };
    });

    let raf = 0;
    const render = () => {
      ctx.clearRect(0, 0, w, h);
      let alive = false;

      for (const p of particles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        alive = true;

        p.vy += 0.19; // soft gravity
        p.vx *= 0.985; // silk air drag
        p.vy *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        p.alpha = Math.max(0, 1 - Math.pow(p.life / p.maxLife, 1.8));

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.shape === "petal") {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === "star") {
          const s = p.size * 0.95;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.18, -s * 0.18, s, 0);
          ctx.quadraticCurveTo(s * 0.18, s * 0.18, 0, s);
          ctx.quadraticCurveTo(-s * 0.18, s * 0.18, -s, 0);
          ctx.quadraticCurveTo(-s * 0.18, -s * 0.18, 0, -s);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive) {
        raf = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, w, h);
    };
  }, [burstKey, originX, originY]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[90]"
      aria-hidden="true"
    />
  );
}
