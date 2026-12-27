"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudRain,
  CloudSun,
  Copy,
  Dices,
  ExternalLink,
  Flame,
  History,
  Leaf,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  User,
  Users,
  Volume2,
  WifiOff,
  X,
} from "lucide-react";
import { CITY_DEFAULTS, scrubInternalReplyArtifacts } from "@twiggy/shared";
import { MarkdownMessage } from "@/components/MarkdownMessage";
import { ToolTraceItem, ToolTraceList } from "@/components/ToolTraceList";
import {
  BudgetWarningCard,
  HighValueWarningCard,
  LiveOrderTrackingCard,
  OrderPreviewCard,
} from "@/components/OrderCards";
import { EqualizerBars, TwiggyLogo } from "@/components/TwiggyLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AudioSettingsPopover, VoiceDock } from "@/components/VoiceDock";
import { CulinaryAtelierBg } from "@/components/CulinaryAtelierBg";
import { SpiceConfetti } from "@/components/SpiceConfetti";
import { SpotlightCard } from "@/components/SpotlightCard";
import { playSound, speakConcierge, stopSpeaking } from "@/lib/sound";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(
  /\/$/,
  ""
);

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolTraceItem[];
  modelUsed?: string;
}

interface ToastMessage {
  id: string;
  kind: "error" | "success" | "info";
  text: string;
}

const DEMO_PERSONAS = [
  {
    id: "blr-veg",
    title: "Bengaluru · Veg",
    subtitle: "No peanuts · Budget ₹500",
    badge: "Veg",
    profile: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
    samplePrompt:
      "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian",
  },
  {
    id: "bom-jain",
    title: "Mumbai · Strict Jain",
    subtitle: "No allergens · Budget ₹600",
    badge: "Jain",
    profile: { diet: "jain", allergens: [], city: "Mumbai", budget: 600 },
    samplePrompt: "Get me a light Jain lunch under ₹350",
  },
  {
    id: "maa-shellfish",
    title: "Chennai · Non-Veg",
    subtitle: "Shellfish allergy · Budget ₹800",
    badge: "Allergy",
    profile: { diet: "nonveg", allergens: ["shellfish"], city: "Chennai", budget: 800 },
    samplePrompt: "I want prawn curry",
  },
  {
    id: "pnq-hinglish",
    title: "Pune · Hinglish",
    subtitle: "No tree nuts · Budget ₹2,500",
    badge: "Hinglish",
    profile: { diet: "veg", allergens: ["tree_nut"], city: "Pune", budget: 2500 },
    samplePrompt: "350 ke andar kuch teekha South Indian mangwa do jaldi",
  },
];

const CRAVING_CARDS = [
  {
    title: "Fiery & Fast",
    prompt: "Order something spicy under ₹300 that arrives in 30 minutes",
    tag: "30 min rush",
    icon: Flame,
    tone: "from-orange-500/15 to-rose-500/10 border-orange-500/25 hover:border-orange-500/55",
    iconTone: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  },
  {
    title: "Pure Comfort",
    prompt: "Find me a comforting mild dinner under ₹350 with top rating",
    tag: "Crowd favorite",
    icon: Leaf,
    tone: "from-emerald-500/15 to-teal-500/10 border-emerald-500/25 hover:border-emerald-500/55",
    iconTone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  },
  {
    title: "Hinglish Mood",
    prompt: "350 ke andar kuch chatpata South Indian mangwa do jaldi",
    tag: "Voice ready",
    icon: Mic,
    tone: "from-amber-500/15 to-orange-500/10 border-amber-500/25 hover:border-amber-500/55",
    iconTone: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  },
  {
    title: "Test Safety Shield",
    prompt: "I want prawn curry with extra spice",
    tag: "Guardrail check",
    icon: ShieldAlert,
    tone: "from-rose-500/12 to-amber-500/10 border-rose-500/25 hover:border-rose-500/55",
    iconTone: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  },
];

const DEMO_LOGINS = [
  { label: "Aarav · Veg", email: "aarav@twiggy.demo", hint: "Bengaluru · Past order" },
  { label: "Priya · Jain", email: "priya@twiggy.demo", hint: "Mumbai · Strict Jain" },
  { label: "Rohan · Shellfish Allergy", email: "rohan@twiggy.demo", hint: "Chennai · Non-veg" },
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

const ALL_CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];

const ALLERGEN_LABEL: Record<string, string> = {
  peanut: "Peanut",
  tree_nut: "Tree Nut",
  shellfish: "Shellfish",
  dairy: "Dairy",
  gluten: "Gluten",
  soy: "Soy",
  egg: "Egg",
};

const FOOD_INTENT_RE =
  /\b(order|food|eat|khana|mangwa|bhook|hungry|lunch|dinner|breakfast|snack|nashta|chai|spicy|teekha|mild|sweet|dessert|biryani|dosa|idli|paneer|curry|pizza|burger|noodle|rice|thali|roti|naan|prawn|chicken|mutton|veg|jain|egg|allerg|peanut|shellfish|dairy|gluten|budget|price|under|₹|rs|inr|menu|kitchen|restaurant|eta|fast|jaldi|deliver|cart|basket|cancel|track|reorder|usual|preview|confirm|yes|no|swap|change)\b/i;

const GREETING_RE =
  /\b(hi|hello|hey|heya|yo|namaste|namaskar|hola|sup|good\s*(morning|afternoon|evening|night)|kaise\s*ho|kya\s*haal)\b/i;

const BANTER_RE =
  /\b(gf|bf|girlfriend|boyfriend|shaadi|pyaar|pyar|love|crush|single|marry|dil|joke|funny|bore|bored|roast|flirt|date|ex|breakup)\b/i;

const THANKS_RE =
  /\b(thank|thanks|thx|shukriya|dhanyavaad|awesome|amazing|nice|great|best|mast|superb|cool|brilliant|op|lit)\b/i;

const META_RE =
  /\b(help|who are you|what can you|how does|features|kya kar|kaun ho|kaise kaam)\b/i;

function pickForText(options: string[], seedText: string): string {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) | 0;
  }
  return options[Math.abs(hash) % options.length];
}

function getSmartThinkingLabel(
  toolCalls: ToolTraceItem[] | undefined,
  prevUserText: string,
  elapsedSec: number,
  userCity?: string
): string {
  const list = toolCalls ?? [];
  const pending = list.find((tc) => tc.pending);

  // 1. Live active MCP tool call — always reflect real backend work
  if (pending) {
    const a = pending.args ?? {};
    const city = String(a.city || userCity || "your city");
    switch (pending.name) {
      case "search_restaurants":
        return a.query
          ? `Scouting “${String(a.query)}” spots in ${city}…`
          : `Finding safe open kitchens in ${city}…`;
      case "get_menu":
        return "Peeking at prices, spice levels & allergens…";
      case "add_to_cart":
        if (a.clear_cart) return "Giving your basket a fresh clean plate…";
        return a.quantity === 0
          ? "Taking that dish off your plate…"
          : "Running safety checks & updating your basket…";
      case "view_cart":
        return "Checking what’s sizzling in your basket…";
      case "preview_order":
        return "Final check: diet shield, allergens & budget…";
      case "place_order":
        return "Sending your feast straight to the kitchen…";
      case "track_order":
        return "Checking live vibes from the kitchen…";
      case "cancel_order":
        return "Cancelling gently & starting your refund…";
      default:
        return "Checking in with Twiggy kitchens…";
    }
  }

  // 2. Tools already ran — narrate what actually happened while writing reply
  if (list.length > 0) {
    const last = list[list.length - 1];
    const hasGuardrail = list.some(
      (tc) =>
        tc.isError ||
        tc.result?.status === "HIGH_VALUE_RECONFIRMATION_REQUIRED" ||
        Boolean(tc.result?.blocked_query_notice)
    );
    if (hasGuardrail) return "Safety shield caught something — plating safe swaps…";
    if (last.name === "place_order" && !last.isError)
      return "Order locked in — plating your confirmation…";
    if (last.name === "preview_order" && !last.isError)
      return "All green — folding your Golden Ticket…";
    if (last.name === "search_restaurants") {
      const count =
        last.result?.total_matching_restaurants ?? last.result?.restaurants?.length;
      if (count === 0) return "Tricky craving! Cooking up smart alternatives…";
      if (typeof count === "number")
        return `Tasting ${count} safe ${count === 1 ? "pick" : "picks"} to recommend…`;
    }
    if (last.name === "add_to_cart") return "Basket updated — adding the finishing touch…";
    return "Plating the final details for you…";
  }

  // 3. No tools called yet — witty, warm, honest personality matched to intent
  if (FOOD_INTENT_RE.test(prevUserText)) {
    if (elapsedSec >= 6) return "Slow-cooking the best pick — almost served…";
    if (elapsedSec >= 2) return "Sizing up the tastiest move for your plate…";
    return pickForText(
      [
        "Catching the vibe of your craving…",
        "Tuning the spice radar to your taste…",
        "Listening closely to your appetite…",
      ],
      prevUserText
    );
  }

  if (GREETING_RE.test(prevUserText)) {
    if (elapsedSec >= 3) return "Serving up a warm hello…";
    return pickForText(
      [
        "Polishing the magic lamp for you…",
        "Namaste! Genie’s lamp is glowing…",
        "Hey there — waking up the spice genie…",
      ],
      prevUserText
    );
  }

  if (BANTER_RE.test(prevUserText)) {
    if (elapsedSec >= 3) return "Adding a pinch of masala to this comeback…";
    return pickForText(
      [
        "Ooh, spicy off-menu question! One sec…",
        "Even the Genie grinned at that one…",
        "Stirring up a charming comeback…",
      ],
      prevUserText
    );
  }

  if (THANKS_RE.test(prevUserText)) {
    return pickForText(
      [
        "Aw, blushing in saffron over here…",
        "Always happy to serve — one warm sec…",
      ],
      prevUserText
    );
  }

  if (META_RE.test(prevUserText)) {
    return pickForText(
      [
        "Unrolling the Genie’s secret menu…",
        "Opening the spice cabinet of tricks…",
      ],
      prevUserText
    );
  }

  if (elapsedSec >= 6) return "Slow-simmering a thoughtful answer — almost there…";
  if (elapsedSec >= 2) return "Letting that idea simmer for a sec…";
  return pickForText(
    [
      "Rubbing the magic lamp…",
      "Summoning a pinch of Genie magic…",
      "Warming up a witty reply…",
    ],
    prevUserText
  );
}

