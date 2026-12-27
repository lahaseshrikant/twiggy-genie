"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { playSound } from "@/lib/sound";

interface ThemeToggleProps {
  soundEnabled?: boolean;
  className?: string;
}

export function ThemeToggle({ soundEnabled = true, className = "" }: ThemeToggleProps) {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("twiggy_theme", nextDark ? "dark" : "light");
    } catch {}
    if (soundEnabled) {
      playSound("click", true);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Warm Light Mode" : "Midnight Tandoor Mode"}
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface/90 text-ink-secondary shadow-sm transition-all hover:border-saffron/40 hover:text-saffron active:scale-95 ${className}`}
    >
      {!mounted ? (
        <span className="h-4 w-4 rounded-full bg-muted" />
      ) : isDark ? (
        <Sun className="h-[17px] w-[17px] transition-transform duration-300 hover:rotate-45" />
      ) : (
        <Moon className="h-[17px] w-[17px] transition-transform duration-300 hover:-rotate-12" />
      )}
    </button>
  );
}
