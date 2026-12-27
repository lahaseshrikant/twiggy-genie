"use client";

import React, { useId } from "react";

interface TwiggyLogoProps {
  size?: number;
  className?: string;
  animated?: boolean;
  withWordmark?: boolean;
  subtitle?: string;
}

/**
 * Bespoke Twiggy Genie brand mark:
 * A stylized Genie lamp fused with a gourmet serving cloche,
 * with a rising aroma wisp that transforms into a 4-point AI spark.
 */
export function TwiggyLogo({
  size = 40,
  className = "",
  animated = true,
  withWordmark = false,
  subtitle,
}: TwiggyLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `tg-bg-${uid}`;
  const bodyId = `tg-body-${uid}`;
  const steamId = `tg-steam-${uid}`;

  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${animated ? "group-hover:scale-[1.04] transition-transform duration-300" : ""} ${className}`}
      aria-label="Twiggy Genie"
    >
      <defs>
        <radialGradient id={bgId} cx="28%" cy="18%" r="92%">
          <stop offset="0%" stopColor="#FFB838" />
          <stop offset="48%" stopColor="#F95700" />
          <stop offset="100%" stopColor="#BE184B" />
        </radialGradient>
        <linearGradient
          id={steamId}
          x1="20"
          y1="30"
          x2="31"
          y2="8"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFF4DF" />
          <stop offset="100%" stopColor="#FFE082" />
        </linearGradient>
        <linearGradient
          id={bodyId}
          x1="14"
          y1="28"
          x2="50"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FDE9CE" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="17" fill={`url(#${bgId})`} />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="16"
        stroke="#FFFFFF"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />

      {/* Rising magic aroma wisp */}
      <path
        d="M17.5 34.5C13 30 14 23 20 19.5C24.5 16.9 28 15 29.5 11.2"
        stroke={`url(#${steamId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
        className={animated ? "animate-steam-rise origin-bottom" : ""}
      />

      {/* 4-point Genie Spark star */}
      <path
        d="M34.5 7.5L36.3 12.2L41 14L36.3 15.8L34.5 20.5L32.7 15.8L28 14L32.7 12.2L34.5 7.5Z"
        fill="#FFF9EB"
        className={animated ? "animate-spark-twinkle origin-[34.5px_14px]" : ""}
      />

      {/* Accent sparkle dot */}
      <circle cx="46.5" cy="18.5" r="2.2" fill="#FFE6A3" />

      {/* Serving cloche dome knob */}
      <circle cx="33.5" cy="26.5" r="2.8" fill="#FFF7EB" />

      {/* Lamp / Cloche body */}
      <path
        d="M11 33.5C15.5 33 17.5 35.5 19 37C21.2 31.8 26.8 28.5 33.5 28.5C41.5 28.5 47.6 33.8 48.2 41.2H18.8C17.2 41.2 15.2 39.2 11 33.5Z"
        fill={`url(#${bodyId})`}
      />

      {/* Curled handle */}
      <path
        d="M47 36.2C51.2 35.2 53.6 37.8 52.5 40.8C51.7 43 49.4 43.2 47.5 42"
        stroke="#FFF4DF"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />

      {/* Platter base + subtle smile */}
      <rect x="13" y="43.8" width="38" height="4.4" rx="2.2" fill="#FFF8EE" />
      <path
        d="M23.5 51.2C26.5 53.2 37.5 53.2 40.5 51.2"
        stroke="#FFE4A3"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );

  if (!withWordmark) return mark;

  return (
    <div className="group flex min-w-0 items-center gap-2.5">
      <div className="relative">
        {mark}
        <span className="pointer-events-none absolute inset-0 -z-10 rounded-[17px] bg-saffron/30 blur-md opacity-70 transition-opacity group-hover:opacity-100" />
      </div>
      <div className="min-w-0 leading-tight">
        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-base font-extrabold tracking-tight text-ink sm:text-[17px]">
            Twiggy
          </span>
          <span className="bg-gradient-to-r from-orange-500 via-rose-500 to-amber-500 bg-clip-text font-display text-base font-extrabold tracking-tight text-transparent sm:text-[17px]">
            Genie
          </span>
        </div>
        {subtitle && (
          <p className="truncate text-[11px] font-medium text-ink-muted">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

/** Tiny inline animated soundwave equalizer bars for active speaking / audio playback */
export function EqualizerBars({ className = "text-saffron" }: { className?: string }) {
  return (
    <span className={`inline-flex h-3 items-end gap-[2px] ${className}`} aria-hidden="true">
      <span className="h-full w-[2px] origin-bottom animate-eq-1 rounded-full bg-current" />
      <span className="h-full w-[2px] origin-bottom animate-eq-2 rounded-full bg-current" />
      <span className="h-full w-[2px] origin-bottom animate-eq-3 rounded-full bg-current" />
    </span>
  );
}