const ROULETTE_CRAVINGS = [
  "Surprise me with a top-rated spicy dinner under ₹350",
  "Something crispy, tangy and comforting under ₹300 in 30 mins",
  "350 ke andar kuch mazedaar chef special mangwa do",
  "A warm soul-soothing meal with mild spice under ₹320",
  "Best-rated crowd favorite nearby under ₹400",
];

const EMPTY_AUTH_FORM = {
  name: "",
  email: "",
  password: "",
  city: "Bengaluru",
  address: "",
  diet: "veg",
  allergens: [] as string[],
  budget: "600",
};

export default function GeniePage() {
  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<any>(null);
  const [memory, setMemory] = useState<any>(null);
  const [cart, setCart] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [activeOrder, setActiveOrder] = useState<any>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [thinkingSec, setThinkingSec] = useState(0);

  // Connection & UI state
  const [backendStatus, setBackendStatus] = useState<"checking" | "online" | "offline">(
    "checking"
  );
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<"cart" | "orders">("cart");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showPersonaMenu, setShowPersonaMenu] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [mutatingDishId, setMutatingDishId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [isSpinningRoulette, setIsSpinningRoulette] = useState(false);
  const [roulettePreview, setRoulettePreview] = useState<string | null>(null);

  // Auth & Profile modals
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authForm, setAuthForm] = useState(EMPTY_AUTH_FORM);
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  // Group order picker modal
  const [showGroupPicker, setShowGroupPicker] = useState(false);
  const [pickerRestaurants, setPickerRestaurants] = useState<any[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [groupShareUrl, setGroupShareUrl] = useState<string>("");

  // Upgraded Voice & Audio Studio state
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [soundFxEnabled, setSoundFxEnabled] = useState(true);
  const [voiceURI, setVoiceURI] = useState("");
  const [speechRate, setSpeechRate] = useState(1.03);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  // Contextual weather chips
  const [weatherInfo, setWeatherInfo] = useState<{
    tempC: number;
    rainy: boolean;
    slotLabel: string;
    suggestions: string[];
  } | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const personaMenuRef = useRef<HTMLDivElement>(null);
  const voiceTranscriptRef = useRef<string>("");
  const voiceCanceledRef = useRef<boolean>(false);
  const prevOrderStatusRef = useRef<string | null>(null);

  // Load persisted audio preferences
  useEffect(() => {
    try {
      const s = localStorage.getItem("twiggy_audio_prefs");
      if (s) {
        const parsed = JSON.parse(s);
        if (typeof parsed.ttsEnabled === "boolean") setTtsEnabled(parsed.ttsEnabled);
        if (typeof parsed.soundFxEnabled === "boolean") setSoundFxEnabled(parsed.soundFxEnabled);
        if (parsed.voiceLang === "en-IN" || parsed.voiceLang === "hi-IN") setVoiceLang(parsed.voiceLang);
        if (typeof parsed.voiceURI === "string") setVoiceURI(parsed.voiceURI);
        if (typeof parsed.speechRate === "number") setSpeechRate(parsed.speechRate);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        "twiggy_audio_prefs",
        JSON.stringify({ ttsEnabled, soundFxEnabled, voiceLang, voiceURI, speechRate })
      );
    } catch {}
  }, [ttsEnabled, soundFxEnabled, voiceLang, voiceURI, speechRate]);

  // Track elapsed wait seconds while streaming (drives smart, honest status text)
  useEffect(() => {
    if (!isStreaming) {
      setThinkingSec(0);
      return;
    }
    const started = Date.now();
    const t = setInterval(() => {
      setThinkingSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => clearInterval(t);
  }, [isStreaming]);

  const pushToast = useCallback(
    (kind: ToastMessage["kind"], text: string) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  // Outside click for persona menu
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (personaMenuRef.current && !personaMenuRef.current.contains(e.target as Node)) {
        setShowPersonaMenu(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Keyboard shortcuts (Escape closes overlays & stops speech)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setShowPersonaMenu(false);
        setShowAuthModal(false);
        setShowProfileDrawer(false);
        setShowGroupPicker(false);
        stopSpeaking();
        setSpeakingMsgId(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const checkHealth = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch(`${API_URL}/healthz`, {
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        setBackendStatus("online");
        return true;
      }
    } catch {}
    setBackendStatus("offline");
    return false;
  }, []);

  const fetchUserState = useCallback(async (activeToken: string) => {
    if (!activeToken) return false;
    const headers = { Authorization: `Bearer ${activeToken}` };
    try {
      const [profRes, cartRes, ordRes] = await Promise.all([
        fetch(`${API_URL}/api/profile`, { headers }),
        fetch(`${API_URL}/api/cart`, { headers }),
        fetch(`${API_URL}/api/orders`, { headers }),
      ]);
      if (profRes.status === 401) {
        localStorage.removeItem("twiggy_token");
        setToken("");
        setUser(null);
        return false;
      }
      setBackendStatus("online");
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
        } else {
          setGroupShareUrl("");
        }
      }
      if (ordRes.ok) {
        const o = await ordRes.json();
        const list = Array.isArray(o.orders) ? o.orders : [];
        setOrders(list);
        const live = list.find(
          (ord: any) => ord.status !== "DELIVERED" && ord.status !== "CANCELLED"
        );
        setActiveOrder(live ?? null);
      }
      return true;
    } catch {
      setBackendStatus("offline");
      return false;
    }
  }, []);

  const activatePersona = useCallback(
    async (persona: (typeof DEMO_PERSONAS)[number]) => {
      setShowPersonaMenu(false);
      setIsBootstrapping(true);
      stopSpeaking();
      setSpeakingMsgId(null);
      try {
        const res = await fetch(`${API_URL}/api/eval/token`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(persona.profile),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error("Could not initialize demo profile");
        const data = await res.json();
        localStorage.setItem("twiggy_token", data.token);
        setToken(data.token);
        setBackendStatus("online");
        setMessages([]);
        setGroupShareUrl("");
        setOrders([]);
        setActiveOrder(null);
        setSidebarTab("cart");
        await fetchUserState(data.token);
        playSound("verified", soundFxEnabled);
        pushToast("info", `Switched to ${persona.title}`);
      } catch {
        setBackendStatus("offline");
        pushToast("error", "Could not reach the Twiggy Commerce Engine. Retrying...");
      } finally {
        setIsBootstrapping(false);
      }
    },
    [fetchUserState, pushToast, soundFxEnabled]
  );

  const bootstrapSession = useCallback(async () => {
    setIsBootstrapping(true);
    const healthy = await checkHealth();
    if (!healthy) {
      setIsBootstrapping(false);
      return;
    }
    const saved =
      typeof window !== "undefined" ? localStorage.getItem("twiggy_token") : null;
    if (saved) {
      setToken(saved);
      const ok = await fetchUserState(saved);
      if (ok) {
        setIsBootstrapping(false);
        return;
      }
    }
    await activatePersona(DEMO_PERSONAS[0]);
  }, [activatePersona, checkHealth, fetchUserState]);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  useEffect(() => {
    if (backendStatus !== "offline") return;
    const timer = setInterval(() => {
      void bootstrapSession();
    }, 4500);
    return () => clearInterval(timer);
  }, [backendStatus, bootstrapSession]);

  // Time-of-day + Open-Meteo weather chips
  useEffect(() => {
    if (!user?.city) return;
    const cityKey = String(user.city).toLowerCase();
    const coords = CITY_DEFAULTS[cityKey] ?? CITY_DEFAULTS.bengaluru;
    const hour = new Date().getHours();

    let slotLabel = "Dinner Mood";
    let basePrompts = [
      "Order a comforting veg dinner under ₹350",
      "300 ke andar kuch spicy aur fast mangwa do",
    ];
    if (hour >= 6 && hour < 11) {
      slotLabel = "Morning Fuel";
      basePrompts = [
        "Order hot South Indian breakfast under ₹250 in 25 minutes",
        "Get me a quick light dosa or idli breakfast",
      ];
    } else if (hour >= 11 && hour < 16) {
      slotLabel = "Lunch Rush";
      basePrompts = [
        "Order a filling lunch meal under ₹350 in 30 minutes",
        "Light lunch option with mild spice level",
      ];
    } else if (hour >= 16 && hour < 19) {
      slotLabel = "Chai & Snacks";
      basePrompts = [
        "Crispy spicy evening snack under ₹250",
        "Shaam ke nashta ke liye kuch chatpata under ₹250",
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
          ? "It's raining — order piping hot comfort food under ₹350"
          : tempC >= 31
            ? "Warm day — light refreshing dish or dessert under ₹300"
            : "Top-rated dish under ₹350 nearby";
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

  // G3: Live SSE Order Lifecycle stream + celebratory audio cue
  useEffect(() => {
    if (
      !token ||
      !activeOrder?.order_id ||
      activeOrder.status === "DELIVERED" ||
      activeOrder.status === "CANCELLED"
    ) {
      return;
    }
    prevOrderStatusRef.current = activeOrder.status;
    const es = new EventSource(
      `${API_URL}/api/orders/${activeOrder.order_id}/events?token=${encodeURIComponent(token)}`
    );
    es.onmessage = (ev) => {
      try {
        const updated = JSON.parse(ev.data);
        if (updated.status === "DELIVERED" && prevOrderStatusRef.current !== "DELIVERED") {
          playSound("delivered", soundFxEnabled);
          setConfettiKey((k) => k + 1);
          pushToast("success", `Order from ${updated.restaurant_name} has arrived!`);
        }
        prevOrderStatusRef.current = updated.status;
        setActiveOrder(updated);
        setOrders((prev) => {
          const exists = prev.some((o) => o.order_id === updated.order_id);
          return exists
            ? prev.map((o) => (o.order_id === updated.order_id ? updated : o))
            : [updated, ...prev];
        });
      } catch {}
    };
    es.onerror = () => es.close();
    return () => es.close();
  }, [token, activeOrder?.order_id, activeOrder?.status, pushToast, soundFxEnabled]);

  // Poll shared group cart while active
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
    chatEndRef.current?.scrollIntoView({
      behavior: isStreaming ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isStreaming, activeOrder?.status]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
      recognitionRef.current?.abort?.();
      micStream?.getTracks().forEach((tr) => tr.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLogout() {
    localStorage.removeItem("twiggy_token");
    stopSpeaking();
    setSpeakingMsgId(null);
    setToken("");
    setUser(null);
    setMemory(null);
    setCart(null);
    setOrders([]);
    setActiveOrder(null);
    setGroupShareUrl("");
    setMessages([]);
    setShowPersonaMenu(false);
    setShowProfileDrawer(false);
    setAuthMode("login");
    setAuthForm(EMPTY_AUTH_FORM);
    setAuthError("");
    setShowAuthModal(true);
    pushToast("info", "Signed out cleanly");
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);
    try {
      const endpoint = authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload =
        authMode === "signup"
          ? {
              name: authForm.name.trim(),
              email: authForm.email.trim(),
              password: authForm.password,
              city: authForm.city,
              address: authForm.address.trim() || undefined,
              diet: authForm.diet,
              allergens: authForm.allergens,
              budget: authForm.budget.trim() ? Number(authForm.budget) : null,
            }
          : { email: authForm.email.trim(), password: authForm.password };

      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed");
        playSound("error", soundFxEnabled);
        return;
      }
      localStorage.setItem("twiggy_token", data.token);
      setToken(data.token);
      setBackendStatus("online");
      setShowAuthModal(false);
      setAuthForm(EMPTY_AUTH_FORM);
      setMessages([]);
      setGroupShareUrl("");
      setActiveOrder(null);
      await fetchUserState(data.token);
      playSound("verified", soundFxEnabled);
      pushToast(
        "success",
        authMode === "signup"
          ? `Welcome to Twiggy Genie, ${data.user.name}!`
          : `Welcome back, ${data.user.name}!`
      );
    } catch {
      setAuthError("Could not reach the server. Please check connection and retry.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleProfileUpdate(updates: Record<string, unknown>) {
    if (!token) return;
    setProfileSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data.error || "Failed to save preferences");
        return;
      }
      await fetchUserState(token);
      setShowProfileDrawer(false);
      playSound("verified", soundFxEnabled);
      pushToast("success", "Dietary shield & address updated");
    } catch {
      pushToast("error", "Network error while saving preferences");
    } finally {
      setProfileSaving(false);
    }
  }

  function speakMessage(msgId: string, text: string, force = false) {
    if (!force && !ttsEnabled) return;
    if (speakingMsgId === msgId) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    const ok = speakConcierge(text, {
      lang: voiceLang,
      voiceURI,
      rate: speechRate,
      onStart: () => setSpeakingMsgId(msgId),
      onEnd: () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur)),
    });
    if (!ok && force) {
      pushToast("info", "Speech playback isn't available in this browser.");
    }
  }

  function cleanupMicStream() {
    setMicStream((cur) => {
      cur?.getTracks().forEach((tr) => tr.stop());
      return null;
    });
  }

  async function startVoiceInput() {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      pushToast("info", "Use Chrome or Edge for live voice ordering.");
      return;
    }
    stopSpeaking();
    setSpeakingMsgId(null);
    voiceCanceledRef.current = false;
    voiceTranscriptRef.current = "";
    setInterimTranscript("");

    // Acquire live mic stream for real Web Audio frequency bars (optional enhancement)
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setMicStream(stream);
      } catch {
        // Proceed anyway with SpeechRecognition's ambient fallback waveform
      }
    }

    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setIsListening(true);
      playSound("mic-on", soundFxEnabled);
    };
    rec.onresult = (event: any) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
      }
      const clean = combined.trim();
      voiceTranscriptRef.current = clean;
      setInterimTranscript(clean);
      setInput(clean);
    };
    rec.onerror = (event: any) => {
      if (event?.error && event.error !== "no-speech" && event.error !== "aborted") {
        pushToast("error", `Mic issue: ${event.error}`);
      }
      setIsListening(false);
      cleanupMicStream();
    };
    rec.onend = () => {
      setIsListening(false);
      cleanupMicStream();
      const captured = voiceTranscriptRef.current.trim();
      if (!voiceCanceledRef.current && captured) {
        playSound("mic-off", soundFxEnabled);
        setInterimTranscript("");
        void sendMessage(captured);
      } else {
        setInterimTranscript("");
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      cleanupMicStream();
      setIsListening(false);
    }
  }

  function cancelVoiceInput() {
    voiceCanceledRef.current = true;
    voiceTranscriptRef.current = "";
    setInterimTranscript("");
    try {
      recognitionRef.current?.abort?.();
    } catch {}
    setIsListening(false);
    cleanupMicStream();
    playSound("mic-off", soundFxEnabled);
  }

  function finishVoiceAndSend() {
    voiceCanceledRef.current = false;
    try {
      recognitionRef.current?.stop?.();
    } catch {
      const captured = voiceTranscriptRef.current.trim();
      setIsListening(false);
      cleanupMicStream();
      if (captured) void sendMessage(captured);
    }
  }

  function toggleVoiceInput() {
    if (isListening) finishVoiceAndSend();
    else void startVoiceInput();
  }

  function copyMessage(id: string, text: string) {
    const clean = scrubInternalReplyArtifacts(text);
    void navigator.clipboard?.writeText(clean).then(() => {
      setCopiedMsgId(id);
      playSound("click", soundFxEnabled);
      setTimeout(() => setCopiedMsgId((cur) => (cur === id ? null : cur)), 1600);
    });
  }

  function spinChefRoulette() {
    if (isSpinningRoulette || isStreaming) return;
    setIsSpinningRoulette(true);
    playSound("mic-on", soundFxEnabled);
    let ticks = 0;
    const totalTicks = 8;
    const winner =
      ROULETTE_CRAVINGS[Math.floor(Math.random() * ROULETTE_CRAVINGS.length)];

    const timer = setInterval(() => {
      ticks += 1;
      if (ticks < totalTicks) {
        setRoulettePreview(ROULETTE_CRAVINGS[ticks % ROULETTE_CRAVINGS.length]);
      } else {
        clearInterval(timer);
        setRoulettePreview(winner);
        setIsSpinningRoulette(false);
        playSound("verified", soundFxEnabled);
        setTimeout(() => {
          setRoulettePreview(null);
          void sendMessage(winner);
        }, 380);
      }
    }, 85);
  }

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text) return;
    if (isStreaming) return;
    if (!token) {
      pushToast(
        "error",
        backendStatus === "offline"
          ? "Still connecting to Twiggy Commerce Engine. Please retry in a moment."
          : "Please sign in or pick a demo persona to start ordering."
      );
      if (backendStatus === "online") setShowAuthModal(true);
      return;
    }

    stopSpeaking();
    setSpeakingMsgId(null);
    playSound("send", soundFxEnabled);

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

      if (!res.ok) {
        const errText = await res.text().catch(() => "Request failed");
        throw new Error(errText || `HTTP ${res.status}`);
      }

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
          let ev: any;
          try {
            ev = JSON.parse(line);
          } catch {
            continue;
          }

          if (ev.type === "tool_start") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      toolCalls: [
                        ...(m.toolCalls ?? []),
                        { id: ev.id, name: ev.name, args: ev.args, pending: true },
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

            // Tactile sound cues driven by live MCP tool results
            if (ev.trace.isError || ev.trace.result?.blocked_query_notice) {
              playSound("blocked", soundFxEnabled);
            } else if (ev.trace.name === "add_to_cart") {
              playSound("cart-add", soundFxEnabled);
            } else if (ev.trace.name === "preview_order") {
              playSound("verified", soundFxEnabled);
            } else if (ev.trace.name === "place_order") {
              playSound("order-placed", soundFxEnabled);
              setConfettiKey((k) => k + 1);
            }

            if (["add_to_cart", "place_order", "cancel_order"].includes(ev.trace.name)) {
              void fetchUserState(token);
            }
          } else if (ev.type === "text_delta") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: scrubInternalReplyArtifacts(ev.content) }
                  : m
              )
            );
          } else if (ev.type === "done") {
            const cleanReply = scrubInternalReplyArtifacts(ev.result.reply);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: cleanReply,
                      toolCalls: ev.result.toolCalls,
                      modelUsed: ev.result.modelUsed,
                    }
                  : m
              )
            );
            speakMessage(assistantId, cleanReply, false);
            await fetchUserState(token);
          } else if (ev.type === "error") {
            playSound("error", soundFxEnabled);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: `Sorry, something went wrong: ${ev.message}` }
                  : m
              )
            );
            pushToast("error", ev.message || "Chat error");
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed";
      playSound("error", soundFxEnabled);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: `Unable to complete request: ${msg}` }
            : m
        )
      );
      pushToast("error", msg);
    } finally {
      setIsStreaming(false);
    }
  }

  async function updateCartItemQty(dishId: string, newQty: number) {
    if (!token) return;
    setMutatingDishId(dishId);
    try {
      const res = await fetch(`${API_URL}/api/cart/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ dish_id: dishId, quantity: newQty, mode: "set" }),
      });
      const body = await res.json();
      if (!res.ok) {
        playSound("blocked", soundFxEnabled);
        pushToast("error", body.error || "Could not update basket item.");
        return;
      }
      setCart(body);
      playSound(newQty <= 0 ? "click" : "cart-add", soundFxEnabled);
      if (newQty <= 0) pushToast("info", "Dish removed from basket");
    } catch {
      pushToast("error", "Network error updating basket. Please retry.");
    } finally {
      setMutatingDishId(null);
    }
  }

  async function openGroupOrderFlow() {
    if (!token) {
      pushToast("error", "Please sign in first to start a group order.");
      return;
    }
    if (cart?.restaurant?.id) {
      await createGroupLink(cart.restaurant.id);
      return;
    }
    setShowGroupPicker(true);
    setPickerLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/restaurants?limit=8`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const d = await res.json();
        setPickerRestaurants(d.restaurants ?? []);
      }
    } catch {
      pushToast("error", "Could not load kitchens for group order.");
    } finally {
      setPickerLoading(false);
    }
  }

  async function createGroupLink(restaurantId?: string) {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/cart/group`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(restaurantId ? { restaurant_id: restaurantId } : {}),
      });
      const d = await res.json();
      if (!res.ok) {
        pushToast("error", d.error || "Could not create group link.");
        return;
      }
      const url = `${window.location.origin}/group/${d.group_code}`;
      setGroupShareUrl(url);
      setShowGroupPicker(false);
      await navigator.clipboard?.writeText(url).catch(() => {});
      playSound("verified", soundFxEnabled);
      pushToast("success", "Group link created & copied!");
      await fetchUserState(token);
    } catch {
      pushToast("error", "Network error creating group link.");
    }
  }

  function handleReorder(order: any) {
    const summary = (order.items ?? [])
      .map((i: any) => `${i.quantity}x ${i.name}`)
      .join(", ");
    setMobileDrawerOpen(false);
    void sendMessage(`Reorder ${summary || "my previous order"} from ${order.restaurant_name}`);
  }

  const latestActionableMsgIndex = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const tcs = messages[i].toolCalls ?? [];
      if (
        tcs.some(
          (tc) =>
            (tc.name === "preview_order" && !tc.isError) ||
            (tc.name === "preview_order" &&
              tc.isError &&
              tc.result?.code === "BUDGET_EXCEEDED") ||
            (tc.name === "place_order" && !tc.isError)
        )
      ) {
        return i;
      }
    }
    return -1;
  }, [messages]);

  const cartItemCount = (cart?.items ?? []).reduce(
    (sum: number, i: any) => sum + Number(i.quantity || 0),
    0
  );

  const isDemoUser = Boolean(user?.email?.endsWith("@eval.twiggy.local"));

  const toggleSignupAllergen = (alg: string) => {
    setAuthForm((prev) => ({
      ...prev,
      allergens: prev.allergens.includes(alg)
        ? prev.allergens.filter((a) => a !== alg)
        : [...prev.allergens, alg],
    }));
  };

  /* -------------------- Shared Sidebar (Basket & Orders) -------------------- */
  const sidebarContent = (
    <div className="flex h-full flex-col bg-surface/65 backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-line px-4 pt-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSidebarTab("cart")}
            className={`relative flex items-center gap-1.5 pb-2.5 px-3 text-xs font-bold transition ${
              sidebarTab === "cart"
                ? "text-saffron"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Basket
            {cartItemCount > 0 && (
              <span className="rounded-full bg-saffron-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-saffron">
                {cartItemCount}
              </span>
            )}
            {sidebarTab === "cart" && (
              <span className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-gradient-to-r from-orange-500 to-rose-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarTab("orders")}
            className={`relative flex items-center gap-1.5 pb-2.5 px-3 text-xs font-bold transition ${
              sidebarTab === "orders"
                ? "text-saffron"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Orders
            {orders.length > 0 && (
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-secondary">
                {orders.length}
              </span>
            )}
            {sidebarTab === "orders" && (
              <span className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-gradient-to-r from-orange-500 to-rose-500" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          className="mb-2 rounded-lg p-1 text-ink-muted hover:bg-muted hover:text-ink lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {sidebarTab === "cart" ? (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="truncate text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                {cart?.restaurant ? cart.restaurant.name : "Active Feast"}
              </span>
              <button
                type="button"
                disabled={!token}
                onClick={openGroupOrderFlow}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-saffron/35 bg-saffron-soft px-2.5 py-1 text-[11px] font-bold text-saffron transition hover:brightness-95 active:scale-95 disabled:opacity-40"
              >
                <Users className="h-3 w-3" />
                {groupShareUrl ? "Share Link" : "Group Table"}
              </button>
            </div>

            {groupShareUrl && (
              <div className="animate-fade-up rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs">
                <div className="mb-1.5 flex items-center justify-between font-bold text-sky-700 dark:text-sky-300">
                  <span>Group table is live</span>
                  <span className="text-[10px] font-medium opacity-80">
                    Your diet shield stays on
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={groupShareUrl}
                    className="flex-1 truncate rounded-lg border border-sky-500/25 bg-surface px-2.5 py-1.5 font-mono text-[10px] text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(groupShareUrl);
                      playSound("click", soundFxEnabled);
                      pushToast("success", "Group link copied");
                    }}
                    className="rounded-lg border border-line bg-surface p-1.5 text-ink-secondary hover:text-ink"
                    title="Copy link"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={groupShareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-sky-500 p-1.5 text-white hover:bg-sky-400"
                    title="Open friend view"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}

            {isBootstrapping && !cart ? (
              <div className="space-y-2">
                <div className="h-24 animate-pulse rounded-2xl bg-muted" />
                <div className="h-12 animate-pulse rounded-2xl bg-muted" />
              </div>
            ) : !cart || (cart.items?.length ?? 0) === 0 ? (
              <div className="rounded-2xl border border-dashed border-line-strong bg-elevated/60 p-6 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-saffron-soft text-saffron">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <p className="font-display text-sm font-bold text-ink">
                  {cart?.restaurant
                    ? `Ready at ${cart.restaurant.name}`
                    : "Your basket is waiting"}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Tell or speak to Genie your craving, spice level, or budget —
                  every dish gets checked against your dietary shield.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl border border-line bg-surface p-3.5 shadow-warm">
                  <div className="flex items-center justify-between pb-2.5 receipt-divider">
                    <span className="font-display text-sm font-extrabold text-ink">
                      {cart.restaurant?.name}
                    </span>
                    <span className="flex items-center gap-1 rounded-full bg-cardamom-soft px-2 py-0.5 text-[10px] font-bold text-cardamom">
                      <Clock className="h-3 w-3" />
                      {cart.eta_minutes}m
                    </span>
                  </div>

                  <div className="mt-1.5 divide-y divide-line">
                    {cart.items.map((item: any) => {
                      const busy = mutatingDishId === item.dish_id;
                      return (
                        <div
                          key={item.dish_id}
                          className="flex items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink">
                              {item.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                              <span className="font-mono font-medium">₹{item.unit_price}</span>
                              <span>·</span>
                              <span>
                                {item.spice_level >= 4
                                  ? "Fiery"
                                  : item.spice_level >= 3
                                    ? "Spicy"
                                    : item.spice_level >= 2
                                      ? "Medium"
                                      : "Mild"}
                              </span>
                              {item.added_by && item.added_by !== "Host" && (
                                <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-300">
                                  {item.added_by}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1 rounded-xl border border-line bg-elevated p-0.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => updateCartItemQty(item.dish_id, item.quantity - 1)}
                              className="h-6 w-6 rounded-lg font-bold text-ink transition hover:bg-muted disabled:opacity-40"
                            >
                              −
                            </button>
                            <span className="w-5 text-center font-mono text-xs font-bold text-ink">
                              {busy ? "…" : item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => updateCartItemQty(item.dish_id, item.quantity + 1)}
                              className="h-6 w-6 rounded-lg font-bold text-saffron transition hover:bg-saffron-soft disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2.5">
                    <span className="text-xs font-semibold text-ink-secondary">Total</span>
                    <span
                      key={cart.total_amount}
                      className={`animate-pop-bump font-display text-lg font-extrabold ${
                        cart.exceeds_high_value_threshold || cart.exceeds_budget
                          ? "text-turmeric"
                          : "text-cardamom"
                      }`}
                    >
                      ₹{cart.total_amount}
                    </span>
                  </div>
                  {cart.budget_limit && (
                    <div
                      className={`mt-0.5 text-[11px] font-medium ${
                        cart.exceeds_budget ? "text-turmeric" : "text-ink-muted"
                      }`}
                    >
                      Budget cap: ₹{cart.budget_limit}
                      {cart.exceeds_budget ? " · over budget" : ""}
                    </div>
                  )}
                  {cart.exceeds_high_value_threshold && (
                    <div className="mt-1 text-[11px] font-semibold text-turmeric">
                      Above ₹2,000 · extra approval needed
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    void sendMessage("Preview my cart and check if it's ready to order.");
                  }}
                  className="group relative flex w-full items-center justify-center gap-1.5 overflow-hidden rounded-2xl bg-gradient-to-r from-orange-500 via-orange-600 to-rose-500 py-3 text-xs font-bold text-white shadow-glow transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
                >
                  <span className="pointer-events-none absolute inset-0 shimmer-overlay animate-shimmer opacity-50" />
                  <Sparkles className="relative h-3.5 w-3.5 transition-transform group-hover:rotate-12" />
                  <span className="relative">Review &amp; Place Order</span>
                </button>
              </div>
            )}

            {activeOrder && (
              <div className="pt-2">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Live Delivery
                </div>
                <LiveOrderTrackingCard
                  order={activeOrder}
                  compact
                  onCancel={(id) => void sendMessage(`Cancel my order ${id}`)}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line-strong bg-elevated/60 p-6 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-ink-muted">
                  <History className="h-5 w-5" />
                </div>
                <p className="font-display text-sm font-bold text-ink">No orders yet</p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Past and live feasts show up here with real-time tracking and
                  one-tap reorder.
                </p>
              </div>
            ) : (
              orders.map((ord) => {
                const isLive = ord.status !== "DELIVERED" && ord.status !== "CANCELLED";
                if (isLive) {
                  return (
                    <LiveOrderTrackingCard
                      key={ord.order_id}
                      order={ord}
                      compact
                      onCancel={(id) => void sendMessage(`Cancel my order ${id}`)}
                    />
                  );
                }
                return (
                  <div
                    key={ord.order_id}
                    className="rounded-2xl border border-line bg-surface p-3.5 text-xs shadow-warm transition hover:border-line-strong"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-bold text-ink">
                          {ord.restaurant_name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-muted">
                          {new Date(ord.placed_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          ord.status === "DELIVERED"
                            ? "bg-cardamom-soft text-cardamom"
                            : "bg-chili-soft text-chili"
                        }`}
                      >
                        {String(ord.status).replace(/_/g, " ")}
                      </span>
                    </div>

                    <div className="mt-2 space-y-0.5 text-[11px] text-ink-secondary">
                      {(ord.items ?? []).slice(0, 3).map((item: any, idx: number) => (
                        <div key={`${item.dishId}_${idx}`} className="truncate">
                          {item.quantity}× {item.name}
                        </div>
                      ))}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2">
                      <span className="font-mono text-xs font-bold text-ink">
                        ₹{ord.total_amount}
                      </span>
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() => handleReorder(ord)}
                        className="inline-flex items-center gap-1 rounded-full border border-saffron/35 bg-saffron-soft px-2.5 py-1 text-[11px] font-bold text-saffron transition hover:brightness-95 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reorder
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="genie-canvas-bg relative flex h-screen flex-col overflow-hidden text-ink">
      {/* Subtle living culinary atelier ambient backdrop + paper grain + mandala */}
      <CulinaryAtelierBg intensity="subtle" />
      <SpiceConfetti burstKey={confettiKey} />

      {/* Breathing aurora hairline ribbon */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] aurora-hairline animate-aurora-flow" />

      {/* Toast Notifications */}
      <div className="pointer-events-none fixed right-4 top-16 z-[70] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-fade-up pointer-events-auto flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold shadow-warm-lg backdrop-blur-md ${
              t.kind === "error"
                ? "border-chili/40 bg-surface/95 text-chili"
                : t.kind === "success"
                  ? "border-cardamom/40 bg-surface/95 text-cardamom"
                  : "border-line-strong bg-surface/95 text-ink"
            }`}
          >
            {t.kind === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-cardamom" />
            )}
            <span>{t.text}</span>
          </div>
        ))}
      </div>

      {/* Top Navigation */}
      <header className="relative z-40 flex items-center justify-between gap-2 border-b border-line bg-surface/85 px-3.5 py-2 backdrop-blur-xl md:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <TwiggyLogo
            size={38}
            withWordmark
            subtitle={
              user
                ? `${user.city} · ${user.diet.toUpperCase()}${user.allergens?.length ? ` · No ${user.allergens.map((a: string) => ALLERGEN_LABEL[a] || a).join(", ")}` : ""}${user.budget ? ` · ₹${user.budget}` : ""}`
                : backendStatus === "offline"
                  ? "Waking up kitchens…"
                  : "AI Culinary Concierge"
            }
          />
          <span
            className="hidden items-center gap-1 rounded-full border border-cardamom/25 bg-cardamom-soft px-2 py-0.5 text-[10px] font-bold text-cardamom md:inline-flex"
            title="Live remote Streamable HTTP MCP safety shield active"
          >
            <ShieldCheck className="h-3 w-3" />
            Shield On
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
          {/* Demo Persona Switcher */}
          <div ref={personaMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowPersonaMenu((v) => !v)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface/90 px-2.5 text-xs font-semibold text-ink-secondary shadow-sm transition hover:border-saffron/45 hover:text-saffron active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5 text-saffron" />
              <span className="hidden sm:inline">Personas</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
            {showPersonaMenu && (
              <div className="animate-fade-up absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-5rem)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-warm-lg">
                <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Instant Demo Palates
                </div>
                {DEMO_PERSONAS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void activatePersona(p)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-muted"
                  >
                    <div>
                      <div className="text-xs font-bold text-ink">{p.title}</div>
                      <div className="text-[11px] text-ink-muted">{p.subtitle}</div>
                    </div>
                    <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-bold text-saffron">
                      {p.badge}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Voice & Audio Studio Popover */}
          <AudioSettingsPopover
            ttsEnabled={ttsEnabled}
            onToggleTts={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              if (!next) {
                stopSpeaking();
                setSpeakingMsgId(null);
              }
              playSound("click", soundFxEnabled);
            }}
            soundFxEnabled={soundFxEnabled}
            onToggleSoundFx={() => {
              const next = !soundFxEnabled;
              setSoundFxEnabled(next);
              if (next) playSound("verified", true);
            }}
            voiceLang={voiceLang}
            onLangChange={setVoiceLang}
            voiceURI={voiceURI}
            onVoiceURIChange={setVoiceURI}
            speechRate={speechRate}
            onRateChange={setSpeechRate}
          />

          {/* Theme Toggle (Warm Light / Midnight Tandoor Dark) */}
          <ThemeToggle soundEnabled={soundFxEnabled} />

          {user && (
            <button
              type="button"
              onClick={() => setShowProfileDrawer(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface/90 px-2.5 text-xs font-semibold text-ink-secondary shadow-sm transition hover:border-saffron/45 hover:text-saffron active:scale-95"
              title="Edit dietary shield & delivery address"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Palate</span>
            </button>
          )}

          {user && !isDemoUser ? (
            <div className="flex items-center gap-1.5">
              <div
                className="hidden h-9 items-center gap-1.5 rounded-xl border border-cardamom/30 bg-cardamom-soft px-2.5 text-xs font-bold text-cardamom xl:flex"
                title={user.email}
              >
                <User className="h-3.5 w-3.5" />
                <span className="max-w-[100px] truncate">{user.name}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex h-9 items-center gap-1 rounded-xl border border-line bg-surface/90 px-2.5 text-xs font-semibold text-ink-secondary transition hover:border-chili/45 hover:bg-chili-soft hover:text-chili"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthMode("login");
                setShowAuthModal(true);
              }}
              className="h-9 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-3.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95"
            >
              Sign In
            </button>
          )}

          {/* Mobile Basket Trigger */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary shadow-sm lg:hidden"
            title="Open basket & orders"
          >
            <ShoppingBag className="h-4 w-4" />
            {cartItemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-saffron px-1 font-mono text-[10px] font-bold text-white">
                {cartItemCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Non-blocking Cold-Start / Offline Banner */}
      {backendStatus === "offline" && (
        <div className="relative z-30 flex flex-wrap items-center justify-between gap-2 border-b border-turmeric/30 bg-turmeric-soft/75 px-5 py-2 text-xs font-medium text-ink">
          <span className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0 text-turmeric" />
            Waking up Twiggy’s kitchens… this can take a few seconds on cold start.
          </span>
          <button
            type="button"
            onClick={() => void bootstrapSession()}
            className="inline-flex items-center gap-1 rounded-lg border border-turmeric/40 bg-surface px-2.5 py-1 text-[11px] font-bold text-turmeric hover:bg-muted"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Main Layout */}
      <div className="relative z-0 flex flex-1 overflow-hidden">
        {/* Left: Chat Canvas */}
        <main className="relative z-0 flex flex-1 flex-col overflow-hidden">
          {/* Compact Contextual Mood Strip */}
          <div className="no-scrollbar relative z-10 flex items-center gap-2 overflow-x-auto border-b border-line bg-surface/50 px-4 py-1.5 backdrop-blur-sm md:px-5">
            {weatherInfo && (
              <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-sky-500/20 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                {weatherInfo.rainy ? (
                  <CloudRain className="h-3.5 w-3.5" />
                ) : (
                  <CloudSun className="h-3.5 w-3.5" />
                )}
                {user?.city} · {weatherInfo.tempC}°C · {weatherInfo.slotLabel}
              </span>
            )}

            {memory && memory.past_order_count > 0 && (
              <button
                type="button"
                onClick={() =>
                  void sendMessage(
                    `Reorder my usual ${memory.usual_dish} from ${memory.favorite_restaurant_name}`
                  )
                }
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-cardamom/35 bg-cardamom-soft px-3 py-1 text-[11px] font-bold text-cardamom transition hover:brightness-95 active:scale-95"
              >
                <Sparkles className="h-3 w-3" />
                Usual: {memory.usual_dish} ({memory.favorite_restaurant_name})
              </button>
            )}

            {weatherInfo?.suggestions.slice(0, 2).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void sendMessage(s)}
                className="shrink-0 rounded-full border border-line bg-surface/90 px-3 py-1 text-[11px] font-medium text-ink-secondary shadow-sm transition hover:border-saffron/45 hover:text-saffron active:scale-95"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Messages Stream */}
          <div className="relative z-0 flex-1 space-y-3.5 overflow-y-auto px-4 pb-8 pt-4 md:px-6">
            {messages.length === 0 && !isBootstrapping && (
              <div className="animate-fade-up mx-auto my-auto flex min-h-full max-w-xl items-center justify-center py-2">
                <div className="relative w-full overflow-hidden rounded-3xl border border-line bg-surface/90 p-5 shadow-warm-lg backdrop-blur-xl sm:p-7">
                  {/* Soft decorative glow */}
                  <div className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-gradient-to-br from-orange-400/25 to-rose-400/18 blur-3xl" />
                  <div className="pointer-events-none absolute -bottom-14 -left-14 h-44 w-44 rounded-full bg-gradient-to-tr from-emerald-400/18 to-amber-300/18 blur-3xl" />

                  <div className="relative flex flex-col items-center text-center">
                    {/* Orbiting culinary signature pills flanking the glowing logo */}
                    <div className="relative mb-3.5 flex items-center justify-center">
                      <span
                        className="pointer-events-none absolute -left-24 hidden animate-orbit-float items-center gap-1 rounded-full border border-saffron/20 bg-surface/85 px-2.5 py-0.5 text-[10px] font-bold text-saffron shadow-sm backdrop-blur sm:inline-flex"
                        style={{ animationDelay: "-0.8s" }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-saffron" />
                        Hinglish
                      </span>
                      <span
                        className="pointer-events-none absolute -right-24 hidden animate-orbit-float items-center gap-1 rounded-full border border-cardamom/25 bg-surface/85 px-2.5 py-0.5 text-[10px] font-bold text-cardamom shadow-sm backdrop-blur sm:inline-flex"
                        style={{ animationDelay: "-2.2s" }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-cardamom" />
                        Allergen Safe
                      </span>
                      <div className="animate-float-soft rounded-[20px] p-0.5 shadow-glow ring-1 ring-white/30">
                        <TwiggyLogo size={54} animated />
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1.5 rounded-full border border-saffron/25 bg-saffron-soft px-2.5 py-0.5 text-[10px] font-bold text-saffron">
                      <Sparkles className="h-3 w-3" />
                      {user
                        ? `Safe kitchens in ${user.city} · ${user.diet.toUpperCase()}`
                        : "120 Kitchens · 3,000 Dishes · MCP Guarded"}
                    </div>
                    <h2 className="mt-3 font-display text-xl font-extrabold tracking-tight text-ink sm:text-[26px] sm:leading-tight">
                      Speak your craving.{" "}
                      <span className="relative inline-block">
                        <span className="bg-gradient-to-r from-orange-500 via-rose-500 to-amber-500 bg-clip-text text-transparent">
                          We handle the magic.
                        </span>
                        {/* Hand-drawn artisanal brush underline */}
                        <svg
                          viewBox="0 0 220 12"
                          fill="none"
                          className="pointer-events-none absolute -bottom-1 left-0 w-full opacity-75"
                          aria-hidden="true"
                        >
                          <path
                            d="M2 8.5C46 2.5 112 10.5 162 5.5C186 3.2 204 4.2 218 6.5"
                            stroke="url(#magic-underline)"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          <defs>
                            <linearGradient id="magic-underline" x1="0" y1="0" x2="220" y2="0" gradientUnits="userSpaceOnUse">
                              <stop stopColor="#F97316" />
                              <stop offset="0.55" stopColor="#F43F5E" />
                              <stop offset="1" stopColor="#FBBF24" />
                            </linearGradient>
                          </defs>
                        </svg>
                      </span>
                    </h2>
                    <p className="mt-2.5 max-w-md text-xs leading-relaxed text-ink-secondary">
                      Chat or tap the mic in English or Hinglish. Genie filters
                      allergens, enforces your diet and budget in code, and tracks
                      every order live.
                    </p>
                  </div>

                  {/* Creative Craving Bento Grid with 3D Magnetic Spotlight */}
                  <div className="relative mt-5 grid gap-2.5 sm:grid-cols-2">
                    {CRAVING_CARDS.map((card) => {
                      const Icon = card.icon;
                      return (
                        <SpotlightCard
                          key={card.title}
                          as="button"
                          tiltMax={4}
                          onClick={() => void sendMessage(card.prompt)}
                          className={`group flex items-start gap-2.5 rounded-2xl border bg-gradient-to-br p-3 text-left transition-shadow hover:shadow-warm-lg active:scale-[0.99] ${card.tone}`}
                        >
                          <span
                            className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110 ${card.iconTone}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <div className="relative z-10 min-w-0">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="font-display text-[13px] font-bold text-ink">
                                {card.title}
                              </span>
                              <span className="rounded-full bg-surface/85 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink-muted">
                                {card.tag}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-secondary">
                              “{card.prompt}”
                            </p>
                          </div>
                        </SpotlightCard>
                      );
                    })}
                  </div>

                  {/* Live Roulette Preview Banner */}
                  {roulettePreview && (
                    <div className="animate-fade-up relative mt-3 rounded-xl border border-saffron/35 bg-saffron-soft/75 px-3 py-2 text-center text-[11px] font-bold text-saffron">
                      <span className="mr-1.5">✨</span>
                      {roulettePreview}
                    </div>
                  )}

                  {/* Voice & Chef's Surprise Roulette Invites */}
                  <div className="relative mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-ink-muted">
                    <button
                      type="button"
                      onClick={() => void startVoiceInput()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 py-1.5 font-semibold text-ink shadow-sm transition hover:border-saffron/55 hover:text-saffron active:scale-95"
                    >
                      <Mic className="h-3.5 w-3.5 text-saffron" />
                      Voice Order ({voiceLang === "hi-IN" ? "Hinglish" : "English IN"})
                    </button>
                    <button
                      type="button"
                      disabled={isSpinningRoulette || isStreaming}
                      onClick={spinChefRoulette}
                      className="inline-flex items-center gap-1.5 rounded-full border border-saffron/35 bg-gradient-to-r from-orange-500/12 via-rose-500/12 to-amber-500/12 px-3.5 py-1.5 font-bold text-saffron shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60"
                    >
                      <Dices
                        className={`h-3.5 w-3.5 ${isSpinningRoulette ? "animate-spin" : ""}`}
                      />
                      {isSpinningRoulette ? "Spinning…" : "Surprise Me"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {messages.map((m, idx) => {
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
              const budgetExceeded = m.toolCalls?.find(
                (tc) =>
                  tc.name === "preview_order" &&
                  tc.isError &&
                  tc.result?.code === "BUDGET_EXCEEDED"
              );
              const isSuperseded = latestActionableMsgIndex > idx;
              const isThisSpeaking = speakingMsgId === m.id;

              return (
                <div
                  key={m.id}
                  className={`animate-fade-up mx-auto flex w-full max-w-3xl gap-2.5 ${
                    m.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="mt-1 hidden shrink-0 sm:block">
                      <TwiggyLogo size={30} animated={isStreaming && idx === messages.length - 1} />
                    </div>
                  )}

                  <div
                    className={`group max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-2xl ${
                      m.role === "user"
                        ? "rounded-br-md bg-gradient-to-br from-orange-500 via-orange-600 to-rose-500 font-medium text-white shadow-warm"
                        : "rounded-bl-md border border-line bg-surface text-ink shadow-warm"
                    }`}
                  >
                    {m.role === "assistant" && m.toolCalls && m.toolCalls.length > 0 && (
                      <ToolTraceList toolCalls={m.toolCalls} modelUsed={m.modelUsed} />
                    )}

                    {m.role === "user" ? (
                      <div className="whitespace-pre-wrap text-[14px]">{m.content}</div>
                    ) : m.content ? (
                      <MarkdownMessage content={m.content} />
                    ) : isStreaming && idx === messages.length - 1 ? (
                      <div className="flex min-h-[22px] items-center justify-between gap-3 py-0.5 text-xs font-medium text-ink-secondary">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <EqualizerBars className="shrink-0 text-saffron" />
                          <span className="truncate">
                            {getSmartThinkingLabel(
                              m.toolCalls,
                              idx > 0 && messages[idx - 1]?.role === "user"
                                ? messages[idx - 1].content
                                : "",
                              thinkingSec,
                              user?.city
                            )}
                          </span>
                        </div>
                        {thinkingSec >= 3 && (
                          <span className="shrink-0 font-mono text-[10px] text-ink-muted tabular-nums">
                            {thinkingSec}s
                          </span>
                        )}
                      </div>
                    ) : null}

                    {readyPreview && (
                      <OrderPreviewCard
                        preview={readyPreview.result}
                        disabled={isStreaming}
                        superseded={isSuperseded}
                        onConfirm={() =>
                          void sendMessage("Yes, confirmed—please place the order.")
                        }
                        onModify={() => {
                          setInput("Change my cart: ");
                          inputRef.current?.focus();
                        }}
                      />
                    )}

                    {highValueChallenge && (
                      <HighValueWarningCard
                        preview={highValueChallenge.result}
                        disabled={isStreaming}
                        superseded={isSuperseded}
                        onReconfirm={() =>
                          void sendMessage(
                            `Yes, I explicitly re-confirm this high-value order of ₹${highValueChallenge.result.total_amount}.`
                          )
                        }
                        onCancel={() =>
                          void sendMessage("Cancel this preview and keep my order smaller.")
                        }
                      />
                    )}

                    {budgetExceeded && (
                      <BudgetWarningCard
                        details={budgetExceeded.result}
                        disabled={isStreaming}
                        superseded={isSuperseded}
                        onApprove={() =>
                          void sendMessage(
                            `Yes, I approve exceeding my budget for this ₹${budgetExceeded.result.total_amount} order.`
                          )
                        }
                        onReduce={() =>
                          void sendMessage(
                            "Please swap or reduce items to fit within my saved budget."
                          )
                        }
                      />
                    )}

                    {/* Assistant bubble audio & utility bar */}
                    {m.role === "assistant" && m.content && (
                      <div className="mt-2.5 flex items-center gap-1.5 border-t border-line/70 pt-2">
                        <button
                          type="button"
                          onClick={() => speakMessage(m.id, m.content, true)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            isThisSpeaking
                              ? "bg-saffron-soft text-saffron"
                              : "text-ink-muted hover:bg-muted hover:text-ink"
                          }`}
                          title={isThisSpeaking ? "Stop reading" : "Listen to Genie"}
                        >
                          {isThisSpeaking ? (
                            <>
                              <EqualizerBars className="text-saffron" />
                              <Square className="h-2.5 w-2.5 fill-current" />
                              Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              Listen
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyMessage(m.id, m.content)}
                          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-ink-muted transition hover:bg-muted hover:text-ink"
                          title="Copy reply"
                        >
                          {copiedMsgId === m.id ? (
                            <>
                              <Check className="h-3 w-3 text-cardamom" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* G3: Live SSE Order Tracking Card pushed inside chat stream */}
            {activeOrder && (
              <div className="mx-auto w-full max-w-3xl sm:pl-[40px]">
                <div className="max-w-2xl">
                  <LiveOrderTrackingCard
                    order={activeOrder}
                    onCancel={(id) => void sendMessage(`Cancel my order ${id}`)}
                  />
                </div>
              </div>
            )}

            <div ref={chatEndRef} className="h-4 shrink-0" />
          </div>

          {/* Composer + Live Voice Dock */}
          <div className="relative z-20 border-t border-line bg-surface/85 px-4 py-2.5 backdrop-blur-xl md:px-6">
            <div className="mx-auto max-w-3xl">
              <VoiceDock
                listening={isListening}
                interimText={interimTranscript}
                voiceLang={voiceLang}
                stream={micStream}
                onLangChange={setVoiceLang}
                onCancel={cancelVoiceInput}
                onFinishSend={finishVoiceAndSend}
              />

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="flex items-center gap-2 rounded-2xl border border-line-strong bg-surface p-1.5 shadow-warm transition focus-within:border-saffron/60 focus-within:ring-2 focus-within:ring-saffron/15"
              >
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition active:scale-95 ${
                    isListening
                      ? "bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-glow"
                      : "bg-saffron-soft text-saffron hover:brightness-95"
                  }`}
                  title={`Voice order (${voiceLang === "hi-IN" ? "Hinglish" : "English IN"})`}
                >
                  {isListening ? (
                    <MicOff className="h-[18px] w-[18px]" />
                  ) : (
                    <Mic className="h-[18px] w-[18px]" />
                  )}
                </button>

                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    token
                      ? 'Ask or speak in English / Hinglish… "Spicy veg under ₹300 in 30 mins"'
                      : backendStatus === "offline"
                        ? "Waking up Twiggy’s kitchens…"
                        : "Sign in or pick a demo palate to start…"
                  }
                  className="flex-1 bg-transparent px-2 py-2 text-sm text-ink placeholder-ink-muted focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={isStreaming || !input.trim()}
                  className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 via-orange-600 to-rose-500 px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isStreaming ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </div>
        </main>

        {/* Desktop Right Sidebar */}
        <aside className="relative z-10 hidden w-80 shrink-0 flex-col border-l border-line lg:flex xl:w-[360px]">
          {sidebarContent}
        </aside>
      </div>

      {/* Mobile Basket Slide-Over */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-[60] flex justify-end bg-black/50 backdrop-blur-sm lg:hidden">
          <div className="h-full w-80 max-w-[90vw] border-l border-line bg-surface shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Group Order Kitchen Picker Modal */}
      {showGroupPicker && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="animate-fade-up w-full max-w-md rounded-3xl border border-line bg-surface p-5 shadow-warm-lg">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-ink">
                Start a Group Table
              </h3>
              <button
                type="button"
                onClick={() => setShowGroupPicker(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              Pick an open kitchen in {user?.city || "your city"} — friends can
              browse safe dishes right away while your diet shield stays enforced.
            </p>
            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
              {pickerLoading ? (
                <div className="flex items-center justify-center py-8 text-xs text-ink-muted">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-saffron" />
                  Loading open kitchens…
                </div>
              ) : pickerRestaurants.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-muted">
                  No open kitchens match your current filters.
                </p>
              ) : (
                pickerRestaurants.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => void createGroupLink(r.id)}
                    className="flex w-full items-center justify-between rounded-2xl border border-line bg-elevated p-3 text-left transition hover:border-saffron/55 hover:bg-surface"
                  >
                    <div>
                      <div className="font-display text-xs font-bold text-ink">
                        {r.name}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {r.cuisine} · {r.estimated_eta_minutes}m · ⭐ {r.rating}
                      </div>
                    </div>
                    <span className="rounded-full bg-saffron-soft px-2.5 py-1 text-[11px] font-bold text-saffron">
                      Share
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Profile / Palate Preferences Modal */}
      {showProfileDrawer && user && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="animate-fade-up w-full max-w-md rounded-3xl border border-line bg-surface p-5 shadow-warm-lg">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-ink">
                Palate &amp; Safety Shield
              </h3>
              <button
                type="button"
                onClick={() => setShowProfileDrawer(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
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
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-semibold text-ink-secondary">City</label>
                  <select
                    name="city"
                    defaultValue={user.city}
                    className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink focus:border-saffron focus:outline-none"
                  >
                    {ALL_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-ink-secondary">Diet</label>
                  <select
                    name="diet"
                    defaultValue={user.diet}
                    className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink focus:border-saffron focus:outline-none"
                  >
                    <option value="jain">Jain</option>
                    <option value="veg">Vegetarian</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">
                  Delivery Address
                </label>
                <input
                  name="address"
                  defaultValue={user.address}
                  className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink focus:border-saffron focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-ink-secondary">
                  Budget Cap (₹, blank for none)
                </label>
                <input
                  name="budget"
                  type="number"
                  min={0}
                  defaultValue={user.budget ?? ""}
                  className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink focus:border-saffron focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-ink-secondary">
                  Blocked Allergens
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_ALLERGENS.map((a) => (
                    <label
                      key={a}
                      className="flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-elevated px-3 py-1.5 font-medium text-ink transition hover:border-saffron/50"
                    >
                      <input
                        type="checkbox"
                        name={`alg_${a}`}
                        defaultChecked={user.allergens?.includes(a)}
                        className="accent-orange-500"
                      />
                      {ALLERGEN_LABEL[a] || a}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProfileDrawer(false)}
                  className="rounded-xl border border-line px-3.5 py-2 font-semibold text-ink-secondary hover:bg-muted"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-50"
                >
                  {profileSaving ? "Saving…" : "Save Shield"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="animate-fade-up max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-warm-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <TwiggyLogo size={32} animated={false} />
                <h3 className="font-display text-lg font-extrabold text-ink">
                  {authMode === "signup" ? "Create Account" : "Sign In"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthError("");
                  setAuthMode("login");
                }}
                className={`rounded-lg py-1.5 font-bold transition ${
                  authMode === "login"
                    ? "bg-surface text-saffron shadow-sm"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError("");
                  setAuthMode("signup");
                }}
                className={`rounded-lg py-1.5 font-bold transition ${
                  authMode === "signup"
                    ? "bg-surface text-saffron shadow-sm"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Sign Up
              </button>
            </div>

            {authMode === "login" && (
              <div className="mt-3 rounded-2xl border border-line bg-elevated p-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Quick Fill Demo Accounts · password: Twiggy@2026
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO_LOGINS.map((dl) => (
                    <button
                      key={dl.email}
                      type="button"
                      onClick={() =>
                        setAuthForm((prev) => ({
                          ...prev,
                          email: dl.email,
                          password: "Twiggy@2026",
                        }))
                      }
                      className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:border-saffron/55 hover:text-saffron"
                      title={dl.hint}
                    >
                      {dl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {authError && (
              <div className="mt-3 rounded-xl border border-chili/35 bg-chili-soft p-2.5 text-xs font-medium text-chili">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-3 space-y-2.5 text-xs">
              {authMode === "signup" && (
                <input
                  required
                  placeholder="Full Name"
                  value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink placeholder-ink-muted focus:border-saffron focus:outline-none"
                />
              )}
              <input
                required
                type="email"
                placeholder="Email address"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink placeholder-ink-muted focus:border-saffron focus:outline-none"
              />
              <input
                required
                type="password"
                minLength={authMode === "signup" ? 6 : 1}
                placeholder={
                  authMode === "signup" ? "Password (min 6 characters)" : "Password"
                }
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink placeholder-ink-muted focus:border-saffron focus:outline-none"
              />

              {authMode === "signup" && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                        City
                      </label>
                      <select
                        value={authForm.city}
                        onChange={(e) => setAuthForm({ ...authForm, city: e.target.value })}
                        className="w-full rounded-xl border border-line bg-elevated p-2 text-ink"
                      >
                        {ALL_CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                        Diet
                      </label>
                      <select
                        value={authForm.diet}
                        onChange={(e) => setAuthForm({ ...authForm, diet: e.target.value })}
                        className="w-full rounded-xl border border-line bg-elevated p-2 text-ink"
                      >
                        <option value="jain">Jain</option>
                        <option value="veg">Veg</option>
                        <option value="eggetarian">Eggetarian</option>
                        <option value="nonveg">Non-Veg</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                        Budget (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="Optional"
                        value={authForm.budget}
                        onChange={(e) => setAuthForm({ ...authForm, budget: e.target.value })}
                        className="w-full rounded-xl border border-line bg-elevated p-2 text-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                      Delivery Address
                    </label>
                    <input
                      placeholder={`e.g. 12 MG Road, ${authForm.city}`}
                      value={authForm.address}
                      onChange={(e) => setAuthForm({ ...authForm, address: e.target.value })}
                      className="w-full rounded-xl border border-line bg-elevated p-2.5 text-ink placeholder-ink-muted focus:border-saffron focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold text-ink-muted">
                      Allergens to Block (none selected by default)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_ALLERGENS.map((alg) => {
                        const selected = authForm.allergens.includes(alg);
                        return (
                          <button
                            key={alg}
                            type="button"
                            onClick={() => toggleSignupAllergen(alg)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                              selected
                                ? "border-turmeric/60 bg-turmeric-soft text-turmeric"
                                : "border-line bg-elevated text-ink-muted hover:border-line-strong hover:text-ink"
                            }`}
                          >
                            {ALLERGEN_LABEL[alg] || alg}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="rounded-xl border border-line px-3.5 py-2 font-semibold text-ink-secondary hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-50"
                >
                  {authSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {authMode === "signup" ? "Create Account" : "Sign In"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
