"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Truck,
  XCircle,
} from "lucide-react";

const LIFECYCLE_STEPS = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Cooking" },
  { key: "OUT_FOR_DELIVERY", label: "On the way" },
  { key: "DELIVERED", label: "Delivered" },
];

interface OrderPreviewCardProps {
  preview: any;
  disabled?: boolean;
  superseded?: boolean;
  onConfirm: () => void;
  onModify: () => void;
}

export function OrderPreviewCard({
  preview,
  disabled,
  superseded,
  onConfirm,
  onModify,
}: OrderPreviewCardProps) {
  const items: any[] = Array.isArray(preview?.items) ? preview.items : [];
  return (
    <div className="animate-fade-up relative mt-3 w-full max-w-lg overflow-hidden rounded-2xl border border-cardamom/40 bg-gradient-to-br from-cardamom-soft/75 via-surface to-elevated p-3.5 text-xs shadow-warm-lg">
      {/* Subtle golden reservation shimmer strip along top */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] aurora-hairline animate-aurora-flow opacity-80" />
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 pt-0.5 receipt-divider">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cardamom">
            <ShieldCheck className="h-3.5 w-3.5" />
            Golden Ticket · All Safety Checks Cleared
          </div>
          <div className="mt-0.5 font-display text-sm font-extrabold text-ink sm:text-[15px]">
            {preview.restaurant?.name || "Selected Kitchen"}
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-cardamom/25 bg-cardamom/15 px-2.5 py-0.5 text-[11px] font-bold text-cardamom">
          <Clock className="h-3 w-3" />
          ETA {preview.eta_minutes ?? "--"} min
        </div>
      </div>

      {items.length > 0 && (
        <div className="my-3 space-y-1.5 rounded-xl border border-line bg-elevated/80 px-3 py-2">
          {items.map((item) => (
            <div
              key={item.dish_id}
              className="flex items-center justify-between gap-2 py-0.5 text-[12px]"
            >
              <span className="text-ink">
                <span className="mr-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-saffron-soft px-1 font-mono text-[11px] font-bold text-saffron">
                  {item.quantity}×
                </span>
                <span className="font-medium">{item.name}</span>
              </span>
              <span className="font-mono font-semibold text-ink-secondary">
                ₹{item.line_total ?? item.unit_price * item.quantity}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-ink-muted">
        <span className="flex min-w-0 items-center gap-1 truncate">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-saffron" />
          <span className="truncate">{preview.delivery_address}</span>
        </span>
        <span className="shrink-0 pl-2 font-display text-base font-extrabold text-ink">
          ₹{preview.total_amount}
        </span>
      </div>

      {superseded ? (
        <div className="mt-2.5 text-[11px] font-medium text-ink-muted">
          Superseded by a newer preview or placed order.
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onConfirm}
            className="group relative flex flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="pointer-events-none absolute inset-0 shimmer-overlay animate-shimmer opacity-55" />
            <Sparkles className="relative h-3.5 w-3.5 transition-transform group-hover:rotate-12" />
            <span className="relative">Confirm &amp; Place · ₹{preview.total_amount}</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onModify}
            className="rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink-secondary transition hover:bg-muted disabled:opacity-50"
          >
            Tweak
          </button>
        </div>
      )}
    </div>
  );
}

interface HighValueWarningCardProps {
  preview: any;
  disabled?: boolean;
  superseded?: boolean;
  onReconfirm: () => void;
  onCancel: () => void;
}

export function HighValueWarningCard({
  preview,
  disabled,
  superseded,
  onReconfirm,
  onCancel,
}: HighValueWarningCardProps) {
  return (
    <div className="animate-fade-up mt-3 w-full max-w-lg rounded-2xl border border-turmeric/45 bg-gradient-to-br from-turmeric-soft/75 via-surface to-surface p-3.5 text-xs shadow-warm">
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-turmeric/20 text-turmeric">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-sm font-extrabold text-ink">
            Big Feast Check · ₹{preview.total_amount}
          </div>
          <p className="mt-0.5 text-[12px] leading-relaxed text-ink-secondary">
            Orders above ₹2,000 require an extra tap of approval so no surprise
            feast slips through by accident.
          </p>
        </div>
      </div>

      {!superseded && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onReconfirm}
            className="flex-1 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
          >
            Yes, Re-Confirm ₹{preview.total_amount}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onCancel}
            className="rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-muted disabled:opacity-50"
          >
            Trim Down
          </button>
        </div>
      )}
    </div>
  );
}

interface BudgetWarningCardProps {
  details: any;
  disabled?: boolean;
  superseded?: boolean;
  onApprove: () => void;
  onReduce: () => void;
}

export function BudgetWarningCard({
  details,
  disabled,
  superseded,
  onApprove,
  onReduce,
}: BudgetWarningCardProps) {
  return (
    <div className="animate-fade-up mt-3 w-full max-w-lg rounded-2xl border border-turmeric/40 bg-turmeric-soft/55 p-3.5 text-xs shadow-warm">
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-turmeric/20 text-turmeric">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div>
          <div className="font-display text-sm font-extrabold text-ink">
            Above Your Budget ({details?.total_amount ? `₹${details.total_amount}` : "Over limit"} vs ₹{details?.user_budget ?? "budget"})
          </div>
          <p className="mt-0.5 text-[12px] text-ink-secondary">
            {details?.over_by_inr
              ? `This feast crosses your saved cap by ₹${details.over_by_inr}.`
              : "Want to treat yourself anyway, or should I swap something lighter?"}
          </p>
        </div>
      </div>

      {!superseded && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onApprove}
            className="flex-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            Treat Myself · Approve
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onReduce}
            className="rounded-xl border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-muted disabled:opacity-50"
          >
            Keep Under Budget
          </button>
        </div>
      )}
    </div>
  );
}

