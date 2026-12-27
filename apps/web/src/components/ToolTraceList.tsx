"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Loader2,
  PackageCheck,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";

export interface ToolTraceItem {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result?: any;
  isError?: boolean;
  latencyMs?: number;
  pending?: boolean;
}

function summarizeToolCall(tc: ToolTraceItem): {
  title: string;
  detail: string;
  icon: React.ReactNode;
} {
  const args = tc.args ?? {};
  const r = tc.result;

  switch (tc.name) {
    case "search_restaurants": {
      const city = String(args.city || r?.active_user_profile?.city || "your city");
      const query = args.query ? ` for “${String(args.query)}”` : "";
      const count = r?.total_matching_restaurants ?? r?.restaurants?.length;
      const blocked = r?.blocked_query_notice;
      return {
        title: `Searched restaurants in ${city}${query}`,
        detail: tc.pending
          ? "Checking open kitchens & dietary safety..."
          : blocked
            ? "Safety conflict flagged · alternatives ready"
            : count !== undefined
              ? `${count} safe ${count === 1 ? "match" : "matches"}`
              : "Done",
        icon: <Search className="h-3.5 w-3.5 text-sky-400" />,
      };
    }
    case "get_menu": {
      const restName = r?.restaurant?.name || "restaurant";
      const dishCount = r?.dishes?.length;
      return {
        title: `Browsed menu · ${restName}`,
        detail: tc.pending
          ? "Loading prices & spice levels..."
          : dishCount !== undefined
            ? `${dishCount} dishes checked`
            : "Menu loaded",
        icon: <UtensilsCrossed className="h-3.5 w-3.5 text-violet-400" />,
      };
    }
    case "add_to_cart": {
      if (tc.isError) {
        return {
          title: "Blocked unsafe cart update",
          detail: r?.code ? friendlyErrorCode(r.code) : "Guardrail triggered",
          icon: <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />,
        };
      }
      if (args.clear_cart || (args.replace_cart && args.quantity === 0)) {
        return {
          title: "Cleared cart",
          detail: "Ready for a fresh order",
          icon: <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />,
        };
      }
      if (args.quantity === 0) {
        return {
          title: "Removed item from cart",
          detail: r?.total_amount ? `Cart total ₹${r.total_amount}` : "Cart is now empty",
          icon: <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />,
        };
      }
      const matchedItem = Array.isArray(r?.items)
        ? r.items.find(
            (i: any) =>
              String(i.dish_id).toUpperCase() ===
              String(args.dish_id || "").toUpperCase()
          ) ?? r.items[r.items.length - 1]
        : null;
      return {
        title: matchedItem
          ? `${args.mode === "set" ? "Updated" : "Added"} ${matchedItem.name} × ${matchedItem.quantity}`
          : "Updated cart",
        detail: r?.total_amount !== undefined ? `Cart total ₹${r.total_amount}` : "Saved",
        icon: <ShoppingBag className="h-3.5 w-3.5 text-orange-400" />,
      };
    }
    case "view_cart": {
      const count = Array.isArray(r?.items) ? r.items.length : 0;
      return {
        title: "Checked your cart",
        detail: tc.pending
          ? "Reviewing items..."
          : count > 0
            ? `${count} ${count === 1 ? "item" : "items"} · ₹${r?.total_amount ?? 0}`
            : "Cart is empty",
        icon: <ShoppingBag className="h-3.5 w-3.5 text-slate-300" />,
      };
    }
    case "preview_order": {
      if (tc.isError) {
        return {
          title: "Order preview paused",
          detail: r?.code ? friendlyErrorCode(r.code) : "Needs your approval",
          icon: <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />,
        };
      }
      if (r?.status === "HIGH_VALUE_RECONFIRMATION_REQUIRED") {
        return {
          title: `High-value safety check · ₹${r?.total_amount ?? ""}`,
          detail: "Second confirmation required (> ₹2,000)",
          icon: <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />,
        };
      }
      return {
        title: `Verified order preview · ₹${r?.total_amount ?? 0}`,
        detail: r?.eta_minutes ? `Safe & ready · ETA ${r.eta_minutes} min` : "Waiting for your confirmation",
        icon: <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />,
      };
    }
    case "place_order": {
      if (tc.isError) {
        return {
          title: "Confirmation required before ordering",
          detail: r?.code === "TURN_CONFIRMATION_GATE" ? "Paused for your approval" : friendlyErrorCode(r?.code),
          icon: <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />,
        };
      }
      return {
        title: `Order placed · ${r?.restaurant_name || "Kitchen"}`,
        detail: r?.order_id ? `Order #${r.order_id.replace("ORD-", "")}` : "Confirmed",
        icon: <PackageCheck className="h-3.5 w-3.5 text-emerald-400" />,
      };
    }
    case "track_order": {
      return {
        title: "Checked live order status",
        detail: r?.status ? String(r.status).replace(/_/g, " ") : "Updated",
        icon: <Truck className="h-3.5 w-3.5 text-orange-400" />,
      };
    }
    case "cancel_order": {
      return {
        title: tc.isError ? "Could not cancel order" : "Order cancelled & refunded",
        detail: tc.isError
          ? friendlyErrorCode(r?.code)
          : r?.refund_amount
            ? `₹${r.refund_amount} refund initiated`
            : "Cancelled",
        icon: <XCircle className="h-3.5 w-3.5 text-red-400" />,
      };
    }
    default:
      return {
        title: tc.name.replace(/_/g, " "),
        detail: tc.pending ? "Running..." : "Completed",
        icon: <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />,
      };
  }
}

