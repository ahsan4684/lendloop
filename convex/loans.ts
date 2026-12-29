import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { publicNeighborName, requireAdmin, requireUser } from "./lib/auth";
import {
  canTransitionLoanStatus,
  dateRangesOverlap,
  isLoanActive,
  sanitizeOptionalText,
  validateDateRange,
} from "./lib/validation";

type EventType =
  | "request.created"
  | "request.approved"
  | "request.declined"
  | "request.cancelled"
  | "loan.returned";

async function scheduleNotificationEvent(
  ctx: MutationCtx,
  params: {
    loan: Doc<"loans">;
    tool: Doc<"tools">;
    recipient: Doc<"users"> | null;
    actor: Doc<"users">;
    recipientRole: "lender" | "borrower";
    eventType: EventType;
    status: Doc<"loans">["status"];
  }
) {
  const { loan, tool, recipient, actor, recipientRole, eventType, status } = params;
  const now = Date.now();
  const eventId = `evt_${eventType.replace(".", "_")}_${loan._id}_${now}`;

  // Record queued outbound automation event (idempotent key ensures safe retries)
  await ctx.db.insert("automationEvents", {
    loanId: loan._id,
    eventType,
    source: "convex",
    direction: "outbound",
    status: "queued",
    summary: `Queued ${eventType} notification for ${recipientRole}`,
    idempotencyKey: `out:${eventId}`,
    workflowName: "Request Notification",
    createdAt: now,
  });

  // Minimal payload: only fields strictly needed by the notification workflow.
  // No clerkId, no internal notes, no unrelated user fields.
  await ctx.scheduler.runAfter(0, internal.automations.dispatchRequestEvent, {
    eventId,
    loanId: loan._id,
    eventType,
    timestamp: now,
    loanStatus: status,
    startDate: loan.startDate,
    endDate: loan.endDate,
    toolName: tool.name,
    toolCategory: tool.category,
    recipientRole,
    recipientDisplayName: publicNeighborName(recipient),
    recipientEmail: recipient?.email ?? "",
    actorDisplayName: publicNeighborName(actor),
  });
}

async function getLatestActivityByLoan(
  ctx: QueryCtx,
  loanIds: Array<Doc<"loans">["_id"]>
) {
  const activityMap = new Map<
    string,
    Array<{
      _id: string;
      eventType: string;
      summary: string;
      status: string;
      source: string;
      createdAt: number;
    }>
  >();

  await Promise.all(
    loanIds.map(async (loanId) => {
      const events = await ctx.db
        .query("automationEvents")
        .withIndex("by_loan_created", (q) => q.eq("loanId", loanId))
        .order("desc")
        .take(3);

      activityMap.set(
        String(loanId),
        events.map((e) => ({
          _id: String(e._id),
          eventType: e.eventType,
          summary: e.summary,
          status: e.status,
          source: e.source,
          createdAt: e.createdAt,
        }))
      );
    })
  );

  return activityMap;
}

/**
 * AUTHENTICATED MUTATION: Create a borrow request on another neighbor's available tool.
 */
export const createRequest = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);

    if (!tool || tool.isDeleted) {
      throw new Error("NOT_FOUND: Tool listing not found.");
    }

    if (!tool.isAvailable) {
      throw new Error("UNAVAILABLE: This tool is currently paused by the owner.");
    }

    if (String(tool.ownerId) === String(borrower._id)) {
      throw new Error("BAD_REQUEST: You cannot request to borrow your own tool.");
    }

    const dateCheck = validateDateRange(args.startDate, args.endDate);
    if (!dateCheck.ok) {
      throw new Error(`BAD_REQUEST: ${dateCheck.error}`);
    }

    // Prevent duplicate pending requests by the same borrower for overlapping dates
    const existingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .collect();

    const conflictActive = existingLoans.some(
      (l) =>
        isLoanActive(l.status) &&
        dateRangesOverlap(args.startDate, args.endDate, l.startDate, l.endDate)
    );
    if (conflictActive) {
      throw new Error(
        "CONFLICT: This tool is already booked during those dates."
      );
    }

    const duplicatePending = existingLoans.some(
      (l) =>
        l.status === "pending" &&
        String(l.borrowerId) === String(borrower._id) &&
        dateRangesOverlap(args.startDate, args.endDate, l.startDate, l.endDate)
    );
    if (duplicatePending) {
      throw new Error(
        "CONFLICT: You already have a pending request overlapping these dates."
      );
    }

    const note = sanitizeOptionalText(args.note, "Request note", 300);
    const now = Date.now();

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      note,
      reminderCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    const loan = (await ctx.db.get(loanId))!;
    const owner = await ctx.db.get(tool.ownerId);

    await scheduleNotificationEvent(ctx, {
      loan,
      tool,
      recipient: owner,
      actor: borrower,
      recipientRole: "lender",
      eventType: "request.created",
      status: "pending",
    });

    return { _id: loanId };
  },
});

