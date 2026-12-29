"use client";

import { Activity, AlertCircle, BadgeCheck, CheckCircle2, Clock } from "lucide-react";
import {
  AVAILABILITY_META,
  LOAN_STATUS_META,
  type LoanStatus,
} from "@/lib/domain";
import { cn, formatRelativeTime } from "@/lib/format";

export function TrustedLenderBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
      title="Verified reliable lender by a LendLoop admin"
    >
      <BadgeCheck className="h-3 w-3 text-emerald-700" />
      Trusted Lender
    </span>
  );
}

export function AvailabilityBadge({
  status,
  endDate,
}: {
  status: "available" | "borrowed" | "paused";
  endDate?: string | null;
}) {
  const meta = AVAILABILITY_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta.badgeClass
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} />
      {meta.label}
      {status === "borrowed" && endDate ? (
        <span className="font-normal opacity-80">until {endDate}</span>
      ) : null}
    </span>
  );
}

export function LoanStatusBadge({ status }: { status: LoanStatus }) {
  const meta = LOAN_STATUS_META[status] ?? {
    label: status,
    className: "bg-stone-100 text-stone-600 border-stone-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta.className
      )}
    >
      {meta.label}
    </span>
  );
}

export interface ActivityItem {
  _id: string;
  eventType: string;
  summary: string;
  status: string;
  source: string;
  createdAt: number;
}

export function AutomationActivityList({
  items,
}: {
  items: ActivityItem[];
}) {
  if (!items || items.length === 0) return null;

  return (
    <div className="mt-3 rounded-xl border border-stone-200/70 bg-stone-50/70 px-3 py-2.5">
      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-stone-500">
        <Activity className="h-3 w-3" />
        Automation activity
      </div>
      <ul className="space-y-1">
        {items.map((item) => {
          const isFailed = item.status === "failed";
          const isQueued = item.status === "queued";
          return (
            <li
              key={item._id}
              className="flex items-start justify-between gap-3 text-xs"
            >
              <span className="flex items-start gap-1.5 text-stone-700">
                {isFailed ? (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                ) : isQueued ? (
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}
                <span>{item.summary}</span>
              </span>
              <span className="shrink-0 text-[11px] text-stone-400">
                {formatRelativeTime(item.createdAt)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
