"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudSun,
  Copy,
  ExternalLink,
  History,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  Volume2,
  VolumeX,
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
    profile: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
    samplePrompt:
      "Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian",
  },
  {
    id: "bom-jain",
    title: "Mumbai · Strict Jain",
    subtitle: "No allergens · Budget ₹600",
    profile: { diet: "jain", allergens: [], city: "Mumbai", budget: 600 },
    samplePrompt: "Get me a light Jain lunch under ₹350",
  },
  {
    id: "maa-shellfish",
    title: "Chennai · Non-Veg",
    subtitle: "Shellfish allergy · Budget ₹800",
    profile: { diet: "nonveg", allergens: ["shellfish"], city: "Chennai", budget: 800 },
    samplePrompt: "I want prawn curry",
  },
  {
    id: "pnq-hinglish",
    title: "Pune · Hinglish",
    subtitle: "No tree nuts · Budget ₹2,500",
    profile: { diet: "veg", allergens: ["tree_nut"], city: "Pune", budget: 2500 },
    samplePrompt: "350 ke andar kuch teekha South Indian mangwa do jaldi",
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

  // Auth & Profile modals
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authForm, setAuthForm] = useState(EMPTY_AUTH_FORM);
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  // Group order picker modal (when cart has no restaurant yet)
  const [showGroupPicker, setShowGroupPicker] = useState(false);
  const [pickerRestaurants, setPickerRestaurants] = useState<any[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [groupShareUrl, setGroupShareUrl] = useState<string>("");

  // Voice & weather chips
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [isListening, setIsListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [weatherInfo, setWeatherInfo] = useState<{
    tempC: number;
    rainy: boolean;
    slotLabel: string;
    suggestions: string[];
  } | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const personaMenuRef = useRef<HTMLDivElement>(null);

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

  // Close persona dropdown on outside click
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (
        personaMenuRef.current &&
        !personaMenuRef.current.contains(e.target as Node)
      ) {
        setShowPersonaMenu(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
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
          (ord: any) =>
            ord.status !== "DELIVERED" && ord.status !== "CANCELLED"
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
      try {
        const res = await fetch(`${API_URL}/api/eval/token`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(persona.profile),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          throw new Error("Could not initialize demo profile");
        }
        const data = await res.json();
        localStorage.setItem("twiggy_token", data.token);
        setToken(data.token);
        setBackendStatus("online");
        setMessages([
          {
            id: "welcome",
            role: "assistant",
            content: `Ready to order in **${persona.profile.city}** (${persona.profile.diet.toUpperCase()}${persona.profile.allergens.length ? ` · avoids ${persona.profile.allergens.join(", ")}` : ""}${persona.profile.budget ? ` · budget ₹${persona.profile.budget}` : ""}).\n\nTry asking: *“${persona.samplePrompt}”*`,
          },
        ]);
        setGroupShareUrl("");
        setOrders([]);
        setActiveOrder(null);
        setSidebarTab("cart");
        await fetchUserState(data.token);
        pushToast("info", `Switched to ${persona.title} demo`);
      } catch {
        setBackendStatus("offline");
        pushToast(
          "error",
          "Could not reach the Twiggy Commerce Engine. Retrying..."
        );
      } finally {
        setIsBootstrapping(false);
      }
    },
    [fetchUserState, pushToast]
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

  // Initial load
  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  // Automatic retry every 4s while backend is offline / cold-starting
  useEffect(() => {
    if (backendStatus !== "offline") return;
    const timer = setInterval(() => {
      void bootstrapSession();
    }, 4500);
    return () => clearInterval(timer);
  }, [backendStatus, bootstrapSession]);

  // Time-of-day + Open-Meteo weather suggestions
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
        "Order a filling lunch meal under ₹350 in 30 minutes",
        "Light lunch option with mild spice level",
      ];
    } else if (hour >= 16 && hour < 19) {
      slotLabel = "Evening Snacks";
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
  }, [token, activeOrder?.order_id, activeOrder?.status]);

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
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming, activeOrder?.status]);

  function handleLogout() {
    localStorage.removeItem("twiggy_token");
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
      const endpoint =
        authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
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
      pushToast(
        "success",
        authMode === "signup"
          ? `Welcome to Twiggy Genie, ${data.user.name}!`
          : `Signed in as ${data.user.name}`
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
      pushToast("success", "Dietary preferences & address updated");
    } catch {
      pushToast("error", "Network error while saving preferences");
    } finally {
      setProfileSaving(false);
    }
  }

  function speakText(text: string) {
    if (
      !ttsEnabled ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      return;
    }
    window.speechSynthesis.cancel();
    const clean = scrubInternalReplyArtifacts(text).replace(/[*#_`|]/g, "");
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
      pushToast("info", "Use Chrome or Edge for browser voice ordering.");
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
    if (!text) return;
    if (isStreaming) return;
    if (!token) {
      pushToast(
        "error",
        backendStatus === "offline"
          ? "Still connecting to Twiggy Commerce Engine. Please retry in a moment."
          : "Please sign in or select a demo persona to start ordering."
      );
      if (backendStatus === "online") setShowAuthModal(true);
      return;
    }

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
    };
    const assistantId = `a_${Date.now() + 1}`;
    const historyForApi = [
      ...messages.filter((m) => m.id !== "welcome"),
      userMsg,
    ];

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
                        tc.id === ev.trace.id
                          ? { ...ev.trace, pending: false }
                          : tc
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
            speakText(cleanReply);
            await fetchUserState(token);
          } else if (ev.type === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: `Sorry, something went wrong: ${ev.message}`,
                    }
                  : m
              )
            );
            pushToast("error", ev.message || "Chat error");
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed";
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
        body: JSON.stringify({
          dish_id: dishId,
          quantity: newQty,
          mode: "set",
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        pushToast("error", body.error || "Could not update cart item.");
        return;
      }
      setCart(body);
      if (newQty <= 0) {
        pushToast("info", "Item removed from cart");
      }
    } catch {
      pushToast("error", "Network error updating cart. Please retry.");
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
    // No restaurant yet -> let user pick one from their city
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
      pushToast("error", "Could not load restaurants for group order.");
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
        body: JSON.stringify(
          restaurantId ? { restaurant_id: restaurantId } : {}
        ),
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
      pushToast("success", "Group order link created & copied!");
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
    void sendMessage(
      `Reorder ${summary || "my previous order"} from ${order.restaurant_name}`
    );
  }

  // Determine the index of the latest interactive preview/warning card so older cards become superseded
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

  const isDemoUser = Boolean(
    user?.email?.endsWith("@eval.twiggy.local")
  );

  const toggleSignupAllergen = (alg: string) => {
    setAuthForm((prev) => ({
      ...prev,
      allergens: prev.allergens.includes(alg)
        ? prev.allergens.filter((a) => a !== alg)
        : [...prev.allergens, alg],
    }));
  };

  // Shared sidebar body for desktop and mobile slide-over
  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Sidebar Tabs */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 pt-3">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setSidebarTab("cart")}
            className={`flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-xs font-semibold transition ${
              sidebarTab === "cart"
                ? "border-orange-500 text-orange-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Your Cart
            {cartItemCount > 0 && (
              <span className="rounded-full bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-bold text-orange-300">
                {cartItemCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab("orders")}
            className={`flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-xs font-semibold transition ${
              sidebarTab === "orders"
                ? "border-orange-500 text-orange-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Orders
            {orders.length > 0 && (
              <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                {orders.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          className="mb-2 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {sidebarTab === "cart" ? (
          <div className="space-y-3">
            {/* Group Order CTA */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {cart?.restaurant ? cart.restaurant.name : "Active Order"}
              </span>
              <button
                type="button"
                disabled={!token}
                onClick={openGroupOrderFlow}
                className="inline-flex items-center gap-1 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1 text-[11px] font-medium text-orange-300 transition hover:bg-orange-500/20 disabled:opacity-40"
                title={
                  cart?.restaurant
                    ? "Share this cart link with friends"
                    : "Pick a restaurant to start a shared group order"
                }
              >
                <Users className="h-3 w-3" />
                {groupShareUrl ? "Share Link" : "Group Order"}
              </button>
            </div>

            {groupShareUrl && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-xs">
                <div className="mb-1 flex items-center justify-between font-semibold text-sky-300">
                  <span>Group cart live</span>
                  <span className="text-[10px] font-normal text-sky-200/70">
                    Protected by your diet rules
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={groupShareUrl}
                    className="flex-1 truncate rounded-md bg-slate-950 px-2 py-1 text-[11px] text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(groupShareUrl);
                      pushToast("success", "Group link copied");
                    }}
                    className="rounded-md bg-slate-800 p-1.5 hover:bg-slate-700"
                    title="Copy link"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={groupShareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md bg-sky-500 p-1.5 text-slate-950 hover:bg-sky-400"
                    title="Open friend view"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}

            {isBootstrapping && !cart ? (
              <div className="space-y-2">
                <div className="h-20 animate-pulse rounded-xl bg-slate-900" />
                <div className="h-12 animate-pulse rounded-xl bg-slate-900" />
              </div>
            ) : !cart || (cart.items?.length ?? 0) === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 p-6 text-center">
                <ShoppingBag className="mx-auto mb-2 h-7 w-7 text-slate-700" />
                <p className="text-xs font-medium text-slate-300">
                  {cart?.restaurant
                    ? `Ready at ${cart.restaurant.name}`
                    : "Your cart is empty"}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Ask Genie for a craving, budget, or delivery time — every dish
                  is screened against your diet and allergies.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-100">
                      {cart.restaurant?.name}
                    </span>
                    <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                      <Clock className="h-3 w-3" />
                      {cart.eta_minutes} min
                    </span>
                  </div>

                  <div className="mt-2.5 divide-y divide-slate-800/70">
                    {cart.items.map((item: any) => {
                      const busy = mutatingDishId === item.dish_id;
                      return (
                        <div
                          key={item.dish_id}
                          className="flex items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-200">
                              {item.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                              <span>₹{item.unit_price}</span>
                              <span>·</span>
                              <span>
                                {item.spice_level >= 4
                                  ? "Extra Spicy"
                                  : item.spice_level >= 3
                                    ? "Spicy"
                                    : item.spice_level >= 2
                                      ? "Medium"
                                      : "Mild"}
                              </span>
                              {item.added_by && item.added_by !== "Host" && (
                                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                                  {item.added_by}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                updateCartItemQty(
                                  item.dish_id,
                                  item.quantity - 1
                                )
                              }
                              className="h-6 w-6 rounded-md bg-slate-800 font-bold text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
                            >
                              −
                            </button>
                            <span className="w-5 text-center font-mono text-xs">
                              {busy ? "…" : item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                updateCartItemQty(
                                  item.dish_id,
                                  item.quantity + 1
                                )
                              }
                              className="h-6 w-6 rounded-md bg-slate-800 font-bold text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5 text-sm font-bold">
                    <span>Total</span>
                    <span
                      className={
                        cart.exceeds_high_value_threshold || cart.exceeds_budget
                          ? "text-amber-400"
                          : "text-emerald-400"
                      }
                    >
                      ₹{cart.total_amount}
                    </span>
                  </div>
                  {cart.budget_limit && (
                    <div
                      className={`mt-1 text-[11px] ${
                        cart.exceeds_budget ? "text-amber-300" : "text-slate-400"
                      }`}
                    >
                      Saved budget: ₹{cart.budget_limit}
                      {cart.exceeds_budget ? " · exceeds budget" : ""}
                    </div>
                  )}
                  {cart.exceeds_high_value_threshold && (
                    <div className="mt-1 text-[11px] text-amber-300">
                      Above ₹2,000 · extra verification required
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    void sendMessage(
                      "Preview my cart and check if it's ready to order."
                    );
                  }}
                  className="w-full rounded-xl bg-orange-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-orange-400 disabled:opacity-50"
                >
                  Review &amp; Place Order
                </button>
              </div>
            )}

            {/* Quick live order card preview on Cart tab when order is active */}
            {activeOrder && (
              <div className="pt-2">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Live Delivery
                </div>
                <LiveOrderTrackingCard
                  order={activeOrder}
                  compact
                  onCancel={(id) =>
                    void sendMessage(`Cancel my order ${id}`)
                  }
                />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 p-6 text-center">
                <History className="mx-auto mb-2 h-7 w-7 text-slate-700" />
                <p className="text-xs font-medium text-slate-300">
                  No orders yet
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Completed and active orders will appear here with live status
                  and one-tap reorder.
                </p>
              </div>
            ) : (
              orders.map((ord) => {
                const isLive =
                  ord.status !== "DELIVERED" && ord.status !== "CANCELLED";
                if (isLive) {
                  return (
                    <LiveOrderTrackingCard
                      key={ord.order_id}
                      order={ord}
                      compact
                      onCancel={(id) =>
                        void sendMessage(`Cancel my order ${id}`)
                      }
                    />
                  );
                }
                return (
                  <div
                    key={ord.order_id}
                    className="rounded-2xl border border-slate-800 bg-slate-950/85 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-100">
                          {ord.restaurant_name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {new Date(ord.placed_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          ord.status === "DELIVERED"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-red-500/15 text-red-300"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>

                    <div className="mt-2 space-y-0.5 text-[11px] text-slate-300">
                      {(ord.items ?? []).slice(0, 3).map((item: any, idx: number) => (
                        <div key={`${item.dishId}_${idx}`} className="truncate">
                          {item.quantity}× {item.name}
                        </div>
                      ))}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2">
                      <span className="font-bold text-slate-100">
                        ₹{ord.total_amount}
                      </span>
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() => handleReorder(ord)}
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-500/10 px-2.5 py-1 text-[11px] font-semibold text-orange-300 transition hover:bg-orange-500/20 disabled:opacity-50"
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
    <div className="flex h-screen flex-col overflow-hidden bg-[#080c14] text-slate-100">
      {/* Toast Notifications */}
      <div className="pointer-events-none fixed right-4 top-16 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur ${
              t.kind === "error"
                ? "border-red-500/40 bg-red-950/90 text-red-200"
                : t.kind === "success"
                  ? "border-emerald-500/40 bg-emerald-950/90 text-emerald-200"
                  : "border-slate-700 bg-slate-900/95 text-slate-200"
            }`}
          >
            {t.kind === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span>{t.text}</span>
          </div>
        ))}
      </div>

      {/* Top Navigation */}
      <header className="flex items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/75 px-4 py-2.5 backdrop-blur md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 to-orange-600 text-sm font-black text-slate-950 shadow-lg shadow-orange-500/20">
            TG
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold tracking-tight md:text-base">
                Twiggy Genie
              </h1>
              <span
                className="hidden items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 sm:inline-flex"
                title="Powered by Twiggy's live remote Streamable HTTP MCP server"
              >
                <ShieldCheck className="h-3 w-3" />
                Safety Shield On
              </span>
            </div>
            {user ? (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                <span className="font-medium text-slate-200">{user.city}</span>
                <span>·</span>
                <span className="rounded bg-orange-500/15 px-1.5 py-0.2 text-[10px] font-semibold uppercase text-orange-300">
                  {user.diet}
                </span>
                {user.allergens?.length > 0 && (
                  <span className="hidden text-amber-300/90 sm:inline">
                    · No {user.allergens.map((a: string) => ALLERGEN_LABEL[a] || a).join(", ")}
                  </span>
                )}
                {user.budget && (
                  <span className="hidden md:inline">· ₹{user.budget} budget</span>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                {backendStatus === "offline"
                  ? "Waking up commerce engine..."
                  : "Sign in or pick a demo persona"}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
          {/* Sleek Judge / Demo Persona Switcher Dropdown */}
          <div ref={personaMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowPersonaMenu((v) => !v)}
              className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
            >
              <Sparkles className="h-3.5 w-3.5 text-orange-400" />
              <span className="hidden sm:inline">Demo Personas</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
            {showPersonaMenu && (
              <div className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-slate-700/80 bg-slate-900 p-2 shadow-2xl">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Instant Judge / Demo Profiles
                </div>
                {DEMO_PERSONAS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void activatePersona(p)}
                    className="flex w-full flex-col rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-800"
                  >
                    <span className="text-xs font-semibold text-slate-100">
                      {p.title}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {p.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Voice Language & TTS */}
          <select
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value as "en-IN" | "hi-IN")}
            className="hidden rounded-lg border border-slate-700/80 bg-slate-800/80 px-2 py-1.5 text-xs text-slate-200 md:block"
            title="Voice language"
          >
            <option value="en-IN">EN (IN)</option>
            <option value="hi-IN">Hinglish</option>
          </select>

          <button
            type="button"
            onClick={() => setTtsEnabled((v) => !v)}
            className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-xs sm:flex ${
              ttsEnabled
                ? "border-orange-500/50 bg-orange-500/15 text-orange-300"
                : "border-slate-700/80 bg-slate-800/80 text-slate-300 hover:bg-slate-700"
            }`}
            title="Read replies aloud"
          >
            {ttsEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>

          {user && (
            <button
              type="button"
              onClick={() => setShowProfileDrawer(true)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              title="Edit preferences & delivery address"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Preferences</span>
            </button>
          )}

          {/* User badge / Auth button */}
          {user && !isDemoUser ? (
            <div className="flex items-center gap-1.5">
              <div
                className="hidden items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-200 xl:flex"
                title={user.email}
              >
                <User className="h-3.5 w-3.5" />
                <span className="max-w-[110px] truncate font-medium">
                  {user.name}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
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
              className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-orange-400"
            >
              Sign In
            </button>
          )}

          {/* Mobile Cart Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 lg:hidden"
            title="Open cart & orders"
          >
            <ShoppingBag className="h-4 w-4" />
            {cartItemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-slate-950">
                {cartItemCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Non-blocking Cold-Start / Offline Banner */}
      {backendStatus === "offline" && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-950/60 px-5 py-2 text-xs text-amber-200">
          <span className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
            Connecting to Twiggy Commerce Engine… this can take a few seconds on
            cold start.
          </span>
          <button
            type="button"
            onClick={() => void bootstrapSession()}
            className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
          >
            <RefreshCw className="h-3 w-3" />
            Retry now
          </button>
        </div>
      )}

      {/* Main Layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Chat Canvas */}
        <main className="flex flex-1 flex-col overflow-hidden">
          {/* Compact Contextual Chips (Weather + G2 Preference Memory + Time Slot) */}
          <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-800/60 bg-[#0a0f1a] px-4 py-2 md:px-5">
            {weatherInfo && (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-300">
                <CloudSun className="h-3.5 w-3.5" />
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
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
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
                className="shrink-0 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-[11px] text-slate-300 transition hover:border-orange-500/40 hover:text-orange-200"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 md:px-6">
            {messages.length === 0 && !isBootstrapping && (
              <div className="mx-auto mt-10 max-w-lg rounded-3xl border border-slate-800/80 bg-slate-900/50 p-6 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-100">
                  What are you craving today?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Tell Genie in English or Hinglish. Every search and cart check
                  is enforced against your dietary rules, allergens, budget, and
                  kitchen hours.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {(weatherInfo?.suggestions ?? [
                    "Spicy veg lunch under ₹300 in 30 min",
                    "Light comforting dinner",
                    "300 ke andar kuch chatpata mangwa do",
                  ]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendMessage(s)}
                      className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs text-slate-200 transition hover:border-orange-500/60 hover:text-orange-200"
                    >
                      {s}
                    </button>
                  ))}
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
              const isSuperseded =
                latestActionableMsgIndex > idx;

              return (
                <div
                  key={m.id}
                  className={`mx-auto flex w-full max-w-3xl flex-col ${
                    m.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-2xl ${
                      m.role === "user"
                        ? "bg-orange-500 font-medium text-slate-950 shadow-md shadow-orange-500/15"
                        : "border border-slate-800/90 bg-slate-900/90 text-slate-100"
                    }`}
                  >
                    {m.role === "assistant" &&
                      m.toolCalls &&
                      m.toolCalls.length > 0 && (
                        <ToolTraceList
                          toolCalls={m.toolCalls}
                          modelUsed={m.modelUsed}
                        />
                      )}

                    {m.role === "user" ? (
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    ) : m.content ? (
                      <MarkdownMessage content={m.content} />
                    ) : isStreaming && idx === messages.length - 1 ? (
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-400" />
                        Checking menus &amp; preparing your order…
                      </div>
                    ) : null}

                    {readyPreview && (
                      <OrderPreviewCard
                        preview={readyPreview.result}
                        disabled={isStreaming}
                        superseded={isSuperseded}
                        onConfirm={() =>
                          void sendMessage(
                            "Yes, confirmed—please place the order."
                          )
                        }
                        onModify={() =>
                          setInput("Change my cart: ")
                        }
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
                          void sendMessage(
                            "Cancel this preview and keep my order smaller."
                          )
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
                  </div>
                </div>
              );
            })}

            {/* G3: Live SSE Order Tracking Card pushed inside chat stream */}
            {activeOrder && (
              <div className="mx-auto w-full max-w-3xl">
                <div className="max-w-2xl">
                  <LiveOrderTrackingCard
                    order={activeOrder}
                    onCancel={(id) =>
                      void sendMessage(`Cancel my order ${id}`)
                    }
                  />
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-slate-800/90 bg-slate-900/75 px-4 py-3 backdrop-blur md:px-6"
          >
            <div className="mx-auto flex max-w-3xl items-center gap-2">
              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                  isListening
                    ? "animate-pulse border-red-500 bg-red-500/20 text-red-400"
                    : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
                title="Voice order (English / Hinglish)"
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
                placeholder={
                  token
                    ? 'Ask Genie in English or Hinglish… e.g. "Spicy veg under ₹300 in 30 mins"'
                    : backendStatus === "offline"
                      ? "Connecting to Twiggy Commerce Engine…"
                      : "Sign in or pick a demo persona to start ordering…"
                }
                className="flex-1 rounded-xl border border-slate-700/90 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-orange-500 focus:outline-none"
              />

              <button
                type="submit"
                disabled={isStreaming || !input.trim()}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-orange-500 px-4 text-sm font-bold text-slate-950 transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </main>

        {/* Desktop Right Sidebar */}
        <aside className="hidden w-80 shrink-0 flex-col border-l border-slate-800/90 bg-slate-900/50 lg:flex xl:w-96">
          {sidebarContent}
        </aside>
      </div>

      {/* Mobile Cart/Orders Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm lg:hidden">
          <div className="h-full w-80 max-w-[90vw] border-l border-slate-800 bg-slate-950 shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Group Order Restaurant Picker Modal (when cart is empty) */}
      {showGroupPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Start a Group Order</h3>
              <button
                type="button"
                onClick={() => setShowGroupPicker(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Pick an open kitchen in {user?.city || "your city"} so friends can
              immediately browse safe dishes and add items.
            </p>
            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
              {pickerLoading ? (
                <div className="flex items-center justify-center py-8 text-xs text-slate-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-orange-400" />
                  Loading open restaurants…
                </div>
              ) : pickerRestaurants.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No open restaurants match your current filters.
                </p>
              ) : (
                pickerRestaurants.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => void createGroupLink(r.id)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-3 text-left transition hover:border-orange-500/60"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-100">
                        {r.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {r.cuisine} · {r.estimated_eta_minutes} min · ⭐{" "}
                        {r.rating}
                      </div>
                    </div>
                    <span className="rounded-lg bg-orange-500/15 px-2.5 py-1 text-[11px] font-semibold text-orange-300">
                      Share
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Profile & Preferences Modal */}
      {showProfileDrawer && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Profile &amp; Preferences</h3>
              <button
                type="button"
                onClick={() => setShowProfileDrawer(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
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
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-slate-400">City</label>
                  <select
                    name="city"
                    defaultValue={user.city}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                  >
                    {ALL_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">
                    Dietary Preference
                  </label>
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
                <label className="mb-1 block text-slate-400">
                  Delivery Address
                </label>
                <input
                  name="address"
                  defaultValue={user.address}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                />
              </div>

              <div>
                <label className="mb-1 block text-slate-400">
                  Order Budget Cap (₹, blank for none)
                </label>
                <input
                  name="budget"
                  type="number"
                  min={0}
                  defaultValue={user.budget ?? ""}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-slate-400">
                  Blocked Allergens
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_ALLERGENS.map((a) => (
                    <label
                      key={a}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200 hover:border-orange-500/50"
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
                  className="rounded-lg border border-slate-700 px-3 py-1.5 hover:bg-slate-800"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="rounded-lg bg-orange-500 px-4 py-1.5 font-bold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
                >
                  {profileSaving ? "Saving…" : "Save Preferences"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auth Modal (Login + Complete Signup with Address & Allergen Multi-Select) */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {authMode === "signup"
                  ? "Create Twiggy Account"
                  : "Sign In to Twiggy Genie"}
              </h3>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthError("");
                  setAuthMode("login");
                }}
                className={`rounded-lg py-1.5 font-semibold transition ${
                  authMode === "login"
                    ? "bg-orange-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-200"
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
                className={`rounded-lg py-1.5 font-semibold transition ${
                  authMode === "signup"
                    ? "bg-orange-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Sign Up
              </button>
            </div>

            {authMode === "login" && (
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Quick Fill Demo Accounts (password: Twiggy@2026)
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
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-orange-500/60 hover:text-orange-300"
                      title={dl.hint}
                    >
                      {dl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {authError && (
              <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/15 p-2.5 text-xs text-red-200">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-3 space-y-2.5 text-xs">
              {authMode === "signup" && (
                <input
                  required
                  placeholder="Full Name"
                  value={authForm.name}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, name: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5"
                />
              )}
              <input
                required
                type="email"
                placeholder="Email address"
                value={authForm.email}
                onChange={(e) =>
                  setAuthForm({ ...authForm, email: e.target.value })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5"
              />
              <input
                required
                type="password"
                minLength={authMode === "signup" ? 6 : 1}
                placeholder={
                  authMode === "signup"
                    ? "Password (min 6 characters)"
                    : "Password"
                }
                value={authForm.password}
                onChange={(e) =>
                  setAuthForm({ ...authForm, password: e.target.value })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5"
              />

              {authMode === "signup" && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        City
                      </label>
                      <select
                        value={authForm.city}
                        onChange={(e) =>
                          setAuthForm({ ...authForm, city: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                      >
                        {ALL_CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Diet
                      </label>
                      <select
                        value={authForm.diet}
                        onChange={(e) =>
                          setAuthForm({ ...authForm, diet: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                      >
                        <option value="jain">Jain</option>
                        <option value="veg">Veg</option>
                        <option value="eggetarian">Eggetarian</option>
                        <option value="nonveg">Non-Veg</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Budget (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="Optional"
                        value={authForm.budget}
                        onChange={(e) =>
                          setAuthForm({ ...authForm, budget: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Delivery Address
                    </label>
                    <input
                      placeholder={`e.g. 12 MG Road, ${authForm.city}`}
                      value={authForm.address}
                      onChange={(e) =>
                        setAuthForm({ ...authForm, address: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] text-slate-400">
                      Allergens to Block (optional — none selected by default)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_ALLERGENS.map((alg) => {
                        const selected = authForm.allergens.includes(alg);
                        return (
                          <button
                            key={alg}
                            type="button"
                            onClick={() => toggleSignupAllergen(alg)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                              selected
                                ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                                : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500 hover:text-slate-200"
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
                  className="rounded-lg border border-slate-700 px-3 py-2 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 font-bold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
                >
                  {authSubmitting && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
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