/**
 * AUTHENTICATED MUTATION (Lender only): Approve a pending borrow request.
 */
export const approve = mutation({
  args: {
    loanId: v.id("loans"),
    decisionNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const lender = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);

    if (!loan) throw new Error("NOT_FOUND: Loan request not found.");
    if (String(loan.ownerId) !== String(lender._id)) {
      throw new Error("FORBIDDEN: Only the tool owner can approve this request.");
    }
    if (!canTransitionLoanStatus(loan.status, "approved")) {
      throw new Error(
        `BAD_REQUEST: Cannot approve a request with status "${loan.status}".`
      );
    }

    // Prevent double-booking on overlapping approved/overdue loans
    const siblings = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
      .collect();

    const hasOverlap = siblings.some(
      (s) =>
        String(s._id) !== String(loan._id) &&
        isLoanActive(s.status) &&
        dateRangesOverlap(loan.startDate, loan.endDate, s.startDate, s.endDate)
    );
    if (hasOverlap) {
      throw new Error(
        "CONFLICT: Another active loan overlaps these dates."
      );
    }

    const decisionNote = sanitizeOptionalText(args.decisionNote, "Note", 300);
    await ctx.db.patch(loan._id, {
      status: "approved",
      decisionNote,
      updatedAt: Date.now(),
    });

    const tool = await ctx.db.get(loan.toolId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (tool) {
      await scheduleNotificationEvent(ctx, {
        loan,
        tool,
        recipient: borrower,
        actor: lender,
        recipientRole: "borrower",
        eventType: "request.approved",
        status: "approved",
      });
    }

    return { ok: true };
  },
});

/**
 * AUTHENTICATED MUTATION (Lender only): Decline a pending borrow request.
 */
export const decline = mutation({
  args: {
    loanId: v.id("loans"),
    decisionNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const lender = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);

    if (!loan) throw new Error("NOT_FOUND: Loan request not found.");
    if (String(loan.ownerId) !== String(lender._id)) {
      throw new Error("FORBIDDEN: Only the tool owner can decline this request.");
    }
    if (!canTransitionLoanStatus(loan.status, "declined")) {
      throw new Error(
        `BAD_REQUEST: Cannot decline a request with status "${loan.status}".`
      );
    }

    const decisionNote = sanitizeOptionalText(args.decisionNote, "Note", 300);
    await ctx.db.patch(loan._id, {
      status: "declined",
      decisionNote,
      updatedAt: Date.now(),
    });

    const tool = await ctx.db.get(loan.toolId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (tool) {
      await scheduleNotificationEvent(ctx, {
        loan,
        tool,
        recipient: borrower,
        actor: lender,
        recipientRole: "borrower",
        eventType: "request.declined",
        status: "declined",
      });
    }

    return { ok: true };
  },
});

/**
 * AUTHENTICATED MUTATION (Borrower only): Cancel their own pending request.
 */
export const cancel = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);

    if (!loan) throw new Error("NOT_FOUND: Loan request not found.");
    if (String(loan.borrowerId) !== String(borrower._id)) {
      throw new Error("FORBIDDEN: Only the borrower can cancel this request.");
    }
    if (!canTransitionLoanStatus(loan.status, "cancelled")) {
      throw new Error(
        `BAD_REQUEST: Only pending requests can be cancelled (current: "${loan.status}").`
      );
    }

    await ctx.db.patch(loan._id, {
      status: "cancelled",
      updatedAt: Date.now(),
    });

    const tool = await ctx.db.get(loan.toolId);
    const owner = await ctx.db.get(loan.ownerId);
    if (tool) {
      await scheduleNotificationEvent(ctx, {
        loan,
        tool,
        recipient: owner,
        actor: borrower,
        recipientRole: "lender",
        eventType: "request.cancelled",
        status: "cancelled",
      });
    }

    return { ok: true };
  },
});

