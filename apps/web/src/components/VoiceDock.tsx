"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Mic,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { rankVoices, speakConcierge } from "@/lib/sound";

/* -------------------------------------------------------------------------- */
/*  Live Microphone Waveform Overlay Dock                                     */
/* -------------------------------------------------------------------------- */

interface VoiceDockProps {
  listening: boolean;
  interimText: string;
  voiceLang: "en-IN" | "hi-IN";
  stream: MediaStream | null;
  onLangChange: (lang: "en-IN" | "hi-IN") => void;
  onCancel: () => void;
  onFinishSend: () => void;
}

const BAR_COUNT = 22;

export function VoiceDock({
  listening,
  interimText,
  voiceLang,
  stream,
  onLangChange,
  onCancel,
  onFinishSend,
}: VoiceDockProps) {
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.18));
  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (!listening) return;

    // If a live MediaStream is available, analyze real mic frequencies!
    if (stream && typeof window !== "undefined") {
      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AC();
        ctxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteFrequencyData(data);
          const next: number[] = [];
          for (let i = 0; i < BAR_COUNT; i++) {
            const mirrorIdx = Math.abs(i - Math.floor(BAR_COUNT / 2));
            const bin = data[Math.min(data.length - 1, mirrorIdx + 1)] ?? 0;
            const norm = Math.max(0.14, Math.min(1, bin / 175));
            next.push(norm);
          }
          setLevels(next);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);

        return () => {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          ctx.close().catch(() => {});
          ctxRef.current = null;
        };
      } catch {
        // Fallback to gentle ambient pulse animation below
      }
    }

    // Smooth synthetic breathing waveform fallback when analyser is unavailable
    let phase = 0;
    const interval = setInterval(() => {
      phase += 0.35;
      setLevels(
        Array.from({ length: BAR_COUNT }, (_, i) => {
          const dist = 1 - Math.abs(i - BAR_COUNT / 2) / (BAR_COUNT / 2);
          return Math.max(
            0.15,
            Math.min(0.95, 0.22 + dist * (0.35 + 0.32 * Math.sin(phase + i * 0.65)))
          );
        })
      );
    }, 80);
    return () => clearInterval(interval);
  }, [listening, stream]);

  if (!listening) return null;

  return (
    <div className="animate-fade-up mb-3 overflow-hidden rounded-2xl border border-saffron/45 bg-surface/95 p-3.5 shadow-glow backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-sm">
            <span className="absolute inset-0 animate-ripple-out rounded-xl border-2 border-saffron/60" />
            <Mic className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <span>Listening to your craving</span>
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-chili" />
            </div>
            <p className="text-[11px] text-ink-muted">
              Speak naturally — e.g. “Spicy veg biryani under ₹300”
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg border border-line bg-muted/70 p-0.5 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => onLangChange("en-IN")}
              className={`rounded-md px-2 py-0.5 transition ${
                voiceLang === "en-IN"
                  ? "bg-surface text-saffron shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              EN · IN
            </button>
            <button
              type="button"
              onClick={() => onLangChange("hi-IN")}
              className={`rounded-md px-2 py-0.5 transition ${
                voiceLang === "hi-IN"
                  ? "bg-surface text-saffron shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Hinglish
            </button>
          </div>
        </div>
      </div>

      {/* Real-time Audio Waveform Visualizer */}
      <div className="mt-3 flex h-10 items-center justify-center gap-[4px] rounded-xl bg-muted/55 px-4">
        {levels.map((lvl, idx) => (
          <span
            key={idx}
            className="w-[3.5px] rounded-full bg-gradient-to-t from-orange-500 via-amber-400 to-rose-400 transition-[height] duration-75"
            style={{ height: `${Math.round(lvl * 30)}px` }}
          />
        ))}
      </div>

      {/* Live Interim Transcript + Actions */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-xs italic text-ink-secondary">
          {interimText ? (
            <span className="not-italic font-medium text-ink">“{interimText}”</span>
          ) : (
            <span>Go ahead, I’m listening…</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition hover:border-chili/40 hover:text-chili"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
          <button
            type="button"
            onClick={onFinishSend}
            className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:brightness-110"
          >
            {interimText.trim() ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Order it
              </>
            ) : (
              <>
                <Square className="h-3 w-3 fill-current" />
                Stop
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Audio & Voice Studio Popover                                              */
/* -------------------------------------------------------------------------- */

interface AudioSettingsPopoverProps {
  ttsEnabled: boolean;
  onToggleTts: () => void;
  soundFxEnabled: boolean;
  onToggleSoundFx: () => void;
  voiceLang: "en-IN" | "hi-IN";
  onLangChange: (lang: "en-IN" | "hi-IN") => void;
  voiceURI: string;
  onVoiceURIChange: (uri: string) => void;
  speechRate: number;
  onRateChange: (rate: number) => void;
}

export function AudioSettingsPopover({
  ttsEnabled,
  onToggleTts,
  soundFxEnabled,
  onToggleSoundFx,
  voiceLang,
  onLangChange,
  voiceURI,
  onVoiceURIChange,
  speechRate,
  onRateChange,
}: AudioSettingsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [previewing, setPreviewing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const ranked = rankVoices(voices, voiceLang).slice(0, 8);

  function testVoice() {
    setPreviewing(true);
    const sample =
      voiceLang === "hi-IN"
        ? "Namaste! Main hoon Twiggy Genie. Aaj kya chatpata aur safe mangwana hai?"
        : "Hi! I'm Twiggy Genie — your culinary concierge. Tell me what you're craving!";
    const ok = speakConcierge(sample, {
      lang: voiceLang,
      voiceURI,
      rate: speechRate,
      onEnd: () => setPreviewing(false),
    });
    if (!ok) setPreviewing(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Voice & Audio Studio"
        className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium shadow-sm transition active:scale-95 ${
          ttsEnabled
            ? "border-saffron/45 bg-saffron-soft text-saffron"
            : "border-line bg-surface/90 text-ink-secondary hover:border-saffron/40 hover:text-saffron"
        }`}
      >
        {ttsEnabled ? (
          <Volume2 className="h-[16px] w-[16px]" />
        ) : (
          <VolumeX className="h-[16px] w-[16px]" />
        )}
        <SlidersHorizontal className="hidden h-3 w-3 opacity-70 sm:block" />
      </button>

      {open && (
        <div className="animate-fade-up absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-5rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-3.5 shadow-warm-lg">
          <div className="flex items-center justify-between pb-2.5 border-b border-line">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-saffron" />
              <span className="font-display text-xs font-bold text-ink">
                Voice &amp; Audio Studio
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-ink-muted hover:bg-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 space-y-3 text-xs">
            {/* Auto-read replies */}
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-ink">Genie Speaks Replies</div>
                <div className="text-[11px] text-ink-muted">
                  Auto-read new responses aloud
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ttsEnabled}
                onClick={onToggleTts}
                className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                  ttsEnabled ? "bg-saffron" : "bg-muted border border-line-strong"
                }`}
              >
                <span
                  className={`block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                    ttsEnabled ? "translate-x-[18px]" : "translate-x-[3px]"
                  }`}
                />
              </button>
            </label>

            {/* Acoustic UI sound cues */}
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-ink">Warm Sound Effects</div>
                <div className="text-[11px] text-ink-muted">
                  Chimes for mic, cart, shield &amp; orders
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={soundFxEnabled}
                onClick={onToggleSoundFx}
                className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                  soundFxEnabled ? "bg-cardamom" : "bg-muted border border-line-strong"
                }`}
              >
                <span
                  className={`block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                    soundFxEnabled ? "translate-x-[18px]" : "translate-x-[3px]"
                  }`}
                />
              </button>
            </label>

            {/* Voice language */}
            <div>
              <div className="mb-1 text-[11px] font-semibold text-ink-secondary">
                Accent &amp; Recognition
              </div>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/70 p-1">
                <button
                  type="button"
                  onClick={() => onLangChange("en-IN")}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                    voiceLang === "en-IN"
                      ? "bg-surface text-saffron shadow-sm"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  English (IN)
                </button>
                <button
                  type="button"
                  onClick={() => onLangChange("hi-IN")}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                    voiceLang === "hi-IN"
                      ? "bg-surface text-saffron shadow-sm"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Hinglish (HI)
                </button>
              </div>
            </div>

            {/* Voice selector */}
            {ranked.length > 0 && (
              <div>
                <div className="mb-1 text-[11px] font-semibold text-ink-secondary">
                  Concierge Voice
                </div>
                <select
                  value={voiceURI}
                  onChange={(e) => onVoiceURIChange(e.target.value)}
                  className="w-full rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-[11px] text-ink focus:border-saffron focus:outline-none"
                >
                  <option value="">Auto-pick best natural voice</option>
                  {ranked.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name.replace(/Microsoft |Google |Apple /g, "")} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Speech Pace */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-ink-secondary">Speaking Pace</span>
                <span className="font-mono text-ink-muted">{speechRate.toFixed(2)}×</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[0.9, 1.0, 1.12, 1.25].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onRateChange(r)}
                    className={`rounded-lg border py-1 font-mono text-[10px] font-semibold transition ${
                      Math.abs(speechRate - r) < 0.02
                        ? "border-saffron bg-saffron-soft text-saffron"
                        : "border-line bg-elevated text-ink-muted hover:text-ink"
                    }`}
                  >
                    {r}×
                  </button>
                ))}
              </div>
            </div>

            {/* Preview Voice */}
            <button
              type="button"
              onClick={testVoice}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-110 active:scale-[0.98]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {previewing ? "Speaking…" : "Test Genie Voice"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
