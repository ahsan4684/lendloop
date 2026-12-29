"use client";

import { useEffect, useRef, useState } from "react";
import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  Check,
  Edit3,
  Inbox,
  Package,
  Plus,
  RotateCcw,
  Send,
  Shield,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import {
  AutomationActivityList,
  AvailabilityBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/ui-badges";
import {
  ToolFormModal,
  type ToolFormValues,
} from "@/components/tool-form-modal";
import { BorrowRequestModal } from "@/components/borrow-request-modal";
import { AdminPanel } from "@/components/admin-panel";
import {
  CATEGORY_LABEL_MAP,
  CONDITION_LABEL_MAP,
  TOOL_CATEGORIES,
  type LoanStatus,
  type ToolCategory,
  type ToolCondition,
} from "@/lib/domain";
import { cn, extractFriendlyError, formatShortDate } from "@/lib/format";

type TabId = "browse" | "listings" | "my_requests" | "incoming" | "admin";

export function BoardWorkspace() {
  const { isAuthenticated, isLoading: isAuthLoading } = useConvexAuth();
  const syncUser = useMutation(api.users.syncCurrentUser);
  const syncedRef = useRef(false);

  const [activeTab, setActiveTab] = useState<TabId>("browse");
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory | "all">(
    "all"
  );
  const [toast, setToast] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<{
    _id: Id<"tools">;
    values: ToolFormValues;
  } | null>(null);
  const [borrowTarget, setBorrowTarget] = useState<{
    _id: Id<"tools">;
    name: string;
    ownerDisplayName: string;
  } | null>(null);

  const [synced, setSynced] = useState(false);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated) {
      syncedRef.current = false;
      setSynced(false);
      return;
    }
    if (syncedRef.current) return;
    syncedRef.current = true;
    syncUser()
      .then(() => setSynced(true))
      .catch((err) => {
        syncedRef.current = false;
        showToast("error", extractFriendlyError(err));
      });
  }, [isAuthLoading, isAuthenticated, syncUser]);

  const ready = isAuthenticated && synced;

  function showToast(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((current) => (current?.text === text ? null : current));
    }, 4500);
  }

  const me = useQuery(api.users.me, ready ? {} : "skip");
  const allTools = useQuery(
    api.tools.listAll,
    ready
      ? selectedCategory === "all"
        ? {}
        : { category: selectedCategory }
      : "skip"
  );
  const myListings = useQuery(api.tools.listMine, ready ? {} : "skip");
  const myRequests = useQuery(api.loans.listMyRequests, ready ? {} : "skip");
  const incomingRequests = useQuery(
    api.loans.listIncomingRequests,
    ready ? {} : "skip"
  );

  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const createBorrowRequest = useMutation(api.loans.createRequest);
  const approveLoan = useMutation(api.loans.approve);
  const declineLoan = useMutation(api.loans.decline);
  const cancelLoan = useMutation(api.loans.cancel);
  const markReturned = useMutation(api.loans.markReturned);

  const pendingIncomingCount = (incomingRequests ?? []).filter(
    (r) => r.status === "pending"
  ).length;

  async function handleCreateTool(values: ToolFormValues) {
    await createTool(values);
    showToast("success", `Listed "${values.name}" on LendLoop.`);
  }

  async function handleUpdateTool(values: ToolFormValues) {
    if (!editingTool) return;
    await updateTool({ toolId: editingTool._id, ...values });
    showToast("success", `Updated "${values.name}".`);
  }

  async function handleDeleteTool(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove "${name}" from the board?`)) return;
    try {
      await removeTool({ toolId });
      showToast("success", `Removed "${name}".`);
    } catch (err) {
      showToast("error", extractFriendlyError(err));
    }
  }

  async function handleToggleAvailability(
    toolId: Id<"tools">,
    isAvailable: boolean
  ) {
    try {
      await updateTool({ toolId, isAvailable });
      showToast(
        "success",
        isAvailable ? "Listing marked available." : "Listing paused."
      );
    } catch (err) {
      showToast("error", extractFriendlyError(err));
    }
  }

  async function handleBorrowSubmit(values: {
    startDate: string;
    endDate: string;
    note?: string;
  }) {
    if (!borrowTarget) return;
    await createBorrowRequest({ toolId: borrowTarget._id, ...values });
    showToast("success", `Borrow request sent for "${borrowTarget.name}".`);
    setActiveTab("my_requests");
  }

  async function handleApprove(loanId: Id<"loans">) {
    try {
      await approveLoan({ loanId });
      showToast("success", "Request approved. Notification queued for borrower.");
    } catch (err) {
      showToast("error", extractFriendlyError(err));
    }
  }

  async function handleDecline(loanId: Id<"loans">) {
    try {
      await declineLoan({ loanId });
      showToast("success", "Request declined.");
    } catch (err) {
      showToast("error", extractFriendlyError(err));
    }
  }

  async function handleCancel(loanId: Id<"loans">) {
    try {
      await cancelLoan({ loanId });
      showToast("success", "Request cancelled.");
    } catch (err) {
      showToast("error", extractFriendlyError(err));
    }
  }

  async function handleReturned(loanId: Id<"loans">) {
    try {
      await markReturned({ loanId });
      showToast("success", "Tool marked as returned. Thanks for sharing!");
    } catch (err) {
      showToast("error", extractFriendlyError(err));
    }
  }

  const tabs: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "browse", label: "Browse tools", icon: Wrench },
    { id: "listings", label: "My listings", icon: Package },
    { id: "my_requests", label: "My requests", icon: Send },
    {
      id: "incoming",
      label: "Incoming requests",
      icon: Inbox,
      badge: pendingIncomingCount > 0 ? pendingIncomingCount : undefined,
    },
  ];

  if (me?.role === "admin") {
    tabs.push({ id: "admin", label: "Admin", icon: Shield });
  }

  return (
    <div className="min-h-screen bg-[#faf9f6]">
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark href="/board" />
            {me?.role === "admin" ? (
              <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 sm:inline-flex">
                Admin
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-900 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              List a tool
            </button>
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {toast ? (
          <div
            role="status"
            className={cn(
              "mb-5 flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm shadow-xs",
              toast.kind === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            )}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-3 rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* Navigation Tabs */}
        <div className="mb-6 flex gap-1.5 overflow-x-auto border-b border-stone-200 pb-px">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "border-emerald-800 text-emerald-900"
                    : "border-transparent text-stone-500 hover:text-stone-800"
                )}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                {tab.badge ? (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {!ready ? (
          <div className="rounded-2xl border border-stone-200 bg-white px-6 py-12 text-center text-sm text-stone-500">
            Setting up your neighborhood account...
          </div>
        ) : activeTab === "browse" ? (
          <section className="space-y-5">
            {/* Category Filter */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  selectedCategory === "all"
                    ? "border-emerald-800 bg-emerald-800 text-white"
                    : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                )}
              >
                All categories
              </button>
              {TOOL_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={cn(
                    "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    selectedCategory === cat.value
                      ? "border-emerald-800 bg-emerald-800 text-white"
                      : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {allTools === undefined ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-48 animate-pulse rounded-2xl border border-stone-200 bg-white p-5"
                  />
                ))}
              </div>
            ) : allTools.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
                <Wrench className="mx-auto mb-3 h-7 w-7 text-stone-400" />
                <p className="text-sm font-medium text-stone-700">
                  No tools found in this category yet.
                </p>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Be the first to list one
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {allTools.map((tool) => (
                  <article
                    key={tool._id}
                    className="flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-shadow hover:shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                          {CATEGORY_LABEL_MAP[tool.category as ToolCategory]}
                        </span>
                        <AvailabilityBadge
                          status={tool.availabilityStatus}
                          endDate={tool.activeLoanEndDate}
                        />
                      </div>

                      <h3 className="mt-3 text-base font-semibold text-stone-900">
                        {tool.name}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-sm text-stone-600">
                        {tool.description}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        <span>
                          Condition:{" "}
                          <strong className="font-medium text-stone-700">
                            {CONDITION_LABEL_MAP[tool.condition as ToolCondition]}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>{tool.ownerDisplayName}</span>
                        {tool.ownerIsTrustedLender ? (
                          <TrustedLenderBadge />
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-stone-100 pt-3.5">
                      {tool.isOwner ? (
                        <span className="text-xs font-medium text-stone-400">
                          Your listing
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={tool.availabilityStatus !== "available"}
                          onClick={() =>
                            setBorrowTarget({
                              _id: tool._id,
                              name: tool.name,
                              ownerDisplayName: tool.ownerDisplayName,
                            })
                          }
                          className="flex-1 cursor-pointer rounded-xl bg-emerald-800 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500"
                        >
                          {tool.availabilityStatus === "available"
                            ? "Request to borrow"
                            : "Currently unavailable"}
                        </button>
                      )}

                      {tool.canDelete && !tool.isOwner ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteTool(tool._id, tool.name)}
                          className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-700 transition-colors hover:bg-rose-100"
                          title="Admin: remove listing"
                          aria-label={`Remove ${tool.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : activeTab === "listings" ? (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-stone-500">
                Manage tools you share with your neighborhood.
              </p>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Add tool
              </button>
            </div>

            {myListings === undefined ? (
              <div className="h-32 animate-pulse rounded-2xl border border-stone-200 bg-white" />
            ) : myListings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
                <Package className="mx-auto mb-3 h-7 w-7 text-stone-400" />
                <p className="text-sm font-medium text-stone-700">
                  You haven&apos;t listed any tools yet.
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  List a tool that sits idle in your garage or kitchen.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {myListings.map((tool) => (
                  <div
                    key={tool._id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-stone-900">
                          {tool.name}
                        </h3>
                        <AvailabilityBadge status={tool.availabilityStatus} />
                        {tool.pendingCount > 0 ? (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            {tool.pendingCount} pending request
                            {tool.pendingCount > 1 ? "s" : ""}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-stone-600">
                        {tool.description}
                      </p>
                      <p className="mt-1 text-xs text-stone-400">
                        {CATEGORY_LABEL_MAP[tool.category as ToolCategory]} ·{" "}
                        {CONDITION_LABEL_MAP[tool.condition as ToolCondition]}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleAvailability(tool._id, !tool.isAvailable)
                        }
                        className="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        {tool.isAvailable ? "Pause" : "Make available"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTool({
                            _id: tool._id,
                            values: {
                              name: tool.name,
                              category: tool.category as ToolCategory,
                              condition: tool.condition as ToolCondition,
                              description: tool.description,
                            },
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTool(tool._id, tool.name)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : activeTab === "my_requests" ? (
          <section className="space-y-3">
            {myRequests === undefined ? (
              <div className="h-32 animate-pulse rounded-2xl border border-stone-200 bg-white" />
            ) : myRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
                <Send className="mx-auto mb-3 h-7 w-7 text-stone-400" />
                <p className="text-sm font-medium text-stone-700">
                  No outgoing borrow requests yet.
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Browse tools to request something for your next project.
                </p>
              </div>
            ) : (
              myRequests.map((req) => (
                <div
                  key={req._id}
                  className="rounded-2xl border border-stone-200 bg-white p-5"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-stone-900">
                          {req.toolName}
                        </h3>
                        <LoanStatusBadge status={req.status as LoanStatus} />
                      </div>
                      <p className="mt-1 text-xs text-stone-500">
                        From{" "}
                        <span className="font-medium text-stone-700">
                          {req.ownerDisplayName}
                        </span>{" "}
                        {req.ownerIsTrustedLender ? (
                          <span className="ml-1 inline-flex align-middle">
                            <TrustedLenderBadge />
                          </span>
                        ) : null}
                        <span className="mx-1.5">·</span>
                        {formatShortDate(req.startDate)} –{" "}
                        {formatShortDate(req.endDate)}
                      </p>
                      {req.note ? (
                        <p className="mt-2 text-sm text-stone-600">
                          &ldquo;{req.note}&rdquo;
                        </p>
                      ) : null}
                    </div>

                    {req.status === "pending" ? (
                      <button
                        type="button"
                        onClick={() => handleCancel(req._id)}
                        className="self-start cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        Cancel request
                      </button>
                    ) : null}
                  </div>

                  <AutomationActivityList items={req.recentActivity} />
                </div>
              ))
            )}
          </section>
        ) : activeTab === "incoming" ? (
          <section className="space-y-3">
            {incomingRequests === undefined ? (
              <div className="h-32 animate-pulse rounded-2xl border border-stone-200 bg-white" />
            ) : incomingRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
                <Inbox className="mx-auto mb-3 h-7 w-7 text-stone-400" />
                <p className="text-sm font-medium text-stone-700">
                  No incoming requests right now.
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  When neighbors ask to borrow one of your tools, it will appear
                  here.
                </p>
              </div>
            ) : (
              incomingRequests.map((req) => (
                <div
                  key={req._id}
                  className="rounded-2xl border border-stone-200 bg-white p-5"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-stone-900">
                          {req.toolName}
                        </h3>
                        <LoanStatusBadge status={req.status as LoanStatus} />
                      </div>
                      <p className="mt-1 text-xs text-stone-500">
                        Requested by{" "}
                        <span className="font-medium text-stone-700">
                          {req.borrowerDisplayName}
                        </span>
                        <span className="mx-1.5">·</span>
                        {formatShortDate(req.startDate)} –{" "}
                        {formatShortDate(req.endDate)}
                      </p>
                      {req.note ? (
                        <p className="mt-2 text-sm text-stone-600">
                          &ldquo;{req.note}&rdquo;
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {req.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApprove(req._id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-900"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDecline(req._id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Decline
                          </button>
                        </>
                      ) : req.status === "approved" ||
                        req.status === "overdue" ? (
                        <button
                          type="button"
                          onClick={() => handleReturned(req._id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Mark returned
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <AutomationActivityList items={req.recentActivity} />
                </div>
              ))
            )}
          </section>
        ) : (
          <AdminPanel
            onActionError={(msg) => showToast("error", msg)}
            onActionSuccess={(msg) => showToast("success", msg)}
          />
        )}
      </main>

      <ToolFormModal
        open={addModalOpen}
        title="List a new tool"
        submitLabel="Publish listing"
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleCreateTool}
      />

      <ToolFormModal
        open={Boolean(editingTool)}
        title="Edit listing"
        initialValues={editingTool?.values}
        submitLabel="Save changes"
        onClose={() => setEditingTool(null)}
        onSubmit={handleUpdateTool}
      />

      <BorrowRequestModal
        open={Boolean(borrowTarget)}
        toolName={borrowTarget?.name ?? ""}
        ownerName={borrowTarget?.ownerDisplayName ?? ""}
        onClose={() => setBorrowTarget(null)}
        onSubmit={handleBorrowSubmit}
      />
    </div>
  );
}