/**
 * AUTHENTICATED MUTATION (Lender only): Mark an approved or overdue loan as returned.
 */
export const markReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const lender = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);

    if (!loan) throw new Error("NOT_FOUND: Loan not found.");
    if (String(loan.ownerId) !== String(lender._id)) {
      throw new Error("FORBIDDEN: Only the tool owner can mark a loan as returned.");
    }
    if (!canTransitionLoanStatus(loan.status, "returned")) {
      throw new Error(
        `BAD_REQUEST: Cannot mark a "${loan.status}" loan as returned.`
      );
    }

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "returned",
      returnedAt: now,
      updatedAt: now,
    });

    const tool = await ctx.db.get(loan.toolId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (tool) {
      await scheduleNotificationEvent(ctx, {
        loan,
        tool,
        recipient: borrower,
        actor: lender,
        recipientRole: "borrower",
        eventType: "loan.returned",
        status: "returned",
      });
    }

    return { ok: true };
  },
});

/**
 * AUTHENTICATED QUERY: Borrower's own outgoing requests & loans + recent automation activity.
 */
export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db.query("loans").collect();
    const mine = loans
      .filter((l) => String(l.borrowerId) === String(user._id))
      .sort((a, b) => b.createdAt - a.createdAt);

    const activityMap = await getLatestActivityByLoan(
      ctx,
      mine.map((l) => l._id)
    );

    return await Promise.all(
      mine.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const owner = await ctx.db.get(loan.ownerId);
        return {
          _id: loan._id,
          toolName: tool?.name ?? "Removed tool",
          toolCategory: tool?.category ?? "other",
          ownerDisplayName: publicNeighborName(owner),
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          note: loan.note,
          decisionNote: loan.decisionNote,
          reminderCount: loan.reminderCount,
          lastReminderDate: loan.lastReminderDate,
          returnedAt: loan.returnedAt,
          recentActivity: activityMap.get(String(loan._id)) ?? [],
          createdAt: loan.createdAt,
        };
      })
    );
  },
});

/**
 * AUTHENTICATED QUERY: Requests made by neighbors on the current user's tools.
 */
export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db.query("loans").collect();
    const incoming = loans
      .filter((l) => String(l.ownerId) === String(user._id))
      .sort((a, b) => b.createdAt - a.createdAt);

    const activityMap = await getLatestActivityByLoan(
      ctx,
      incoming.map((l) => l._id)
    );

    return await Promise.all(
      incoming.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const borrower = await ctx.db.get(loan.borrowerId);
        return {
          _id: loan._id,
          toolName: tool?.name ?? "Removed tool",
          toolCategory: tool?.category ?? "other",
          borrowerDisplayName: publicNeighborName(borrower),
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          note: loan.note,
          decisionNote: loan.decisionNote,
          reminderCount: loan.reminderCount,
          lastReminderDate: loan.lastReminderDate,
          returnedAt: loan.returnedAt,
          recentActivity: activityMap.get(String(loan._id)) ?? [],
          createdAt: loan.createdAt,
        };
      })
    );
  },
});

/**
 * ADMIN ONLY: View every loan across the platform with automation activity.
 */
export const listAllForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").collect();
    const sorted = loans.sort((a, b) => b.createdAt - a.createdAt);

    const activityMap = await getLatestActivityByLoan(
      ctx,
      sorted.map((l) => l._id)
    );

    return await Promise.all(
      sorted.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const owner = await ctx.db.get(loan.ownerId);
        const borrower = await ctx.db.get(loan.borrowerId);

        return {
          _id: loan._id,
          toolId: loan.toolId,
          toolName: tool?.name ?? "Removed tool",
          toolCategory: tool?.category ?? "other",
          toolIsDeleted: tool?.isDeleted ?? true,
          ownerDisplayName: owner?.displayName ?? "Unknown",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
          borrowerDisplayName: borrower?.displayName ?? "Unknown",
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          reminderCount: loan.reminderCount,
          lastReminderDate: loan.lastReminderDate,
          recentActivity: activityMap.get(String(loan._id)) ?? [],
          createdAt: loan.createdAt,
        };
      })
    );
  },
});
