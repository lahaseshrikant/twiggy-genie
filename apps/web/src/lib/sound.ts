"use client";

import { scrubInternalReplyArtifacts } from "@twiggy/shared";

/**
 * Procedural Web Audio UI sound designer + Smart TTS engine for Twiggy Genie.
 * Zero external audio assets required — instant, crisp, warm acoustic feedback.
 */

export type SoundCue =
  | "click"
  | "mic-on"
  | "mic-off"
  | "send"
  | "cart-add"
  | "verified"
  | "blocked"
  | "order-placed"
  | "delivered"
  | "error";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!sharedAudioCtx) {
      const AC =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      sharedAudioCtx = new AC();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

interface ToneOpts {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  gain?: number;
  duration?: number;
  delay?: number;
}

function playTone(ctx: AudioContext, opts: ToneOpts) {
  const now = ctx.currentTime + (opts.delay ?? 0);
  const dur = opts.duration ?? 0.14;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, now + dur);
  }

  const peak = opts.gain ?? 0.08;
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(peak, now + 0.014);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playSound(cue: SoundCue, enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (cue) {
      case "click":
        playTone(ctx, { freq: 520, endFreq: 680, type: "sine", gain: 0.035, duration: 0.055 });
        break;
      case "mic-on":
        // Warm rising chime inviting speech
        playTone(ctx, { freq: 440, type: "triangle", gain: 0.065, duration: 0.11, delay: 0 });
        playTone(ctx, { freq: 659.25, type: "sine", gain: 0.075, duration: 0.18, delay: 0.07 });
        break;
      case "mic-off":
        // Soft descending tuck
        playTone(ctx, { freq: 587.33, type: "sine", gain: 0.055, duration: 0.1, delay: 0 });
        playTone(ctx, { freq: 392, type: "triangle", gain: 0.05, duration: 0.14, delay: 0.06 });
        break;
      case "send":
        // Light airy swoosh-pop
        playTone(ctx, { freq: 360, endFreq: 640, type: "sine", gain: 0.045, duration: 0.08 });
        break;
      case "cart-add":
        // Playful culinary marimba plop
        playTone(ctx, { freq: 523.25, endFreq: 783.99, type: "triangle", gain: 0.065, duration: 0.095 });
        playTone(ctx, { freq: 1046.5, type: "sine", gain: 0.035, duration: 0.11, delay: 0.05 });
        break;
      case "verified":
        // Gentle safety-shield triad chord
        playTone(ctx, { freq: 523.25, type: "sine", gain: 0.05, duration: 0.22, delay: 0 });
        playTone(ctx, { freq: 659.25, type: "sine", gain: 0.05, duration: 0.24, delay: 0.06 });
        playTone(ctx, { freq: 783.99, type: "sine", gain: 0.055, duration: 0.3, delay: 0.12 });
        break;
      case "order-placed":
        // Celebratory rising kitchen-bell arpeggio
        playTone(ctx, { freq: 523.25, type: "triangle", gain: 0.065, duration: 0.18, delay: 0 });
        playTone(ctx, { freq: 659.25, type: "triangle", gain: 0.065, duration: 0.18, delay: 0.08 });
        playTone(ctx, { freq: 783.99, type: "sine", gain: 0.07, duration: 0.22, delay: 0.16 });
        playTone(ctx, { freq: 1046.5, type: "sine", gain: 0.085, duration: 0.38, delay: 0.24 });
        break;
      case "delivered":
        // Warm bright sparkle fanfare
        playTone(ctx, { freq: 587.33, type: "sine", gain: 0.06, duration: 0.16, delay: 0 });
        playTone(ctx, { freq: 880, type: "sine", gain: 0.075, duration: 0.22, delay: 0.1 });
        playTone(ctx, { freq: 1174.66, type: "sine", gain: 0.065, duration: 0.36, delay: 0.2 });
        break;
      case "blocked":
        // Firm yet polite low wooden double-tap
        playTone(ctx, { freq: 210, endFreq: 165, type: "triangle", gain: 0.07, duration: 0.09, delay: 0 });
        playTone(ctx, { freq: 175, endFreq: 135, type: "triangle", gain: 0.065, duration: 0.12, delay: 0.1 });
        break;
      case "error":
        playTone(ctx, { freq: 260, endFreq: 190, type: "sawtooth", gain: 0.028, duration: 0.14 });
        break;
    }
  } catch {
    // Ignore autoplay/device audio restrictions silently
  }
}

/* -------------------------------------------------------------------------- */
/*  Smart Spoken Text Cleaner & Voice Quality Ranker                          */
/* -------------------------------------------------------------------------- */

