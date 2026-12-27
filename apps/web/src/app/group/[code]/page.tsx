"use client";

import React, { useCallback, useEffect, useState } from "react";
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
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { TwiggyLogo } from "@/components/TwiggyLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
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
      setFatalError("");
      setLastSynced(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      if (!data) {
        setFatalError("Unable to reach the Twiggy Commerce Engine.");
      }
    }
  }, [code, data]);

  useEffect(() => {
    void loadGroup();
    const timer = setInterval(() => {
      void loadGroup();
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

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
        playSound("blocked", true);
        pushToast("error", body.error || "Blocked by host's dietary shield.");
      } else {
        playSound("cart-add", true);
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
        playSound("blocked", true);
        pushToast("error", body.error || "Could not update item.");
      } else {
        playSound("click", true);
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

  return (
    <div className="genie-canvas-bg min-h-screen px-4 py-5 text-ink md:px-6">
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

      <div className="mx-auto max-w-3xl space-y-5">
        {/* Mini Brand Header */}
        <div className="relative z-30 flex items-center justify-between">
          <Link href="/" className="transition hover:opacity-90">
            <TwiggyLogo size={36} withWordmark subtitle="Shared Group Table" />
          </Link>
          <ThemeToggle />
        </div>

        <div className="relative z-0 rounded-3xl border border-line bg-surface/90 p-5 shadow-warm-lg backdrop-blur-md sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-soft px-2.5 py-0.5 text-xs font-bold text-saffron">
                  <Users className="h-3.5 w-3.5" />
                  Table · {code}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-cardamom-soft px-2.5 py-0.5 text-[10px] font-bold text-cardamom">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cardamom" />
                  Live {lastSynced ? `· ${lastSynced}` : ""}
                </span>
              </div>
              <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-ink">
                {data.host_name}&apos;s Feast{" "}
                <span className="text-saffron">
                  {hasRestaurant ? `at ${data.cart.restaurant.name}` : `(${data.host_city})`}
                </span>
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-2xl border border-cardamom/25 bg-cardamom-soft/75 px-3 py-2 text-xs font-medium text-cardamom">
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

            <div className="w-full sm:w-44">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Your Name
              </label>
              <input
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
                placeholder="Enter your name"
                className="mt-1 w-full rounded-xl border border-line-strong bg-elevated px-3 py-2 text-sm font-medium text-ink focus:border-saffron focus:outline-none"
              />
            </div>
          </div>

          {/* Current Shared Basket */}
          <div className="mt-5 rounded-2xl border border-line bg-elevated/80 p-4">
            <div className="flex items-center justify-between pb-2.5 receipt-divider">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Shared Basket ({items.reduce((s, i) => s + Number(i.quantity || 0), 0)} items)
              </span>
              <span className="font-display text-lg font-extrabold text-cardamom">
                ₹{data.cart?.total_amount || 0}
              </span>
            </div>
            {items.length === 0 ? (
              <p className="mt-3 text-xs text-ink-muted">
                No dishes yet — pick a safe favorite below to join the feast.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-line">
                {items.map((item: any) => {
                  const canEdit =
                    item.added_by &&
                    item.added_by.toLowerCase() === (friendName.trim() || "Friend").toLowerCase();
                  const busy = busyId === item.dish_id;
                  return (
                    <div
                      key={item.dish_id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink">
                          <span className="mr-1 font-mono font-bold text-saffron">
                            {item.quantity}×
                          </span>
                          {item.name}
                          <span className="ml-2 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                            {item.added_by}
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
            <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-elevated/60 p-7 text-center">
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
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-ink-secondary">
                  {data.available_menu?.dishes?.length ?? 0} compatible
                </span>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {(data.available_menu?.dishes ?? []).map((d: any) => (
                  <div
                    key={d.id}
                    className="group flex items-center justify-between gap-2 rounded-2xl border border-line bg-elevated/85 p-3.5 transition hover:-translate-y-0.5 hover:border-saffron/45 hover:bg-surface hover:shadow-warm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-bold text-ink">
                        {d.name}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                        <span className="font-mono font-bold text-ink">₹{d.price}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5">
                          {d.spice_level >= 3 && (
                            <Flame className="h-3 w-3 text-saffron" />
                          )}
                          {d.spice_level >= 4
                            ? "Fiery"
                            : d.spice_level >= 3
                              ? "Spicy"
                              : d.spice_level >= 2
                                ? "Medium"
                                : "Mild"}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 font-semibold text-turmeric">
                          <Star className="h-3 w-3 fill-current" />
                          {d.rating}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void addDish(d)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-50"
                    >
                      {busyId === d.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