interface LiveOrderTrackingCardProps {
  order: any;
  onCancel?: (orderId: string) => void;
  cancelling?: boolean;
  compact?: boolean;
}

export function LiveOrderTrackingCard({
  order,
  onCancel,
  cancelling,
  compact,
}: LiveOrderTrackingCardProps) {
  const currentIdx = LIFECYCLE_STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === "CANCELLED";
  const isDelivered = order.status === "DELIVERED";
  const isCooking = order.status === "PREPARING";
  const canCancel = ["PLACED", "ACCEPTED", "PREPARING"].includes(order.status);
  const progressPct = isCancelled
    ? 0
    : currentIdx >= 0
      ? Math.round(((currentIdx + 1) / LIFECYCLE_STEPS.length) * 100)
      : 20;

  return (
    <div
      className={`animate-fade-up w-full rounded-2xl border shadow-warm transition-colors ${
        isCancelled
          ? "border-chili/35 bg-chili-soft/45"
          : isDelivered
            ? "border-cardamom/35 bg-cardamom-soft/45"
            : "border-saffron/40 bg-surface"
      } ${compact ? "p-3" : "max-w-lg p-3.5"} text-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isCancelled
                ? "bg-chili/15 text-chili"
                : isDelivered
                  ? "bg-cardamom/15 text-cardamom"
                  : "bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-glow"
            }`}
          >
            {!isCancelled && !isDelivered && (
              <span className="absolute inset-0 animate-ripple-out rounded-xl border border-saffron/60" />
            )}
            {/* Playful rising steam wisps while the chef is cooking */}
            {isCooking && (
              <>
                <span className="pointer-events-none absolute -top-1 left-2 h-2 w-2 rounded-full bg-orange-300/80 blur-[1px] animate-steam-wisp" />
                <span
                  className="pointer-events-none absolute -top-1 right-2 h-1.5 w-1.5 rounded-full bg-amber-200/90 blur-[1px] animate-steam-wisp"
                  style={{ animationDelay: "0.7s" }}
                />
              </>
            )}
            {isCancelled ? (
              <XCircle className="h-4 w-4" />
            ) : isDelivered ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : isCooking ? (
              <ChefHat className="h-4 w-4" />
            ) : (
              <Truck className="h-4 w-4" />
            )}
          </span>
          <div>
            <div className="font-display text-sm font-bold text-ink">
              {order.restaurant_name}
            </div>
            <div className="text-[11px] font-medium text-ink-muted">
              ₹{order.total_amount} ·{" "}
              {isDelivered
                ? "Arrived hot & safe — enjoy!"
                : isCancelled
                  ? "Cancelled & refund initiated"
                  : `Arriving in ~${order.eta_minutes_remaining ?? order.eta_minutes ?? 25} min`}
            </div>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
            isCancelled
              ? "bg-chili-soft text-chili"
              : isDelivered
                ? "bg-cardamom-soft text-cardamom"
                : "animate-pulse bg-saffron-soft text-saffron"
          }`}
        >
          {String(order.status).replace(/_/g, " ")}
        </span>
      </div>

      {!isCancelled && (
        <div className="mt-4">
          <div className="relative h-2.5 w-full rounded-full bg-muted">
            <div
              className={`relative h-full overflow-hidden rounded-full transition-all duration-700 ease-out ${
                isDelivered
                  ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                  : "bg-gradient-to-r from-orange-500 via-amber-400 to-rose-500"
              }`}
              style={{ width: `${progressPct}%` }}
            >
              {!isDelivered && (
                <span className="pointer-events-none absolute inset-0 shimmer-overlay animate-shimmer opacity-70" />
              )}
            </div>
            {/* Glowing courier beacon gliding along progress route */}
            {!isDelivered && (
              <span
                className="pointer-events-none absolute top-1/2 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-surface shadow-md ring-2 ring-saffron transition-all duration-700 ease-out"
                style={{ left: `${Math.min(98, Math.max(6, progressPct))}%` }}
              >
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-saffron" />
              </span>
            )}
          </div>
          <div className="mt-2.5 grid grid-cols-5 gap-1">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const done = idx <= currentIdx;
              const current = idx === currentIdx;
              return (
                <div
                  key={step.key}
                  className={`flex flex-col items-center gap-0.5 text-center text-[10px] leading-tight transition-colors ${
                    current
                      ? "font-bold text-saffron"
                      : done
                        ? "font-semibold text-cardamom"
                        : "text-ink-muted/65"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-transform ${
                      current
                        ? "scale-125 bg-saffron"
                        : done
                          ? "bg-cardamom"
                          : "bg-line-strong"
                    }`}
                  />
                  <span>{step.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {canCancel && onCancel && (
        <button
          type="button"
          disabled={cancelling}
          onClick={() => onCancel(order.order_id)}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-chili/35 bg-chili-soft/60 py-2 text-[11px] font-bold text-chili transition hover:bg-chili-soft disabled:opacity-50"
        >
          <XCircle className="h-3.5 w-3.5" />
          Cancel Order
        </button>
      )}
    </div>
  );
}
