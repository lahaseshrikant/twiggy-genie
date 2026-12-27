"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudSun,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { CITY_DEFAULTS } from "@twiggy/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

interface ToolTrace {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result?: any;
  isError?: boolean;
  latencyMs?: number;
  pending?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolTrace[];
  modelUsed?: string;
}

const DEMO_PERSONAS = [
  {
    label: "Bengaluru · Veg · No Peanuts · ₹500",
    profile: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
    samplePrompt:
      "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian",
  },
  {
    label: "Mumbai · Strict Jain · ₹600",
    profile: { diet: "jain", allergens: [], city: "Mumbai", budget: 600 },
    samplePrompt: "Get me a light Jain lunch under ₹350",
  },
  {
    label: "Chennai · Non-Veg · Shellfish Allergy",
    profile: { diet: "nonveg", allergens: ["shellfish"], city: "Chennai", budget: 800 },
    samplePrompt: "I want prawn curry",
  },
  {
    label: "Pune · Hinglish + Voice Ready",
    profile: { diet: "veg", allergens: ["tree_nut"], city: "Pune", budget: 2500 },
    samplePrompt: "350 ke andar kuch teekha South Indian mangwa do jaldi",
  },
];

const ALL_ALLERGENS = [
  "peanut",
  "tree_nut",
  "shellfish",
  "dairy",
  "gluten",
  "soy",
  "egg",
];

