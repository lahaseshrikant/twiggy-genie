"use client";

import React, { useRef, useState } from "react";

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  tiltMax?: number;
  glowColor?: string;
  as?: "div" | "button";
  type?: "button" | "submit" | "reset";
}

/**
 * Tactile museum-grade card surface:
 * Subtle 3D magnetic tilt + cursor-tracking radial candlelight sheen.
 * GPU-only transforms; resets smoothly on leave.
 */
export function SpotlightCard({
  children,
  className = "",
  onClick,
  disabled = false,
  tiltMax = 4.5,
  glowColor = "rgba(249, 115, 22, 0.16)",
  as = "div",
  type = "button",
}: SpotlightCardProps) {
  const ref = useRef<HTMLElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({});
  const [spot, setSpot] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  const handleMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el || disabled) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * tiltMax * 2;
    const ry = (px - 0.5) * tiltMax * 2;

    setSpot({ x: px * 100, y: py * 100, active: true });
    setStyle({
      transform: `perspective(760px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`,
      transition: "transform 110ms ease-out",
    });
  };

  const handleLeave = () => {
    setSpot((s) => ({ ...s, active: false }));
    setStyle({
      transform: "perspective(760px) rotateX(0deg) rotateY(0deg) translateY(0px)",
      transition: "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
    });
  };

  const inner = (
    <>
      <span
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0,
          background: `radial-gradient(240px circle at ${spot.x}% ${spot.y}%, ${glowColor}, transparent 72%)`,
        }}
        aria-hidden="true"
      />
      {children}
    </>
  );

  const sharedProps = {
    ref: ref as any,
    onMouseMove: handleMove,
    onMouseLeave: handleLeave,
    style,
    className: `relative overflow-hidden ${className}`,
  };

  if (as === "button") {
    return (
      <button {...sharedProps} type={type} disabled={disabled} onClick={onClick}>
        {inner}
      </button>
    );
  }

  return (
    <div {...sharedProps} onClick={onClick}>
      {inner}
    </div>
  );
}
