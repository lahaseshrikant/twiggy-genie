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
        className={`absolute -left-24 -top-24 h-[440px] w-[440px] animate-drift-slow rounded-full bg-gradient-to-br from-orange-400/25 via-amber-300/16 to-transparent blur-3xl dark:from-orange-500/26 dark:via-rose-500/12 ${orbOpacity}`}
      />
      <div
        className={`absolute -right-28 top-1/4 h-[400px] w-[400px] animate-drift-reverse rounded-full bg-gradient-to-bl from-rose-400/20 via-orange-300/14 to-transparent blur-3xl dark:from-rose-500/22 dark:via-amber-500/12 ${orbOpacity}`}
      />
      <div
        className={`absolute -bottom-32 left-1/3 h-[460px] w-[460px] animate-drift-slow rounded-full bg-gradient-to-tr from-emerald-400/18 via-amber-200/14 to-transparent blur-3xl dark:from-emerald-500/18 dark:via-teal-400/10 ${orbOpacity}`}
        style={{ animationDelay: "-5s" }}
      />

      {/* Interactive candlelight cursor glow */}
      <div
        ref={glowRef}
        className="hidden h-[560px] w-[560px] rounded-full opacity-65 transition-opacity duration-500 md:block dark:opacity-80"
        style={{
          background:
            "radial-gradient(circle, rgba(249,115,22,0.14) 0%, rgba(225,29,72,0.05) 42%, transparent 72%)",
          willChange: "transform",
        }}
      />

      {/* Crisp rotating mandala wheel — top right */}
      <svg
        viewBox="0 0 260 260"
        fill="none"
        className="absolute -right-20 -top-16 h-[320px] w-[320px] animate-spin-ultra-slow text-saffron opacity-[0.20] drop-shadow-sm dark:opacity-[0.24]"
      >
        <MandalaRosette />
      </svg>

      {/* Crisp rotating mandala wheel — bottom left (lifted above composer bar) */}
      <svg
        viewBox="0 0 260 260"
        fill="none"
        className="absolute -left-20 bottom-10 h-[340px] w-[340px] animate-spin-ultra-slow-reverse text-saffron/90 opacity-[0.22] drop-shadow-sm dark:text-cardamom dark:opacity-[0.26]"
      >
        <MandalaRosette />
      </svg>

      {/* Tactile editorial paper grain overlay */}
      <div className="atelier-grain absolute inset-0 opacity-[0.035] dark:opacity-[0.05]" />
    </div>
  );
}

function MandalaRosette() {
  const petals = Array.from({ length: 12 }, (_, i) => i * 30);
  const innerPetals = Array.from({ length: 12 }, (_, i) => i * 30 + 15);
  return (
    <g transform="translate(130 130)" stroke="currentColor" strokeWidth="1.45">
      <circle r="118" strokeDasharray="4 6" strokeWidth="1.6" />
      <circle r="102" strokeWidth="1.4" />
      <circle r="76" strokeDasharray="3 5" strokeWidth="1.25" />
      <circle r="48" strokeWidth="1.4" />
      <circle r="22" strokeWidth="1.4" fill="currentColor" fillOpacity="0.08" />
      <circle r="6.5" fill="currentColor" />
      {petals.map((deg) => (
        <g key={`o-${deg}`} transform={`rotate(${deg})`}>
          <path
            d="M0 -102 C15 -84, 15 -64, 0 -48 C-15 -64, -15 -84, 0 -102 Z"
            fill="currentColor"
            fillOpacity="0.07"
          />
          <circle cx="0" cy="-110" r="2.8" fill="currentColor" />
        </g>
      ))}
      {innerPetals.map((deg) => (
        <g key={`i-${deg}`} transform={`rotate(${deg})`}>
          <path
            d="M0 -72 C10 -58, 10 -36, 0 -24 C-10 -36, -10 -58, 0 -72 Z"
            strokeWidth="1.15"
            fill="currentColor"
            fillOpacity="0.05"
          />
          <line x1="0" y1="-22" x2="0" y2="-10" strokeWidth="1.1" />
        </g>
      ))}
    </g>
  );
}