export default function GeniePage() {
  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<any>(null);
  const [memory, setMemory] = useState<any>(null);
  const [cart, setCart] = useState<any>(null);
  const [activeOrder, setActiveOrder] = useState<any>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});

  // Auth & Profile Modal states
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
    city: "Bengaluru",
    address: "",
    diet: "veg",
    allergens: ["peanut"] as string[],
    budget: "600",
  });
  const [authError, setAuthError] = useState("");
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);

  // Bonus: Voice In/Out + Hinglish + Weather/Time Smart Suggestions + Group Order
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [isListening, setIsListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [weatherInfo, setWeatherInfo] = useState<{
    tempC: number;
    rainy: boolean;
    slotLabel: string;
    suggestions: string[];
  } | null>(null);
  const [groupShareUrl, setGroupShareUrl] = useState<string>("");

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const fetchUserState = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    const headers = { Authorization: `Bearer ${activeToken}` };
    const [profRes, cartRes, ordRes] = await Promise.all([
      fetch(`${API_URL}/api/profile`, { headers }),
      fetch(`${API_URL}/api/cart`, { headers }),
      fetch(`${API_URL}/api/orders`, { headers }),
    ]);
    if (profRes.ok) {
      const p = await profRes.json();
      setUser(p.user);
      setMemory(p.preference_memory);
    }
    if (cartRes.ok) {
      const c = await cartRes.json();
      setCart(c);
      if (c.group_code && typeof window !== "undefined") {
        setGroupShareUrl(`${window.location.origin}/group/${c.group_code}`);
      }
    }
    if (ordRes.ok) {
      const o = await ordRes.json();
      const latest = o.orders?.[0];
      if (latest) setActiveOrder(latest);
    }
  }, []);

  // Auto-initialize with first demo persona if no saved token
  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token");
    if (saved) {
      setToken(saved);
      void fetchUserState(saved);
    } else {
      void activatePersona(DEMO_PERSONAS[0]);
    }
  }, [fetchUserState]);

  // Bonus: Time-of-day + Open-Meteo live weather smart suggestions
  useEffect(() => {
    if (!user?.city) return;
    const cityKey = String(user.city).toLowerCase();
    const coords = CITY_DEFAULTS[cityKey] ?? CITY_DEFAULTS.bengaluru;
    const hour = new Date().getHours();

    let slotLabel = "Dinner Picks";
    let basePrompts = [
      "Order a comforting veg dinner under ₹350",
      "300 ke andar kuch spicy aur fast mangwa do",
    ];
    if (hour >= 6 && hour < 11) {
      slotLabel = "Morning Breakfast";
      basePrompts = [
        "Order hot South Indian breakfast under ₹250 in 25 minutes",
        "Get me a quick light dosa or idli breakfast",
      ];
    } else if (hour >= 11 && hour < 16) {
      slotLabel = "Lunch Rush";
      basePrompts = [
        "Order a filling lunch meal under ₹350 that arrives in 30 minutes",
        "Light lunch option with mild spice level",
      ];
    } else if (hour >= 16 && hour < 19) {
      slotLabel = "Evening Snack Hour";
      basePrompts = [
        "Order something crispy and spicy for evening snacks under ₹250",
        " Shaam ke nashta ke liye kuch chatpata under ₹250 mangwa do",
      ];
    }

    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current=temperature_2m,precipitation`
    )
      .then((r) => r.json())
      .then((d) => {
        const tempC = Math.round(d?.current?.temperature_2m ?? 27);
        const rainy = Number(d?.current?.precipitation ?? 0) > 0;
        const weatherPrompt = rainy
          ? "It's raining outside—order piping hot spicy comfort food under ₹350"
          : tempC >= 31
            ? "It's warm today—find light, refreshing dishes or desserts under ₹300"
            : "Recommend a top-rated 4.5+ star dish under ₹350 nearby";
        setWeatherInfo({
          tempC,
          rainy,
          slotLabel,
          suggestions: [weatherPrompt, ...basePrompts],
        });
      })
      .catch(() => {
        setWeatherInfo({
          tempC: 27,
          rainy: false,
          slotLabel,
          suggestions: basePrompts,
        });
      });
  }, [user?.city]);

  // G3: Live SSE Order Lifecycle stream
  useEffect(() => {
    if (
      !token ||
      !activeOrder?.order_id ||
      activeOrder.status === "DELIVERED" ||
      activeOrder.status === "CANCELLED"
    ) {
      return;
    }
    const es = new EventSource(
      `${API_URL}/api/orders/${activeOrder.order_id}/events?token=${encodeURIComponent(token)}`
    );
    es.onmessage = (ev) => {
      try {
        const updated = JSON.parse(ev.data);
        setActiveOrder(updated);
      } catch {}
    };
    es.onerror = () => es.close();
    return () => es.close();
  }, [token, activeOrder?.order_id, activeOrder?.status]);

  // Poll shared group cart while group link is active
  useEffect(() => {
    if (!token || !cart?.group_code) return;
    const t = setInterval(() => {
      fetch(`${API_URL}/api/cart`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((c) => c && setCart(c))
        .catch(() => {});
    }, 4000);
    return () => clearInterval(t);
  }, [token, cart?.group_code]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  async function activatePersona(persona: (typeof DEMO_PERSONAS)[number]) {
    const res = await fetch(`${API_URL}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(persona.profile),
    });
    if (!res.ok) return;
    const data = await res.json();
    localStorage.setItem("twiggy_token", data.token);
    setToken(data.token);
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: `Loaded profile for **${persona.profile.city}** (**${persona.profile.diet.toUpperCase()}**, allergens: **${persona.profile.allergens.join(", ") || "none"}**, budget: **₹${persona.profile.budget}**). Try: *"${persona.samplePrompt}"*`,
      },
    ]);
    setGroupShareUrl("");
    setActiveOrder(null);
    await fetchUserState(data.token);
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    const endpoint =
      authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
    const payload =
      authMode === "signup"
        ? {
            ...authForm,
            budget: authForm.budget ? Number(authForm.budget) : null,
          }
        : { email: authForm.email, password: authForm.password };

    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || "Authentication failed");
      return;
    }
    localStorage.setItem("twiggy_token", data.token);
    setToken(data.token);
    setShowAuthModal(false);
    setMessages([]);
    await fetchUserState(data.token);
  }

  async function handleProfileUpdate(updates: Record<string, unknown>) {
    if (!token) return;
    const res = await fetch(`${API_URL}/api/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      await fetchUserState(token);
      setShowProfileDrawer(false);
    }
  }

  function speakText(text: string) {
    if (!ttsEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const clean = text.replace(/[*#_`]/g, "");
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = voiceLang;
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  }

  function toggleVoiceInput() {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Use Chrome or Edge for browser speech recognition.");
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.onstart = () => setIsListening(true);
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput(transcript);
        void sendMessage(transcript);
      }
    };
    recognitionRef.current = rec;
    rec.start();
  }

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || !token || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
    };
    const assistantId = `a_${Date.now() + 1}`;
    const historyForApi = [...messages.filter((m) => m.id !== "welcome"), userMsg];

    setInput("");
    setIsStreaming(true);
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", content: "", toolCalls: [] },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messages: historyForApi.map((m) => ({
            role: m.role,
            content: m.content,
            toolCalls: m.toolCalls,
          })),
          userProfile: user,
          preferenceMemory: memory,
        }),
      });

      if (!res.body) throw new Error("Empty response stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);

          if (ev.type === "tool_start") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      toolCalls: [
                        ...(m.toolCalls ?? []),
                        {
                          id: ev.id,
                          name: ev.name,
                          args: ev.args,
                          pending: true,
                        },
                      ],
                    }
                  : m
              )
            );
          } else if (ev.type === "tool_end") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      toolCalls: (m.toolCalls ?? []).map((tc) =>
                        tc.id === ev.trace.id ? { ...ev.trace, pending: false } : tc
                      ),
                    }
                  : m
              )
            );
            if (
              ["add_to_cart", "place_order", "cancel_order"].includes(
                ev.trace.name
              )
            ) {
              void fetchUserState(token);
            }
          } else if (ev.type === "text_delta") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: ev.content } : m
              )
            );
          } else if (ev.type === "done") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: ev.result.reply,
                      toolCalls: ev.result.toolCalls,
                      modelUsed: ev.result.modelUsed,
                    }
                  : m
              )
            );
            speakText(ev.result.reply);
            await fetchUserState(token);
          } else if (ev.type === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: `⚠️ ${ev.message}` }
                  : m
              )
            );
          }
        }
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: `⚠️ ${err instanceof Error ? err.message : "Request failed"}`,
              }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  }

  async function updateCartItemQty(dishId: string, newQty: number) {
    if (!token) return;
    await fetch(`${API_URL}/api/cart/items`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ dish_id: dishId, quantity: newQty, mode: "set" }),
    });
    await fetchUserState(token);
  }

  async function createGroupLink() {
    if (!token) return;
    const res = await fetch(`${API_URL}/api/cart/group`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const d = await res.json();
      const url = `${window.location.origin}/group/${d.group_code}`;
      setGroupShareUrl(url);
      void navigator.clipboard?.writeText(url);
      await fetchUserState(token);
    }
  }

  const lifecycleSteps = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ];

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/80 px-5 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 font-bold text-slate-950">
            TG
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight">Twiggy Genie</h1>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                MCP Streamable HTTP
              </span>
            </div>
            {user && (
              <p className="text-xs text-slate-400">
                {user.city} ·{" "}
                <span className="font-semibold uppercase text-orange-400">
                  {user.diet}
                </span>{" "}
                · Allergens:{" "}
                {user.allergens?.length ? user.allergens.join(", ") : "none"} ·
                Budget: {user.budget ? `₹${user.budget}` : "No cap"}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value as "en-IN" | "hi-IN")}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200"
            title="Voice Recognition Language"
          >
            <option value="en-IN">Voice: English (IN)</option>
            <option value="hi-IN">Voice: Hinglish / हिन्दी</option>
          </select>

          <button
            onClick={() => setTtsEnabled((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
              ttsEnabled
                ? "border-orange-500/50 bg-orange-500/15 text-orange-300"
                : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            {ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            TTS {ttsEnabled ? "On" : "Off"}
          </button>

          <button
            onClick={() => setShowProfileDrawer((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs hover:bg-slate-700"
          >
            <Settings className="h-3.5 w-3.5" />
            Profile & Guardrails
          </button>

          <button
            onClick={() => setShowAuthModal(true)}
            className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-orange-400"
          >
            Sign Up / Login
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Chat + Persona Switcher + Smart Weather/Memory Chips */}
        <main className="flex flex-1 flex-col overflow-hidden">
          {/* Quick Test Persona Strip */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/80 bg-slate-900/40 px-5 py-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Test Personas:
            </span>
            {DEMO_PERSONAS.map((p) => (
              <button
                key={p.label}
                onClick={() => activatePersona(p)}
                className="rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-200 hover:border-orange-500/60 hover:text-orange-300"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* G2 Preference Memory + Bonus Weather/Time-of-Day Smart Suggestions */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/60 bg-slate-950 px-5 py-2">
            {weatherInfo && (
              <span className="flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-1 text-xs text-sky-300">
                <CloudSun className="h-3.5 w-3.5" />
                {user?.city} · {weatherInfo.tempC}°C · {weatherInfo.slotLabel}
              </span>
            )}

            {memory && memory.past_order_count > 0 && (
              <button
                onClick={() =>
                  sendMessage(
                    `Reorder my usual ${memory.usual_dish} from ${memory.favorite_restaurant_name}`
                  )
                }
                className="flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20"
              >
                <Sparkles className="h-3 w-3" />
                Usual: {memory.usual_dish} ({memory.favorite_restaurant_name})
              </button>
            )}

            {weatherInfo?.suggestions.slice(0, 2).map((s) => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                className="truncate rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-slate-300 hover:border-slate-600"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {messages.map((m) => {
              const readyPreview = m.toolCalls?.find(
                (tc) =>
                  tc.name === "preview_order" &&
                  !tc.isError &&
                  tc.result?.status === "READY"
              );
              const highValueChallenge = m.toolCalls?.find(
                (tc) =>
                  tc.name === "preview_order" &&
                  !tc.isError &&
                  tc.result?.status === "HIGH_VALUE_RECONFIRMATION_REQUIRED"
              );

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "bg-orange-500 font-medium text-slate-950"
                        : "border border-slate-800 bg-slate-900 text-slate-100"
                    }`}
                  >
                    {/* G1: Readable Collapsible MCP Tool-Call Trace */}
                    {m.toolCalls && m.toolCalls.length > 0 && (
                      <div className="mb-3 space-y-1.5">
                        {m.toolCalls.map((tc) => {
                          const isOpen = Boolean(expandedTools[tc.id]);
                          return (
                            <div
                              key={tc.id}
                              className="rounded-lg border border-slate-800 bg-slate-950/90 text-xs"
                            >
                              <button
                                onClick={() =>
                                  setExpandedTools((prev) => ({
                                    ...prev,
                                    [tc.id]: !prev[tc.id],
                                  }))
                                }
                                className="flex w-full items-center justify-between px-2.5 py-1.5 text-left"
                              >
                                <div className="flex items-center gap-2">
                                  {isOpen ? (
                                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                  )}
                                  <span className="font-mono font-semibold text-orange-300">
                                    mcp:{tc.name}
                                  </span>
                                  {tc.pending ? (
                                    <Loader2 className="h-3 w-3 animate-spin text-sky-400" />
                                  ) : tc.isError ? (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                                      {tc.result?.code || "GUARDRAIL"}
                                    </span>
                                  ) : (
                                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                                      OK
                                    </span>
                                  )}
                                </div>
                                {tc.latencyMs !== undefined && (
                                  <span className="font-mono text-[11px] text-slate-400">
                                    {tc.latencyMs}ms
                                  </span>
                                )}
                              </button>
                              {isOpen && (
                                <div className="space-y-1.5 border-t border-slate-800 p-2.5 font-mono text-[11px] text-slate-300">
                                  <div>
                                    <span className="text-slate-500">input: </span>
                                    {JSON.stringify(tc.args)}
                                  </div>
                                  {tc.result !== undefined && (
                                    <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded bg-slate-900 p-2 text-[10px] text-slate-300">
                                      {JSON.stringify(tc.result, null, 2)}
                                    </pre>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {/* Interactive Preview Confirmation Card */}
                    {readyPreview && (
                      <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                            <ShieldCheck className="h-4 w-4" />
                            Guardrails Verified · ₹{readyPreview.result.total_amount} · ETA{" "}
                            {readyPreview.result.eta_minutes} min
                          </span>
                          <button
                            disabled={isStreaming}
                            onClick={() =>
                              sendMessage("Yes, confirmed—please place the order.")
                            }
                            className="rounded-lg bg-emerald-500 px-3 py-1 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                          >
                            Yes, Place Order
                          </button>
                        </div>
                      </div>
                    )}

                    {highValueChallenge && (
                      <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                            <AlertTriangle className="h-4 w-4" />
                            High-Value Order (₹{highValueChallenge.result.total_amount} exceeds ₹2,000)
                          </span>
                          <button
                            disabled={isStreaming}
                            onClick={() =>
                              sendMessage(
                                `Yes, I explicitly re-confirm this high-value order of ₹${highValueChallenge.result.total_amount}.`
                              )
                            }
                            className="rounded-lg bg-amber-400 px-3 py-1 font-semibold text-slate-950 hover:bg-amber-300"
                          >
                            Re-Confirm Amount
                          </button>
                        </div>
                      </div>
                    )}

                    {m.modelUsed && (
                      <div className="mt-1.5 text-[10px] text-slate-500">
                        via {m.modelUsed}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {activeOrder && (
              <div className="max-w-2xl rounded-2xl border border-orange-500/30 bg-slate-900/95 px-4 py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-orange-300">
                    <Truck className="h-4 w-4" />
                    Live Order Stream · {activeOrder.order_id} ({activeOrder.restaurant_name})
                  </span>
                  <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold text-orange-300">
                    {activeOrder.status}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {lifecycleSteps.map((step, idx) => {
                    const done = idx <= lifecycleSteps.indexOf(activeOrder.status);
                    return (
                      <span
                        key={step}
                        className={`rounded-md px-2 py-0.5 text-[10px] ${
                          done
                            ? "bg-emerald-500/20 font-semibold text-emerald-300"
                            : "bg-slate-800 text-slate-500"
                        }`}
                      >
                        {step.replace(/_/g, " ")}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Composer + Mic */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-slate-800 bg-slate-900/80 px-5 py-3"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                  isListening
                    ? "animate-pulse border-red-500 bg-red-500/20 text-red-400"
                    : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
                title="Voice Order (English / Hinglish)"
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder='Ask Genie in English or Hinglish: "Order spicy veg under ₹300 in 30 mins, no peanuts"...'
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-orange-500 focus:outline-none"
              />

              <button
                type="submit"
                disabled={isStreaming || !input.trim()}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-orange-500 px-4 text-sm font-semibold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
              >
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Send
              </button>
            </div>
          </form>
        </main>

        {/* Right Sidebar: Live Cart + Group Order Link + Live SSE Order Tracker */}
        <aside className="flex w-80 flex-col border-l border-slate-800 bg-slate-900/60 lg:w-96">
          {/* Live Cart Section */}
          <div className="flex-1 overflow-y-auto p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <ShoppingBag className="h-4 w-4 text-orange-400" />
                Live MCP Cart
              </h2>
              {cart?.restaurant && (
                <button
                  onClick={createGroupLink}
                  className="flex items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-500/10 px-2 py-1 text-[11px] font-medium text-orange-300 hover:bg-orange-500/20"
                >
                  <Users className="h-3 w-3" />
                  Group Link
                </button>
              )}
            </div>

            {groupShareUrl && (
              <div className="mb-3 rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-xs">
                <div className="mb-1 font-semibold text-sky-300">
                  Shared Group Cart Active
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={groupShareUrl}
                    className="flex-1 truncate rounded bg-slate-950 px-2 py-1 text-[11px] text-slate-300"
                  />
                  <button
                    onClick={() => navigator.clipboard?.writeText(groupShareUrl)}
                    className="rounded bg-slate-800 p-1.5 hover:bg-slate-700"
                    title="Copy Link"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={groupShareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded bg-sky-500 p-1.5 text-slate-950 hover:bg-sky-400"
                    title="Open Friend View"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}

            {!cart || cart.items?.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                Your cart is empty. Ask Genie to find dishes matching your diet,
                spice, price, and ETA!
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200">
                      {cart.restaurant?.name}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                      <Clock className="h-3 w-3" />
                      {cart.eta_minutes} min
                    </span>
                  </div>

                  <div className="mt-2.5 divide-y divide-slate-800/80">
                    {cart.items.map((item: any) => (
                      <div
                        key={item.dish_id}
                        className="flex items-center justify-between py-2 text-xs"
                      >
                        <div className="pr-2">
                          <div className="font-medium text-slate-200">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            ₹{item.unit_price} · Spice {item.spice_level}/5
                            {item.added_by && item.added_by !== "Host" && (
                              <span className="ml-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                                +{item.added_by}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              updateCartItemQty(item.dish_id, item.quantity - 1)
                            }
                            className="h-6 w-6 rounded bg-slate-800 font-bold hover:bg-slate-700"
                          >
                            -
                          </button>
                          <span className="w-5 text-center font-mono">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() =>
                              updateCartItemQty(item.dish_id, item.quantity + 1)
                            }
                            className="h-6 w-6 rounded bg-slate-800 font-bold hover:bg-slate-700"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5 text-sm font-bold">
                    <span>Total</span>
                    <span
                      className={
                        cart.exceeds_budget ? "text-amber-400" : "text-emerald-400"
                      }
                    >
                      ₹{cart.total_amount}
                    </span>
                  </div>
                  {cart.budget_limit && (
                    <div className="mt-1 text-[11px] text-slate-400">
                      Profile Budget: ₹{cart.budget_limit}{" "}
                      {cart.exceeds_budget && "(Exceeds budget!)"}
                    </div>
                  )}
                </div>

                <button
                  disabled={isStreaming}
                  onClick={() =>
                    sendMessage("Preview my cart and check if it's ready to order.")
                  }
                  className="w-full rounded-xl bg-orange-500 py-2 text-xs font-bold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
                >
                  Preview & Confirm via Genie
                </button>
              </div>
            )}

            {/* G3: Live SSE Order Tracker */}
            {activeOrder && (
              <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-orange-300">
                    <Truck className="h-4 w-4" />
                    Live Order · {activeOrder.order_id}
                  </span>
                  <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold text-orange-300">
                    {activeOrder.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {activeOrder.restaurant_name} · ₹{activeOrder.total_amount} ·{" "}
                  {activeOrder.status === "DELIVERED"
                    ? "Arrived!"
                    : activeOrder.status === "CANCELLED"
                      ? "Refunded"
                      : `~${activeOrder.eta_minutes_remaining} min remaining`}
                </p>

                {activeOrder.status !== "CANCELLED" && (
                  <div className="mt-3 space-y-1.5">
                    {lifecycleSteps.map((step, idx) => {
                      const currentIdx = lifecycleSteps.indexOf(
                        activeOrder.status
                      );
                      const done = idx <= currentIdx;
                      return (
                        <div
                          key={step}
                          className="flex items-center gap-2 text-[11px]"
                        >
                          <CheckCircle2
                            className={`h-3.5 w-3.5 ${
                              done ? "text-emerald-400" : "text-slate-700"
                            }`}
                          />
                          <span
                            className={
                              done
                                ? "font-medium text-slate-200"
                                : "text-slate-600"
                            }
                          >
                            {step.replace(/_/g, " ")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {["PLACED", "ACCEPTED", "PREPARING"].includes(
                  activeOrder.status
                ) && (
                  <button
                    onClick={() =>
                      sendMessage(`Cancel my order ${activeOrder.order_id}`)
                    }
                    className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 py-1.5 text-[11px] font-medium text-red-300 hover:bg-red-500/20"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Order
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Profile & Guardrails Drawer */}
      {showProfileDrawer && user && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="text-base font-bold">Edit Profile & Code Guardrails</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const selectedAllergens = ALL_ALLERGENS.filter((a) =>
                  fd.get(`alg_${a}`)
                );
                void handleProfileUpdate({
                  city: fd.get("city"),
                  address: fd.get("address"),
                  diet: fd.get("diet"),
                  budget: fd.get("budget") ? Number(fd.get("budget")) : null,
                  allergens: selectedAllergens,
                });
              }}
              className="mt-4 space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-slate-400">City</label>
                  <select
                    name="city"
                    defaultValue={user.city}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                  >
                    {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Strict Diet</label>
                  <select
                    name="diet"
                    defaultValue={user.diet}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                  >
                    <option value="jain">Jain</option>
                    <option value="veg">Vegetarian</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-slate-400">Delivery Address</label>
                <input
                  name="address"
                  defaultValue={user.address}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                />
              </div>

              <div>
                <label className="mb-1 block text-slate-400">
                  Default Budget (₹, blank for none)
                </label>
                <input
                  name="budget"
                  type="number"
                  defaultValue={user.budget ?? ""}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                />
              </div>

              <div>
                <label className="mb-1 block text-slate-400">
                  Hard-Blocked Allergens
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_ALLERGENS.map((a) => (
                    <label
                      key={a}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5"
                    >
                      <input
                        type="checkbox"
                        name={`alg_${a}`}
                        defaultChecked={user.allergens?.includes(a)}
                      />
                      {a}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProfileDrawer(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-orange-500 px-4 py-1.5 font-semibold text-slate-950"
                >
                  Save Guardrails
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* M1 Sign Up / Login Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {authMode === "signup" ? "Create Twiggy Account" : "Sign In"}
              </h3>
              <button
                onClick={() => setAuthMode(authMode === "signup" ? "login" : "signup")}
                className="text-xs text-orange-400 underline"
              >
                {authMode === "signup" ? "Have an account? Login" : "Need an account? Sign up"}
              </button>
            </div>

            {authError && (
              <div className="mt-2 rounded-lg bg-red-500/20 p-2 text-xs text-red-300">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-2.5 text-xs">
              {authMode === "signup" && (
                <input
                  required
                  placeholder="Full Name"
                  value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5"
                />
              )}
              <input
                required
                type="email"
                placeholder="Email address"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5"
              />
              <input
                required
                type="password"
                placeholder="Password"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5"
              />

              {authMode === "signup" && (
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={authForm.city}
                    onChange={(e) => setAuthForm({ ...authForm, city: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-950 p-2"
                  >
                    {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                  <select
                    value={authForm.diet}
                    onChange={(e) => setAuthForm({ ...authForm, diet: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-950 p-2"
                  >
                    <option value="jain">Jain</option>
                    <option value="veg">Veg</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Budget ₹"
                    value={authForm.budget}
                    onChange={(e) => setAuthForm({ ...authForm, budget: e.target.value })}
                    className="rounded-lg border border-slate-700 bg-slate-950 p-2"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-orange-500 px-4 py-1.5 font-semibold text-slate-950"
                >
                  {authMode === "signup" ? "Sign Up" : "Login"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}