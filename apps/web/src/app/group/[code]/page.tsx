"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(
  /\/$/,
  ""
);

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
        setFatalError("Group order link not found or already completed.");
        return;
      }
      setData(await res.json());
      setFatalError("");
      setLastSynced(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch {
      if (!data) {
        setFatalError("Unable to reach the Twiggy Commerce Engine.");
      }
    }
  }, [code, data]);

  // Initial fetch + 3-second live polling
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
        pushToast("error", body.error || "Blocked by host's dietary shield.");
      } else {
        pushToast("success", `Added ${dish.name} to shared cart`);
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
        pushToast("error", body.error || "Could not update item.");
      } else {
        pushToast(
          "success",
          quantity <= 0 ? `Removed ${name}` : `Updated ${name} × ${quantity}`
        );
        await loadGroup();
      }
    } catch {
      pushToast("error", "Network error updating shared cart.");
    } finally {
      setBusyId(null);
    }
  }

  if (fatalError && !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#080c14] p-6 text-center text-slate-200">
        <AlertCircle className="mb-3 h-8 w-8 text-red-400" />
        <p className="text-sm font-medium">{fatalError}</p>
        <button
          type="button"
          onClick={() => void loadGroup()}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-slate-950"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Try Again
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080c14] p-6 text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-orange-400" />
        Loading shared group cart…
      </div>
    );
  }

  const hasRestaurant = Boolean(data.cart?.restaurant?.id);
  const items: any[] = data.cart?.items ?? [];

  return (
    <div className="min-h-screen bg-[#080c14] px-4 py-6 text-slate-100 md:px-6">
      {/* Toasts */}
      <div className="pointer-events-none fixed right-4 top-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-xl ${
              t.kind === "error"
                ? "border-red-500/40 bg-red-950/90 text-red-200"
                : "border-emerald-500/40 bg-emerald-950/90 text-emerald-200"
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

      <div className="mx-auto max-w-3xl space-y-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-2.5 py-0.5 text-xs font-semibold text-orange-300">
                  <Users className="h-3.5 w-3.5" />
                  Twiggy Group Order · {code}
                </span>
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  Live sync {lastSynced ? `· ${lastSynced}` : ""}
                </span>
              </div>
              <h1 className="mt-2.5 text-xl font-bold tracking-tight">
                {data.host_name}&apos;s Order{" "}
                {hasRestaurant ? `at ${data.cart.restaurant.name}` : `(${data.host_city})`}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Protected by {data.host_name}&apos;s dietary shield:{" "}
                  <strong className="uppercase">{data.host_diet}</strong>
                  {data.host_allergens?.length
                    ? ` · Blocks ${data.host_allergens.join(", ")}`
                    : " · No allergen blocks"}
                </span>
              </div>
            </div>

            <div className="w-full sm:w-44">
              <label className="block text-[11px] font-medium text-slate-400">
                Your Name
              </label>
              <input
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
                placeholder="Enter your name"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Current Shared Cart */}
          <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/90 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span>
                Shared Cart ({items.reduce((s, i) => s + Number(i.quantity || 0), 0)}{" "}
                items)
              </span>
              <span className="text-sm font-bold text-emerald-400">
                Total ₹{data.cart?.total_amount || 0}
              </span>
            </div>
            {items.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No items yet — add a safe dish below to join the order.
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-slate-800/70">
                {items.map((item: any) => {
                  const canEdit =
                    item.added_by &&
                    item.added_by.toLowerCase() ===
                      (friendName.trim() || "Friend").toLowerCase();
                  const busy = busyId === item.dish_id;
                  return (
                    <div
                      key={item.dish_id}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-200">
                          {item.quantity}× {item.name}{" "}
                          <span className="ml-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                            {item.added_by}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-semibold text-slate-200">
                          ₹{item.line_total}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void updateSharedItem(item.dish_id, item.name, 0)
                            }
                            className="rounded-md border border-red-500/30 bg-red-500/10 p-1 text-red-300 hover:bg-red-500/20 disabled:opacity-40"
                            title="Remove item you added"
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

          {/* Menu or Empty-State Helper */}
          {!hasRestaurant ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center">
              <p className="text-sm font-semibold text-slate-200">
                Waiting for {data.host_name} to pick a restaurant
              </p>
              <p className="mt-1 text-xs text-slate-400">
                This page auto-refreshes every 3 seconds — the safe menu will
                appear automatically as soon as they choose one.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-5 flex items-center justify-between">
                <h2 className="text-sm font-bold">
                  Safe Dishes from {data.cart.restaurant.name}
                </h2>
                <span className="text-[11px] text-slate-400">
                  {data.available_menu?.dishes?.length ?? 0} compatible dishes
                </span>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {(data.available_menu?.dishes ?? []).map((d: any) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 p-3 transition hover:border-slate-700"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-100">
                        {d.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        ₹{d.price} ·{" "}
                        {d.spice_level >= 4
                          ? "Extra Spicy"
                          : d.spice_level >= 3
                            ? "Spicy"
                            : d.spice_level >= 2
                              ? "Medium"
                              : "Mild"}{" "}
                        · ⭐ {d.rating}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void addDish(d)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-orange-400 disabled:opacity-50"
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
