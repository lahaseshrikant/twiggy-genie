"use client";

import React, { useEffect, useRef } from "react";

/**
 * Ambient artistic canvas for Twiggy Genie:
 * - Soft paper-grain noise texture for real tactile depth
 * - Delicate rotating Indian mandala / rangoli botanical corner watermarks
 * - Drifting warm bokeh spice orbs (GPU composited, subtle)
 * - Soft cursor-reactive candlelight spotlight
 * Respects prefers-reduced-motion automatically.
 */
export function CulinaryAtelierBg({
  className = "",
  intensity = "normal",
}: {
  className?: string;
  intensity?: "subtle" | "normal";
}) {
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let raf = 0;
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;
    let curX = targetX;
    let curY = targetY;

    const onMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      if (glowRef.current) {
        glowRef.current.style.transform = `translate3d(${curX - 280}px, ${curY - 280}px, 0)`;
      }
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const orbOpacity = intensity === "subtle" ? "opacity-40" : "opacity-65";

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      {/* Floating warm spice bokeh orbs */}
      <div
        className={`absolute -left-24 -top-24 h-[420px] w-[420px] animate-drift-slow rounded-full bg-gradient-to-br from-orange-400/20 via-amber-300/12 to-transparent blur-3xl dark:from-orange-500/22 dark:via-rose-500/10 ${orbOpacity}`}
      />
      <div
        className={`absolute -right-28 top-1/4 h-[380px] w-[380px] animate-drift-reverse rounded-full bg-gradient-to-bl from-rose-400/16 via-orange-300/10 to-transparent blur-3xl dark:from-rose-500/18 dark:via-amber-500/10 ${orbOpacity}`}
      />
      <div
        className={`absolute -bottom-32 left-1/3 h-[440px] w-[440px] animate-drift-slow rounded-full bg-gradient-to-tr from-emerald-400/14 via-amber-200/10 to-transparent blur-3xl dark:from-emerald-500/15 dark:via-teal-400/8 ${orbOpacity}`}
        style={{ animationDelay: "-5s" }}
      />

      {/* Interactive candlelight cursor glow */}
      <div
        ref={glowRef}
        className="hidden h-[560px] w-[560px] rounded-full opacity-55 transition-opacity duration-500 md:block dark:opacity-75"
        style={{
          background:
            "radial-gradient(circle, rgba(249,115,22,0.11) 0%, rgba(225,29,72,0.04) 40%, transparent 72%)",
          willChange: "transform",
        }}
      />

      {/* Delicate rotating mandala watermark — top right */}
      <svg
        viewBox="0 0 260 260"
        fill="none"
        className="absolute -right-24 -top-24 h-[320px] w-[320px] animate-spin-ultra-slow text-saffron opacity-[0.065] dark:opacity-[0.085]"
      >
        <MandalaRosette />
      </svg>

      {/* Delicate rotating mandala watermark — bottom left */}
      <svg
        viewBox="0 0 260 260"
        fill="none"
        className="absolute -bottom-28 -left-28 h-[360px] w-[360px] animate-spin-ultra-slow-reverse text-cardamom opacity-[0.055] dark:opacity-[0.07]"
      >
        <MandalaRosette />
      </svg>

      {/* Tactile editorial paper grain overlay */}
      <div className="atelier-grain absolute inset-0 opacity-[0.032] dark:opacity-[0.05]" />
    </div>
  );
}

function MandalaRosette() {
  const petals = Array.from({ length: 12 }, (_, i) => i * 30);
  const innerPetals = Array.from({ length: 12 }, (_, i) => i * 30 + 15);
  return (
    <g transform="translate(130 130)" stroke="currentColor" strokeWidth="1">
      <circle r="118" strokeDasharray="3 6" />
      <circle r="102" />
      <circle r="76" strokeDasharray="2 5" />
      <circle r="48" />
      <circle r="22" />
      <circle r="6" fill="currentColor" />
      {petals.map((deg) => (
        <g key={`o-${deg}`} transform={`rotate(${deg})`}>
          <path d="M0 -102 C14 -84, 14 -64, 0 -48 C-14 -64, -14 -84, 0 -102 Z" />
          <circle cx="0" cy="-110" r="2.2" fill="currentColor" />
        </g>
      ))}
      {innerPetals.map((deg) => (
        <g key={`i-${deg}`} transform={`rotate(${deg})`}>
          <path d="M0 -72 C9 -58, 9 -36, 0 -24 C-9 -36, -9 -58, 0 -72 Z" strokeWidth="0.9" />
          <line x1="0" y1="-22" x2="0" y2="-10" strokeWidth="0.8" />
        </g>
      ))}
    </g>
  );
}
