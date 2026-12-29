"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { BadgeCheck, ShieldAlert, Trash2, Activity } from "lucide-react";
import {
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/ui-badges";
import { formatRelativeTime, formatShortDate } from "@/lib/format";
import type { LoanStatus } from "@/lib/domain";

export function AdminPanel({
  onActionError,
  onActionSuccess,
}: {
  onActionError: (msg: string) => void;
  onActionSuccess: (msg: string) => void;
}) {
  const users = useQuery(api.users.listForAdmin);
  const loans = useQuery(api.loans.listAllForAdmin);
  const events = useQuery(api.automations.listRecentForAdmin);
  const tools = useQuery(api.tools.listAll, {});

  const setTrustedLender = useMutation(api.users.setTrustedLender);
  const removeTool = useMutation(api.tools.remove);

  async function handleToggleTrusted(userId: Id<"users">, next: boolean) {
    try {
      await setTrustedLender({ userId, isTrustedLender: next });
      onActionSuccess(
        next ? "Marked lender as Trusted Lender." : "Removed Trusted Lender badge."
      );
    } catch (err) {
      onActionError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function handleRemoveTool(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove "${name}" from LendLoop?`)) return;
    try {
      await removeTool({ toolId });
      onActionSuccess(`Removed listing "${name}".`);
    } catch (err) {
      onActionError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <p>
          Admin controls are enforced server-side inside Convex queries and
          mutations via <code>requireAdmin()</code>.
        </p>
      </div>

      {/* Members & Trusted Lender */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-stone-900">
          Members &amp; Trusted Lenders
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50/70 text-xs font-medium text-stone-500">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Listings</th>
                <th className="px-4 py-3">Trust status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {(users ?? []).map((u) => (
                <tr key={u._id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-stone-900">
                      {u.displayName}
                    </div>
                    <div className="text-xs text-stone-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium capitalize text-stone-700">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-stone-600">{u.listingCount}</td>
                  <td className="px-4 py-3">
                    {u.isTrustedLender ? (
                      <TrustedLenderBadge />
                    ) : (
                      <span className="text-xs text-stone-400">Standard</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleTrusted(u._id, !u.isTrustedLender)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50"
                    >
                      <BadgeCheck className="h-3.5 w-3.5 text-emerald-700" />
                      {u.isTrustedLender ? "Revoke trust" : "Mark Trusted"}
                    </button>
                  </td>
                </tr>
              ))}
              {users && users.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-xs text-stone-500"
                  >
                    No members found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {/* All Loans */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-stone-900">
          All Platform Loans ({loans?.length ?? 0})
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50/70 text-xs font-medium text-stone-500">
              <tr>
                <th className="px-4 py-3">Tool</th>
                <th className="px-4 py-3">Lender</th>
                <th className="px-4 py-3">Borrower</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reminders</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {(loans ?? []).map((loan) => (
                <tr key={loan._id}>
                  <td className="px-4 py-3 font-medium text-stone-900">
                    {loan.toolName}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {loan.ownerDisplayName}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {loan.borrowerDisplayName}
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-500">
                    {formatShortDate(loan.startDate)} –{" "}
                    {formatShortDate(loan.endDate)}
                  </td>
                  <td className="px-4 py-3">
                    <LoanStatusBadge status={loan.status as LoanStatus} />
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-500">
                    {loan.reminderCount}
                    {loan.lastReminderDate
                      ? ` (last: ${loan.lastReminderDate})`
                      : ""}
                  </td>
                </tr>
              ))}
              {loans && loans.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-xs text-stone-500"
                  >
                    No loans recorded yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {/* Moderation */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-stone-900">
          Listing Moderation ({tools?.length ?? 0})
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {(tools ?? []).map((tool) => (
            <div
              key={tool._id}
              className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-stone-900">
                  {tool.name}
                </p>
                <p className="text-xs text-stone-500">
                  Owner: {tool.ownerDisplayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRemoveTool(tool._id, tool.name)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Automation Audit Log */}
      <section>
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-stone-900">
          <Activity className="h-4 w-4 text-emerald-700" />
          Recent Automation &amp; Error Events
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50/70 font-medium text-stone-500">
              <tr>
                <th className="px-4 py-2.5">When</th>
                <th className="px-4 py-2.5">Workflow / Source</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {(events ?? []).map((evt) => (
                <tr key={evt._id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-stone-500">
                    {formatRelativeTime(evt.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-stone-700">
                    {evt.workflowName ?? evt.source}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={
                        evt.status === "failed"
                          ? "font-medium text-rose-700"
                          : evt.status === "succeeded"
                            ? "font-medium text-emerald-700"
                            : "text-amber-700"
                      }
                    >
                      {evt.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-stone-700">
                    <div>{evt.summary}</div>
                    {evt.errorMessage ? (
                      <div className="mt-0.5 font-mono text-[11px] text-rose-600">
                        {evt.errorMessage}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
              {events && events.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-stone-500"
                  >
                    No automation events logged yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