function friendlyErrorCode(code?: string): string {
  switch (code) {
    case "ALLERGEN_CONFLICT":
      return "Allergen blocked";
    case "DIET_VIOLATION":
      return "Diet rule blocked";
    case "RESTAURANT_CLOSED":
      return "Kitchen closed";
    case "BUDGET_EXCEEDED":
      return "Above profile budget";
    case "CITY_MISMATCH":
      return "Outside delivery city";
    case "DIFFERENT_RESTAURANT_IN_CART":
      return "Single-restaurant cart";
    case "TURN_CONFIRMATION_GATE":
      return "Waiting for your yes";
    case "ORDER_NOT_CANCELLABLE":
      return "Already on the way";
    default:
      return code ? code.replace(/_/g, " ").toLowerCase() : "Blocked";
  }
}

interface ToolTraceListProps {
  toolCalls: ToolTraceItem[];
  modelUsed?: string;
}

export function ToolTraceList({ toolCalls, modelUsed }: ToolTraceListProps) {
  const [groupOpen, setGroupOpen] = useState(false);
  const [payloadOpenId, setPayloadOpenId] = useState<string | null>(null);

  if (!toolCalls || toolCalls.length === 0) return null;

  const totalMs = toolCalls.reduce((sum, tc) => sum + (tc.latencyMs ?? 0), 0);
  const hasPending = toolCalls.some((tc) => tc.pending);
  const hasBlocked = toolCalls.some(
    (tc) =>
      tc.isError ||
      tc.result?.status === "HIGH_VALUE_RECONFIRMATION_REQUIRED" ||
      Boolean(tc.result?.blocked_query_notice)
  );

  // When a step is still running or only 1 step exists, show directly; otherwise give a sleek summary header
  const showSteps = groupOpen || hasPending;

  return (
    <div className="mb-3 rounded-xl border border-slate-800/90 bg-slate-950/70">
      <button
        type="button"
        onClick={() => setGroupOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-slate-900/60"
      >
        <div className="flex min-w-0 items-center gap-2">
          {showSteps ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          )}
          {hasPending ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-orange-400" />
          ) : hasBlocked ? (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          )}
          <span className="truncate font-medium text-slate-200">
            {hasPending
              ? summarizeToolCall(toolCalls[toolCalls.length - 1]).title
              : `${toolCalls.length} safety-checked ${toolCalls.length === 1 ? "step" : "steps"}`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!hasPending && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                hasBlocked
                  ? "bg-amber-500/15 text-amber-300"
                  : "bg-emerald-500/15 text-emerald-300"
              }`}
            >
              {hasBlocked ? "Guardrail" : "Verified"}
            </span>
          )}
          {totalMs > 0 && (
            <span className="font-mono text-[10px] text-slate-400">{totalMs}ms</span>
          )}
        </div>
      </button>

      {showSteps && (
        <div className="divide-y divide-slate-800/70 border-t border-slate-800/80">
          {toolCalls.map((tc) => {
            const summary = summarizeToolCall(tc);
            const showPayload = payloadOpenId === tc.id;
            return (
              <div key={tc.id} className="px-3 py-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <span className="mt-0.5 shrink-0">{summary.icon}</span>
                    <div className="min-w-0">
                      <div className="font-medium text-slate-200">{summary.title}</div>
                      <div className="text-[11px] text-slate-400">{summary.detail}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {tc.pending ? (
                      <Loader2 className="h-3 w-3 animate-spin text-sky-400" />
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setPayloadOpenId((cur) => (cur === tc.id ? null : tc.id))
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
                        title="Inspect raw MCP request and response"
                      >
                        <Code2 className="h-2.5 w-2.5" />
                        {showPayload ? "Hide" : "View MCP Payload"}
                      </button>
                    )}
                    {tc.latencyMs !== undefined && (
                      <span className="font-mono text-[10px] text-slate-500">
                        {tc.latencyMs}ms
                      </span>
                    )}
                  </div>
                </div>

                {showPayload && (
                  <div className="mt-2 space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 font-mono text-[10px] text-slate-300">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>
                        tool: <strong className="text-orange-300">{tc.name}</strong>
                      </span>
                      {modelUsed && (
                        <span className="text-[10px] text-slate-500">{modelUsed}</span>
                      )}
                    </div>
                    <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-2 text-sky-200/90">
                      {JSON.stringify(tc.args, null, 2)}
                    </pre>
                    {tc.result !== undefined && (
                      <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-2 text-slate-300">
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
    </div>
  );
}
