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
        title: `Scanned kitchens in ${city}${query}`,
        detail: tc.pending
          ? "Checking open hours & dietary safety…"
          : blocked
            ? "Safety conflict caught · safe swaps lined up"
            : count !== undefined
              ? `${count} safe ${count === 1 ? "kitchen" : "kitchens"} found`
              : "Done",
        icon: <Search className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />,
      };
    }
    case "get_menu": {
      const restName = r?.restaurant?.name || "restaurant";
      const dishCount = r?.dishes?.length;
      return {
        title: `Peeked at menu · ${restName}`,
        detail: tc.pending
          ? "Checking spice levels, prices & allergens…"
          : dishCount !== undefined
            ? `${dishCount} dishes vetted`
            : "Menu loaded",
        icon: <UtensilsCrossed className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400" />,
      };
    }
    case "add_to_cart": {
      if (tc.isError) {
        return {
          title: "Safety shield blocked cart update",
          detail: r?.code ? friendlyErrorCode(r.code) : "Guardrail triggered",
          icon: <ShieldAlert className="h-3.5 w-3.5 text-turmeric" />,
        };
      }
      if (args.clear_cart || (args.replace_cart && args.quantity === 0)) {
        return {
          title: "Cleared basket",
          detail: "Fresh plate ready",
          icon: <ShoppingBag className="h-3.5 w-3.5 text-ink-muted" />,
        };
      }
      if (args.quantity === 0) {
        return {
          title: "Removed dish from basket",
          detail: r?.total_amount ? `Basket total ₹${r.total_amount}` : "Basket is now empty",
          icon: <ShoppingBag className="h-3.5 w-3.5 text-ink-muted" />,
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
          ? `${args.mode === "set" ? "Updated" : "Tossed in"} ${matchedItem.name} × ${matchedItem.quantity}`
          : "Updated basket",
        detail: r?.total_amount !== undefined ? `Basket total ₹${r.total_amount}` : "Saved",
        icon: <ShoppingBag className="h-3.5 w-3.5 text-saffron" />,
      };
    }
    case "view_cart": {
      const count = Array.isArray(r?.items) ? r.items.length : 0;
      return {
        title: "Checked your basket",
        detail: tc.pending
          ? "Reviewing items…"
          : count > 0
            ? `${count} ${count === 1 ? "dish" : "dishes"} · ₹${r?.total_amount ?? 0}`
            : "Basket is empty",
        icon: <ShoppingBag className="h-3.5 w-3.5 text-ink-secondary" />,
      };
    }
    case "preview_order": {
      if (tc.isError) {
        return {
          title: "Order preview paused",
          detail: r?.code ? friendlyErrorCode(r.code) : "Needs your say-so",
          icon: <ShieldAlert className="h-3.5 w-3.5 text-turmeric" />,
        };
      }
      if (r?.status === "HIGH_VALUE_RECONFIRMATION_REQUIRED") {
        return {
          title: `High-value safety gate · ₹${r?.total_amount ?? ""}`,
          detail: "Second confirmation needed (> ₹2,000)",
          icon: <ShieldAlert className="h-3.5 w-3.5 text-turmeric" />,
        };
      }
      return {
        title: `Verified order preview · ₹${r?.total_amount ?? 0}`,
        detail: r?.eta_minutes ? `All clear · ETA ${r.eta_minutes} min` : "Ready for your green light",
        icon: <ShieldCheck className="h-3.5 w-3.5 text-cardamom" />,
      };
    }
    case "place_order": {
      if (tc.isError) {
        return {
          title: "Waiting for your confirmation",
          detail:
            r?.code === "TURN_CONFIRMATION_GATE"
              ? "Paused so you stay in control"
              : friendlyErrorCode(r?.code),
          icon: <ShieldAlert className="h-3.5 w-3.5 text-turmeric" />,
        };
      }
      return {
        title: `Fired to kitchen · ${r?.restaurant_name || "Kitchen"}`,
        detail: r?.order_id ? `Order #${r.order_id.replace("ORD-", "")}` : "Confirmed",
        icon: <PackageCheck className="h-3.5 w-3.5 text-cardamom" />,
      };
    }
    case "track_order": {
      return {
        title: "Checked live kitchen status",
        detail: r?.status ? String(r.status).replace(/_/g, " ") : "Updated",
        icon: <Truck className="h-3.5 w-3.5 text-saffron" />,
      };
    }
    case "cancel_order": {
      return {
        title: tc.isError ? "Could not cancel order" : "Order cancelled & refunded",
        detail: tc.isError
          ? friendlyErrorCode(r?.code)
          : r?.refund_amount
            ? `₹${r.refund_amount} refund started`
            : "Cancelled",
        icon: <XCircle className="h-3.5 w-3.5 text-chili" />,
      };
    }
    default:
      return {
        title: tc.name.replace(/_/g, " "),
        detail: tc.pending ? "Running…" : "Completed",
        icon: <CheckCircle2 className="h-3.5 w-3.5 text-ink-muted" />,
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
      return "Single-restaurant basket";
    case "TURN_CONFIRMATION_GATE":
      return "Waiting for your yes";
    case "ORDER_NOT_CANCELLABLE":
      return "Already out for delivery";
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

  // Keep collapsed at a fixed single-line height during tool streaming to prevent vertical layout bounce.
  // Only expand when the user explicitly clicks the trace pill.
  const showSteps = groupOpen;
  const activeStep = toolCalls.find((tc) => tc.pending) ?? toolCalls[toolCalls.length - 1];

  return (
    <div className="relative mb-3 overflow-hidden rounded-xl border border-line bg-elevated/85">
      <button
        type="button"
        onClick={() => setGroupOpen((v) => !v)}
        className="flex h-[38px] w-full items-center justify-between gap-2 px-3 text-left text-xs transition hover:bg-muted/60"
      >
        <div className="flex min-w-0 items-center gap-2">
          {showSteps ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
          )}
          {hasPending ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-saffron" />
          ) : hasBlocked ? (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-turmeric" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-cardamom" />
          )}
          <span className="truncate font-semibold text-ink-secondary">
            {hasPending
              ? summarizeToolCall(activeStep).title
              : `${toolCalls.length} MCP safety ${toolCalls.length === 1 ? "check" : "checks"}`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {hasPending ? (
            <span className="rounded-full bg-saffron-soft px-2 py-0.5 font-mono text-[10px] font-bold text-saffron tabular-nums">
              {toolCalls.filter((tc) => !tc.pending).length + 1}/{toolCalls.length}
            </span>
          ) : (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                hasBlocked
                  ? "bg-turmeric-soft text-turmeric"
                  : "bg-cardamom-soft text-cardamom"
              }`}
            >
              {hasBlocked ? "Guardrail" : "Verified"}
            </span>
          )}
          {!hasPending && totalMs > 0 && (
            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
              {totalMs}ms
            </span>
          )}
        </div>
      </button>

      {/* Subtle fixed-height streaming shimmer line — zero height shift */}
      {hasPending && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-saffron/15">
          <div className="h-full w-full aurora-hairline animate-aurora-flow" />
        </div>
      )}

      {showSteps && (
        <div className="divide-y divide-line border-t border-line">
          {toolCalls.map((tc) => {
            const summary = summarizeToolCall(tc);
            const showPayload = payloadOpenId === tc.id;
            return (
              <div key={tc.id} className="px-3 py-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <span className="mt-0.5 shrink-0">{summary.icon}</span>
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{summary.title}</div>
                      <div className="text-[11px] text-ink-muted">{summary.detail}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {tc.pending ? (
                      <Loader2 className="h-3 w-3 animate-spin text-saffron" />
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setPayloadOpenId((cur) => (cur === tc.id ? null : tc.id))
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-muted transition hover:border-line-strong hover:text-ink"
                        title="Inspect raw MCP request and response"
                      >
                        <Code2 className="h-2.5 w-2.5" />
                        {showPayload ? "Hide" : "MCP JSON"}
                      </button>
                    )}
                    {tc.latencyMs !== undefined && (
                      <span className="font-mono text-[10px] text-ink-muted">
                        {tc.latencyMs}ms
                      </span>
                    )}
                  </div>
                </div>

                {showPayload && (
                  <div className="mt-2 space-y-1.5 rounded-xl border border-line bg-muted/60 p-2.5 font-mono text-[10px] text-ink-secondary">
                    <div className="flex items-center justify-between text-ink-muted">
                      <span>
                        tool: <strong className="text-saffron">{tc.name}</strong>
                      </span>
                      {modelUsed && (
                        <span className="text-[10px] text-ink-muted">{modelUsed}</span>
                      )}
                    </div>
                    <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface p-2 text-ink">
                      {JSON.stringify(tc.args, null, 2)}
                    </pre>
                    {tc.result !== undefined && (
                      <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface p-2 text-ink-secondary">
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
