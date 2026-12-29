"use client";

import { useState, useEffect } from "react";
import { CalendarDays, X } from "lucide-react";
import { extractFriendlyError, todayIsoLocal } from "@/lib/format";

export function BorrowRequestModal({
  open,
  toolName,
  ownerName,
  onClose,
  onSubmit,
}: {
  open: boolean;
  toolName: string;
  ownerName: string;
  onClose: () => void;
  onSubmit: (values: {
    startDate: string;
    endDate: string;
    note?: string;
  }) => Promise<void>;
}) {
  const today = todayIsoLocal();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const base = todayIsoLocal();
      setStartDate(base);
      setEndDate(base);
      setNote("");
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        startDate,
        endDate,
        note: note.trim() ? note.trim() : undefined,
      });
      onClose();
    } catch (err) {
      setError(extractFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/35 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="borrow-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="borrow-modal-title"
              className="text-lg font-semibold text-stone-900"
            >
              Request to borrow
            </h2>
            <p className="mt-0.5 text-sm text-stone-500">
              <span className="font-medium text-stone-800">{toolName}</span>{" "}
              from {ownerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="borrow-start"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-stone-700"
              >
                <CalendarDays className="h-3.5 w-3.5 text-stone-400" />
                Start date
              </label>
              <input
                id="borrow-start"
                type="date"
                required
                min={today}
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  if (endDate < next) setEndDate(next);
                }}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
              />
            </div>

            <div>
              <label
                htmlFor="borrow-end"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-stone-700"
              >
                <CalendarDays className="h-3.5 w-3.5 text-stone-400" />
                Return by
              </label>
              <input
                id="borrow-end"
                type="date"
                required
                min={startDate || today}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="borrow-note"
              className="mb-1.5 block text-xs font-medium text-stone-700"
            >
              Message to neighbor (optional)
            </label>
            <textarea
              id="borrow-note"
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Putting up two shelves on Saturday afternoon."
              className="w-full resize-none rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
            />
          </div>

          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-800 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-900 disabled:opacity-60"
            >
              {submitting ? "Sending..." : "Send request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