export function formatForSpeech(raw: string): string {
  let text = scrubInternalReplyArtifacts(raw);
  // Drop markdown tables (robotic when read out loud)
  text = text.replace(/\|[^\n]*\|/g, " ");
  // Remove fenced code blocks and inline backtick IDs
  text = text.replace(/```[\s\S]*?```/g, " ");
  text = text.replace(/`[^`]+`/g, "");
  // Strip raw dataset IDs like (D0042) or #ORD-1234
  text = text.replace(/\b(D\d{4}|R\d{3}|ORD-[A-Z0-9-]+|cnf_[a-zA-Z0-9_-]+)\b/g, "");
  // Convert currency & math symbols to natural spoken phrasing
  text = text.replace(/₹\s*([\d,]+)/g, "$1 rupees");
  text = text.replace(/\b(\d+)\s*[×x]\s*/g, "$1 ");
  text = text.replace(/&/g, " and ");
  // Strip markdown formatting chars & excess emojis
  text = text.replace(/[*#_~>[\]()]/g, " ");
  text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ");
  // Clean whitespace & punctuation spacing
  text = text.replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
  // Keep auto-read snappy (concise concierge summary if huge)
  if (text.length > 520) {
    const cut = text.slice(0, 520);
    const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
    text = lastStop > 180 ? cut.slice(0, lastStop + 1) : cut;
  }
  return text;
}

function splitIntoSpeechChunks(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((current + " " + trimmed).length <= 180) {
      current = current ? `${current} ${trimmed}` : trimmed;
    } else {
      if (current) chunks.push(current);
      current = trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function rankVoices(
  voices: SpeechSynthesisVoice[],
  preferredLang: "en-IN" | "hi-IN"
): SpeechSynthesisVoice[] {
  const langPrefix = preferredLang === "hi-IN" ? "hi" : "en";
  return [...voices]
    .filter((v) => v.lang.toLowerCase().startsWith(langPrefix) || v.lang.toLowerCase().includes("in"))
    .sort((a, b) => scoreVoice(b, preferredLang) - scoreVoice(a, preferredLang));
}

function scoreVoice(v: SpeechSynthesisVoice, preferredLang: "en-IN" | "hi-IN"): number {
  let s = 0;
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase();

  if (lang === preferredLang.toLowerCase()) s += 45;
  else if (lang.endsWith("-in") || lang.includes("_in")) s += 30;
  else if (preferredLang === "en-IN" && (lang === "en-gb" || lang === "en-us")) s += 15;

  // Strongly prefer natural / neural / enhanced voices
  if (name.includes("natural")) s += 35;
  if (name.includes("neural")) s += 30;
  if (name.includes("enhanced") || name.includes("premium")) s += 28;
  if (name.includes("google")) s += 24;
  if (name.includes("neerja") || name.includes("prabhat") || name.includes("kavya")) s += 26;
  if (name.includes("veena") || name.includes("rishi") || name.includes("lekha")) s += 22;
  if (name.includes("aria") || name.includes("jenny") || name.includes("sonia")) s += 18;
  if (v.localService === false) s += 8; // cloud voices usually sound warmer
  return s;
}

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  preferredLang: "en-IN" | "hi-IN",
  explicitVoiceURI?: string
): SpeechSynthesisVoice | undefined {
  if (!voices.length) return undefined;
  if (explicitVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === explicitVoiceURI);
    if (exact) return exact;
  }
  return rankVoices(voices, preferredLang)[0] ?? voices[0];
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakConcierge(
  rawText: string,
  opts: {
    lang: "en-IN" | "hi-IN";
    voiceURI?: string;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
  }
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  const clean = formatForSpeech(rawText);
  if (!clean) return false;

  const synth = window.speechSynthesis;
  synth.cancel();

  const voices = synth.getVoices();
  const chosen = pickBestVoice(voices, opts.lang, opts.voiceURI);
  const chunks = splitIntoSpeechChunks(clean);
  let idx = 0;
  let cancelled = false;

  const speakNext = () => {
    if (cancelled || idx >= chunks.length) {
      opts.onEnd?.();
      return;
    }
    const utter = new SpeechSynthesisUtterance(chunks[idx]);
    utter.lang = chosen?.lang || opts.lang;
    if (chosen) utter.voice = chosen;
    utter.rate = opts.rate ?? 1.03;
    utter.pitch = 1.02;

    if (idx === 0) {
      utter.onstart = () => opts.onStart?.();
    }
    utter.onend = () => {
      idx += 1;
      speakNext();
    };
    utter.onerror = () => {
      cancelled = true;
      opts.onEnd?.();
    };
    synth.speak(utter);
  };

  speakNext();
  return true;
}
