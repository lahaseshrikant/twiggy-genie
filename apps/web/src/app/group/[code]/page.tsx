"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Plus, ShieldCheck, Users } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function GroupOrderPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code;

  const [data, setData] = useState<any>(null);
  const [friendName, setFriendName] = useState("Aarav");
  const [error, setError] = useState("");
  const [addingId, setAddingId] = useState<string | null>(null);

  const loadGroup = useCallback(async () => {
    if (!code) return;
    const res = await fetch(`${API_URL}/api/group/${code}`);
    if (!res.ok) {
      setError("Group order link not found or expired.");
      return;
    }
    setData(await res.json());
  }, [code]);

  useEffect(() => {
    void loadGroup();
  }, [loadGroup]);

  async function addDish(dishId: string) {
    setAddingId(dishId);
    setError("");
    const res = await fetch(`${API_URL}/api/group/${code}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dish_id: dishId,
        quantity: 1,
        friend_name: friendName || "Friend",
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      setError(body.error || "Could not add item");
    } else {
      await loadGroup();
    }
    setAddingId(null);
  }

  if (error && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-200">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-400">
        Loading group cart...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-6 text-slate-100">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-2.5 py-0.5 text-xs font-semibold text-orange-300">
              <Users className="h-3.5 w-3.5" />
              Twiggy Group Order · {code}
            </span>
            <h1 className="mt-2 text-xl font-bold">
              {data.host_name}&apos;s Cart at{" "}
              {data.cart?.restaurant?.name || "Select a restaurant first"}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Protected by host guardrails: {String(data.host_diet).toUpperCase()} ·
              Blocked allergens:{" "}
              {data.host_allergens?.length ? data.host_allergens.join(", ") : "none"}
            </p>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400">Your Name</label>
            <input
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-red-500/20 p-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Current Shared Cart */}
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
          <div className="text-xs font-semibold text-slate-400">
            Shared Cart ({data.cart?.items?.length || 0} items · Total ₹
            {data.cart?.total_amount || 0})
          </div>
          <div className="mt-2 space-y-1 text-xs">
            {(data.cart?.items ?? []).map((item: any) => (
              <div key={item.dish_id} className="flex justify-between">
                <span>
                  {item.quantity}x {item.name}{" "}
                  <span className="text-sky-400">({item.added_by})</span>
                </span>
                <span>₹{item.line_total}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Safe Menu Items */}
        <h2 className="mt-5 text-sm font-bold">
          Guardrail-Safe Dishes You Can Add
        </h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {(data.available_menu?.dishes ?? []).map((d: any) => (
            <div
              key={d.id}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-3"
            >
              <div>
                <div className="text-sm font-semibold">{d.name}</div>
                <div className="text-xs text-slate-400">
                  ₹{d.price} · Spice {d.spice_level}/5 · ⭐ {d.rating}
                </div>
              </div>
              <button
                disabled={addingId === d.id}
                onClick={() => addDish(d.id)}
                className="flex items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}