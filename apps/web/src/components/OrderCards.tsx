"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Truck,
  XCircle,
} from "lucide-react";

const LIFECYCLE_STEPS = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Preparing" },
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
    <div className="mt-3 rounded-xl border border-emerald-500/35 bg-gradient-to-br from-emerald-950/50 to-slate-950/90 p-3.5 text-xs shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Diet &amp; Allergen Checks Passed
          </div>
          <div className="mt-0.5 text-sm font-bold text-slate-100">
            {preview.restaurant?.name || "Selected Kitchen"}
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <Clock className="h-3 w-3" />
          ETA {preview.eta_minutes ?? "--"} min
        </div>
      </div>

      {items.length > 0 && (
        <div className="mt-2.5 divide-y divide-slate-800/70 rounded-lg border border-slate-800/80 bg-slate-950/70 px-3 py-1">
          {items.map((item) => (
            <div
              key={item.dish_id}
              className="flex items-center justify-between gap-2 py-1.5 text-[12px]"
            >
              <span className="text-slate-200">
                <span className="font-semibold text-orange-300">
                  {item.quantity}×
                </span>{" "}
                {item.name}
              </span>
              <span className="font-medium text-slate-300">
                ₹{item.line_total ?? item.unit_price * item.quantity}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
        <span className="flex min-w-0 items-center gap-1 truncate">
          <MapPin className="h-3 w-3 shrink-0 text-slate-500" />
          <span className="truncate">{preview.delivery_address}</span>
        </span>
        <span className="shrink-0 pl-2 text-sm font-bold text-slate-100">
          Total ₹{preview.total_amount}
        </span>
      </div>

      {superseded ? (
        <div className="mt-2.5 text-[11px] font-medium text-slate-500">
          Preview superseded by a newer update or placed order.
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onConfirm}
            className="flex-1 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Confirm &amp; Place Order · ₹{preview.total_amount}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onModify}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
          >
            Modify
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
    <div className="mt-3 rounded-xl border border-amber-500/45 bg-gradient-to-br from-amber-950/45 to-slate-950/90 p-3.5 text-xs">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-amber-300">
            High-Value Order Verification · ₹{preview.total_amount}
          </div>
          <p className="mt-0.5 text-[12px] text-amber-100/80">
            Orders above ₹2,000 require an extra confirmation step to prevent
            accidental charges.
          </p>
        </div>
      </div>

      {!superseded && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onReconfirm}
            className="flex-1 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            Re-Confirm ₹{preview.total_amount} Order
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onCancel}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
          >
            Cancel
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
    <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-950/35 p-3.5 text-xs">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div>
          <div className="font-bold text-amber-300">
            Above Your Budget ({details?.total_amount ? `₹${details.total_amount}` : "Over limit"} vs ₹{details?.user_budget ?? "budget"})
          </div>
          <p className="mt-0.5 text-[12px] text-amber-100/80">
            {details?.over_by_inr
              ? `This cart exceeds your saved budget by ₹${details.over_by_inr}.`
              : "Would you like to approve this higher amount or adjust the cart?"}
          </p>
        </div>
      </div>

      {!superseded && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onApprove}
            className="flex-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
          >
            Approve Over-Budget
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onReduce}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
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
  const canCancel = ["PLACED", "ACCEPTED", "PREPARING"].includes(order.status);
  const progressPct = isCancelled
    ? 0
    : currentIdx >= 0
      ? Math.round(((currentIdx + 1) / LIFECYCLE_STEPS.length) * 100)
      : 20;

  return (
    <div
      className={`rounded-2xl border ${
        isCancelled
          ? "border-red-500/30 bg-red-950/20"
          : isDelivered
            ? "border-emerald-500/35 bg-emerald-950/20"
            : "border-orange-500/40 bg-slate-900/95"
      } ${compact ? "p-3.5" : "p-4"} text-xs shadow-sm`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg ${
              isCancelled
                ? "bg-red-500/20 text-red-400"
                : isDelivered
                  ? "bg-emerald-500/20 text-emerald-400"
                  : "bg-orange-500/20 text-orange-400"
            }`}
          >
            {isCancelled ? (
              <XCircle className="h-4 w-4" />
            ) : isDelivered ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Truck className="h-4 w-4" />
            )}
          </span>
          <div>
            <div className="font-bold text-slate-100">
              {order.restaurant_name}
            </div>
            <div className="text-[11px] text-slate-400">
              ₹{order.total_amount} ·{" "}
              {isDelivered
                ? "Delivered"
                : isCancelled
                  ? "Order cancelled & refunded"
                  : `Arriving in ~${order.eta_minutes_remaining ?? order.eta_minutes ?? 25} min`}
            </div>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
            isCancelled
              ? "bg-red-500/20 text-red-300"
              : isDelivered
                ? "bg-emerald-500/20 text-emerald-300"
                : "animate-pulse bg-orange-500/20 text-orange-300"
          }`}
        >
          {String(order.status).replace(/_/g, " ")}
        </span>
      </div>

      {!isCancelled && (
        <div className="mt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                isDelivered ? "bg-emerald-400" : "bg-gradient-to-r from-orange-500 to-amber-400"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const done = idx <= currentIdx;
              const current = idx === currentIdx;
              return (
                <div
                  key={step.key}
                  className={`text-center text-[10px] leading-tight ${
                    current
                      ? "font-bold text-orange-300"
                      : done
                        ? "font-medium text-emerald-400"
                        : "text-slate-600"
                  }`}
                >
                  {step.label}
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
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 py-1.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
        >
          <XCircle className="h-3.5 w-3.5" />
          Cancel Order
        </button>
      )}
    </div>
  );
}
