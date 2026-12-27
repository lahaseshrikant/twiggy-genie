import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-bricolage)", "var(--font-jakarta)", "ui-sans-serif", "sans-serif"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        canvas: "rgb(var(--bg-canvas) / <alpha-value>)",
        surface: "rgb(var(--bg-surface) / <alpha-value>)",
        elevated: "rgb(var(--bg-elevated) / <alpha-value>)",
        muted: "rgb(var(--bg-muted) / <alpha-value>)",
        ink: "rgb(var(--text-primary) / <alpha-value>)",
        "ink-secondary": "rgb(var(--text-secondary) / <alpha-value>)",
        "ink-muted": "rgb(var(--text-muted) / <alpha-value>)",
        line: "rgb(var(--border-line) / <alpha-value>)",
        "line-strong": "rgb(var(--border-strong) / <alpha-value>)",
        saffron: {
          DEFAULT: "rgb(var(--accent-saffron) / <alpha-value>)",
          soft: "rgb(var(--accent-saffron-soft) / <alpha-value>)",
          glow: "rgb(var(--accent-saffron-glow) / <alpha-value>)",
        },
        cardamom: {
          DEFAULT: "rgb(var(--accent-cardamom) / <alpha-value>)",
          soft: "rgb(var(--accent-cardamom-soft) / <alpha-value>)",
        },
        turmeric: {
          DEFAULT: "rgb(var(--accent-turmeric) / <alpha-value>)",
          soft: "rgb(var(--accent-turmeric-soft) / <alpha-value>)",
        },
        chili: {
          DEFAULT: "rgb(var(--accent-chili) / <alpha-value>)",
          soft: "rgb(var(--accent-chili-soft) / <alpha-value>)",
        },
      },
      boxShadow: {
        warm: "0 1px 2px rgba(45, 24, 12, 0.05), 0 8px 24px -8px rgba(45, 24, 12, 0.08)",
        "warm-lg": "0 4px 12px rgba(45, 24, 12, 0.08), 0 24px 48px -16px rgba(45, 24, 12, 0.14)",
        glow: "0 8px 32px -6px rgba(249, 87, 0, 0.35)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "float-soft": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-4px)" },
        },
        "spark-twinkle": {
          "0%, 100%": { opacity: "1", transform: "scale(1) rotate(0deg)" },
          "50%": { opacity: "0.65", transform: "scale(0.82) rotate(12deg)" },
        },
        "steam-rise": {
          "0%": { transform: "translateY(0) scaleX(1)", opacity: "0.85" },
          "50%": { transform: "translateY(-1.5px) scaleX(1.06)", opacity: "1" },
          "100%": { transform: "translateY(0) scaleX(1)", opacity: "0.85" },
        },
        "eq-bar": {
          "0%, 100%": { transform: "scaleY(0.35)" },
          "50%": { transform: "scaleY(1)" },
        },
        "ripple-out": {
          "0%": { transform: "scale(0.95)", opacity: "0.65" },
          "100%": { transform: "scale(1.65)", opacity: "0" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.32s cubic-bezier(0.22, 1, 0.36, 1) both",
        "float-soft": "float-soft 4.2s ease-in-out infinite",
        "spark-twinkle": "spark-twinkle 2.8s ease-in-out infinite",
        "steam-rise": "steam-rise 3.4s ease-in-out infinite",
        "eq-1": "eq-bar 0.7s ease-in-out infinite",
        "eq-2": "eq-bar 0.55s ease-in-out 0.15s infinite",
        "eq-3": "eq-bar 0.65s ease-in-out 0.3s infinite",
        "ripple-out": "ripple-out 1.6s cubic-bezier(0.16, 1, 0.3, 1) infinite",
        shimmer: "shimmer 2.4s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
