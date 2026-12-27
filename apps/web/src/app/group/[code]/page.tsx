"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Flame,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { TwiggyLogo } from "@/components/TwiggyLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CulinaryAtelierBg } from "@/components/CulinaryAtelierBg";
import { SpiceConfetti } from "@/components/SpiceConfetti";
import { SpotlightCard } from "@/components/SpotlightCard";
import { playSound } from "@/lib/sound";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(
  /\/$/,
  ""
);

const ALLERGEN_LABEL: Record<string, string> = {
  peanut: "Peanut",
  tree_nut: "Tree Nut",
  shellfish: "Shellfish",
  dairy: "Dairy",
  gluten: "Gluten",
  soy: "Soy",
  egg: "Egg",
};

const AVATAR_GRADIENTS = [
  "from-orange-500 to-rose-500",
  "from-emerald-500 to-teal-500",
  "from-amber-500 to-orange-500",
  "from-sky-500 to-indigo-500",
  "from-fuchsia-500 to-rose-500",
  "from-violet-500 to-purple-500",
];

function getDinerGradient(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface Toast {
  id: string;
  kind: "success" | "error";
  text: string;
}

export default function GroupOrderPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code;

  const [data, setData] = useState<any>(null);
  const [friendName, setFriendName] = useState("Friend");
  const [fatalError, setFatalError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [lastSynced, setLastSynced] = useState<string>("");
  const [confettiKey, setConfettiKey] = useState(0);
  const [soundFxEnabled, setSoundFxEnabled] = useState(true);
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    try {
      const s = localStorage.getItem("twiggy_audio_prefs");
      if (s) {
        const parsed = JSON.parse(s);
        if (typeof parsed.soundFxEnabled === "boolean") {
          setSoundFxEnabled(parsed.soundFxEnabled);
        }
      }
    } catch {}
  }, []);

  const pushToast = useCallback((kind: Toast["kind"], text: string) => {
    const id = `gt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const loadGroup = useCallback(async () => {
    if (!code) return;
    try {
      const res = await fetch(`${API_URL}/api/group/${code}`);
      if (!res.ok) {
        setFatalError("Group table link not found or already completed.");
        return;
      }
      setData(await res.json());
      hasLoadedRef.current = true;
      setFatalError("");
      setLastSynced(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      if (!hasLoadedRef.current) {
        setFatalError("Unable to reach the Twiggy Commerce Engine.");
      }
    }
  }, [code]);

  useEffect(() => {
    void loadGroup();
    const timer = setInterval(() => {
      void loadGroup();
    }, 3000);
    return () => clearInterval(timer);
  }, [loadGroup]);

  async function addDish(dish: any) {
    setBusyId(dish.id);
    try {
      const res = await fetch(`${API_URL}/api/group/${code}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dish_id: dish.id,
          quantity: 1,
          mode: "add",
          friend_name: friendName.trim() || "Friend",
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        playSound("blocked", soundFxEnabled);
        pushToast("error", body.error || "Blocked by host's dietary shield.");
      } else {
        playSound("cart-add", soundFxEnabled);
        setConfettiKey((k) => k + 1);
        pushToast("success", `Tossed ${dish.name} onto the table!`);
        await loadGroup();
      }
    } catch {
      pushToast("error", "Network error while adding dish.");
    } finally {
      setBusyId(null);
    }
  }

  async function updateSharedItem(dishId: string, name: string, quantity: number) {
    setBusyId(dishId);
    try {
      const res = await fetch(`${API_URL}/api/group/${code}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dish_id: dishId,
          quantity,
          mode: "set",
          friend_name: friendName.trim() || "Friend",
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        playSound("blocked", soundFxEnabled);
        pushToast("error", body.error || "Could not update item.");
      } else {
        playSound("click", soundFxEnabled);
        pushToast("success", quantity <= 0 ? `Removed ${name}` : `Updated ${name} × ${quantity}`);
        await loadGroup();
      }
    } catch {
      pushToast("error", "Network error updating shared table.");
    } finally {
      setBusyId(null);
    }
  }

  if (fatalError && !data) {
    return (
      <div className="genie-canvas-bg flex min-h-screen flex-col items-center justify-center p-6 text-center text-ink">
        <TwiggyLogo size={52} className="mb-4" />
        <AlertCircle className="mb-2 h-7 w-7 text-chili" />
        <p className="font-display text-base font-bold">{fatalError}</p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => void loadGroup()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try Again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink-secondary hover:bg-muted"
          >
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="genie-canvas-bg flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-sm text-ink-muted">
        <TwiggyLogo size={48} animated />
        <div className="flex items-center gap-2 font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-saffron" />
          Setting the shared table…
        </div>
      </div>
    );
  }

  const hasRestaurant = Boolean(data.cart?.restaurant?.id);
  const items: any[] = data.cart?.items ?? [];
  const totalQty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);
  const totalAmount = Number(data.cart?.total_amount || 0);

  // Build "Around the Table" diners & live split-bill breakdown
  const diners = (() => {
    const map = new Map<string, { name: string; count: number; subtotal: number }>();
    const hostLabel = data.host_name || "Host";
    map.set(hostLabel.toLowerCase(), { name: hostLabel, count: 0, subtotal: 0 });
    for (const item of items) {
      const rawName = String(item.added_by || hostLabel).trim() || hostLabel;
      const key = rawName.toLowerCase();
      const prev = map.get(key) ?? { name: rawName, count: 0, subtotal: 0 };
      prev.count += Number(item.quantity || 1);
      prev.subtotal += Number(item.line_total || 0);
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.subtotal - a.subtotal);
  })();

  const meKey = (friendName.trim() || "Friend").toLowerCase();

  return (
    <div className="genie-canvas-bg relative min-h-screen overflow-x-clip px-4 py-5 text-ink md:px-6">
      {/* Living ambient spice canvas + mandala watermarks + paper grain */}
      <CulinaryAtelierBg />
      <SpiceConfetti burstKey={confettiKey} originX={0.5} originY={0.48} />

      {/* Breathing aurora hairline across top of viewport */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] aurora-hairline animate-aurora-flow" />

      {/* Toasts */}
      <div className="pointer-events-none fixed right-4 top-4 z-[70] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-fade-up flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold shadow-warm-lg backdrop-blur ${
              t.kind === "error"
                ? "border-chili/40 bg-surface/95 text-chili"
                : "border-cardamom/40 bg-surface/95 text-cardamom"
            }`}
          >
            {t.kind === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{t.text}</span>
          </div>
        ))}
      </div>

      <div className="relative z-10 mx-auto max-w-3xl space-y-5">
        {/* Mini Brand Header */}
        <div className="relative z-30 flex items-center justify-between">
          <Link href="/" className="transition hover:opacity-90">
            <TwiggyLogo size={38} withWordmark subtitle="Shared Chef's Table" />
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-saffron/25 bg-surface/80 px-3 py-1 text-[11px] font-bold text-saffron backdrop-blur sm:inline-flex">
              <Sparkles className="h-3 w-3" />
              {diners.length} {diners.length === 1 ? "seat" : "seats"} active
            </span>
            <ThemeToggle />
          </div>
        </div>

        <div className="relative z-0 overflow-hidden rounded-3xl border border-line bg-surface/90 p-5 shadow-warm-lg backdrop-blur-xl sm:p-6">
          {/* Soft top-corner glow wash */}
          <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-gradient-to-br from-orange-400/20 to-rose-400/15 blur-3xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-saffron/25 bg-saffron-soft px-2.5 py-0.5 text-xs font-bold text-saffron">
                  <Users className="h-3.5 w-3.5" />
                  Table · {code}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cardamom/25 bg-cardamom-soft px-2.5 py-0.5 text-[10px] font-bold text-cardamom">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cardamom" />
                  Live {lastSynced ? `· ${lastSynced}` : ""}
                </span>
              </div>
              <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
                {data.host_name}&apos;s Feast{" "}
                <span className="bg-gradient-to-r from-orange-500 via-rose-500 to-amber-500 bg-clip-text text-transparent">
                  {hasRestaurant ? `at ${data.cart.restaurant.name}` : `(${data.host_city})`}
                </span>
              </h1>
              <div className="mt-2.5 inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-cardamom/25 bg-cardamom-soft/75 px-3 py-2 text-xs font-medium text-cardamom">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  Guarded by {data.host_name}&apos;s dietary shield:{" "}
                  <strong className="uppercase">{data.host_diet}</strong>
                  {data.host_allergens?.length
                    ? ` · Blocks ${data.host_allergens
                        .map((a: string) => ALLERGEN_LABEL[a] || a.replace(/_/g, " "))
                        .join(", ")}`
                    : " · No allergen blocks"}
                </span>
              </div>
            </div>

            <div className="w-full sm:w-48">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Your Seat Name
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-line-strong bg-elevated/90 p-1 pr-2.5 transition focus-within:border-saffron focus-within:ring-2 focus-within:ring-saffron/15">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-[11px] font-extrabold text-white shadow-sm ${getDinerGradient(
                    friendName || "Friend"
                  )}`}
                >
                  {getInitials(friendName || "Friend")}
                </span>
                <input
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full bg-transparent text-sm font-semibold text-ink focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Around the Table — Live Seating & Split-Bill Strip */}
          <div className="relative mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-muted/45 p-3">
            <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              <UtensilsCrossed className="h-3 w-3 text-saffron" />
              Around the table
            </span>
            {diners.map((d) => {
              const isMe = d.name.toLowerCase() === meKey;
              return (
                <div
                  key={d.name.toLowerCase()}
                  className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-2.5 text-[11px] transition ${
                    isMe
                      ? "border-saffron/45 bg-surface shadow-warm"
                      : "border-line bg-surface/80"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br text-[9px] font-extrabold text-white ${getDinerGradient(
                      d.name
                    )}`}
                  >
                    {getInitials(d.name)}
                  </span>
                  <span className="font-bold text-ink">
                    {d.name}
                    {isMe ? " (you)" : ""}
                  </span>
                  {d.subtotal > 0 ? (
                    <span className="font-mono text-[10px] font-bold text-cardamom">
                      ₹{d.subtotal}
                    </span>
                  ) : (
                    <span className="text-[10px] text-ink-muted">browsing…</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Artisanal Perforated Feast Ticket — Shared Basket */}
          <div className="ticket-notches mt-5 rounded-2xl border border-line bg-elevated/90 p-4 shadow-warm">
            <div className="flex items-center justify-between pb-3 receipt-divider">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Shared Feast Ticket
                </span>
                <span className="rounded-full bg-saffron-soft px-2 py-0.5 font-mono text-[10px] font-bold text-saffron">
                  {totalQty} {totalQty === 1 ? "dish" : "dishes"}
                </span>
              </div>
              <span
                key={totalAmount}
                className="animate-pop-bump font-display text-xl font-extrabold text-cardamom"
              >
                ₹{totalAmount}
              </span>
            </div>
            {items.length === 0 ? (
              <p className="mt-3 text-xs text-ink-muted">
                The tablecloth is set — pick a safe dish below to toss the first plate onto the table.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-line">
                {items.map((item: any) => {
                  const dinerName = String(item.added_by || data.host_name || "Host");
                  const canEdit =
                    item.added_by &&
                    item.added_by.toLowerCase() === meKey;
                  const busy = busyId === item.dish_id;
                  return (
                    <div
                      key={item.dish_id}
                      className="animate-fade-up flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[9px] font-extrabold text-white shadow-sm ${getDinerGradient(
                            dinerName
                          )}`}
                          title={`Added by ${dinerName}`}
                        >
                          {getInitials(dinerName)}
                        </span>
                        <div className="min-w-0 truncate font-semibold text-ink">
                          <span className="mr-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-saffron-soft px-1 font-mono text-[11px] font-bold text-saffron">
                            {item.quantity}×
                          </span>
                          {item.name}
                          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-ink-secondary">
                            {dinerName}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono font-bold text-ink">
                          ₹{item.line_total}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void updateSharedItem(item.dish_id, item.name, 0)}
                            className="rounded-lg border border-chili/35 bg-chili-soft p-1.5 text-chili transition hover:brightness-95 disabled:opacity-40"
                            title="Remove dish you added"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Menu or Waiting State */}
          {!hasRestaurant ? (
            <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-elevated/60 p-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 animate-float-soft items-center justify-center rounded-2xl bg-saffron-soft text-saffron">
                <UtensilsCrossed className="h-5 w-5" />
              </div>
              <p className="font-display text-sm font-bold text-ink">
                Waiting for {data.host_name} to choose a kitchen
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                This page auto-refreshes every 3 seconds — the safe menu pops up
                automatically the moment they pick one.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-6 flex items-center justify-between">
                <h2 className="font-display text-base font-extrabold text-ink">
                  Safe Picks from {data.cart.restaurant.name}
                </h2>
                <span className="rounded-full border border-cardamom/25 bg-cardamom-soft px-2.5 py-0.5 text-[11px] font-bold text-cardamom">
                  {data.available_menu?.dishes?.length ?? 0} verified safe
                </span>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {(data.available_menu?.dishes ?? []).map((d: any) => {
                  const heat = Math.max(0, Math.min(3, Math.ceil((d.spice_level || 1) / 1.6)));
                  return (
                    <SpotlightCard
                      key={d.id}
                      tiltMax={3.5}
                      className="group flex items-center justify-between gap-2 rounded-2xl border border-line bg-elevated/90 p-3.5 transition-colors hover:border-saffron/45 hover:bg-surface hover:shadow-warm"
                    >
                      <div className="relative z-10 min-w-0">
                        <div className="flex items-center gap-1.5">
                          {/* Classic botanical veg/non-veg emblem dot */}
                          <span
                            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${
                              d.veg_type === "veg"
                                ? "border-emerald-600/70"
                                : d.veg_type === "egg"
                                  ? "border-amber-600/70"
                                  : "border-rose-600/70"
                            }`}
                            title={d.veg_type || "dish"}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                d.veg_type === "veg"
                                  ? "bg-emerald-500"
                                  : d.veg_type === "egg"
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                              }`}
                            />
                          </span>
                          <div className="truncate font-display text-sm font-bold text-ink">
                            {d.name}
                          </div>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                          <span className="font-mono font-bold text-ink">₹{d.price}</span>
                          <span
                            className="inline-flex items-center gap-[1px]"
                            title={`Spice level ${d.spice_level ?? 1}/5`}
                          >
                            {[1, 2, 3].map((lvl) => (
                              <Flame
                                key={lvl}
                                className={`h-3 w-3 ${
                                  lvl <= heat
                                    ? "fill-orange-500/80 text-orange-500"
                                    : "text-line-strong"
                                }`}
                              />
                            ))}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-turmeric-soft px-1.5 py-0.5 text-[10px] font-bold text-turmeric">
                            <Star className="h-2.5 w-2.5 fill-current" />
                            {d.rating}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => void addDish(d)}
                        className="relative z-10 inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-50"
                      >
                        {busyId === d.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        Add
                      </button>
                    </SpotlightCard>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
